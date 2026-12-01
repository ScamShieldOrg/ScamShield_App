import assert from "node:assert/strict"
import fs from "node:fs"
import { createRequire } from "node:module"
import vm from "node:vm"
import test from "node:test"
import ts from "typescript"

const require = createRequire(import.meta.url)

function harness(publicApi) {
  const loadedModule = { exports: {} }
  const mocks = {
    "@/lib/api/instance": { publicApi, authorizeApi: {} },
    "@/lib/utils/jwtUtil": { decodeJwt() {} },
    "@/store/auth.store": { useAuthStore: { getState: () => ({}) } },
  }
  const source = ts.transpileModule(
    fs.readFileSync(
      new URL(
        "../src/features/auth/services/auth-services.ts",
        import.meta.url
      ),
      "utf8"
    ),
    {
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2020,
        esModuleInterop: true,
      },
    }
  ).outputText
  vm.compileFunction(source, ["require", "module", "exports", "window"])(
    (id) => (Object.hasOwn(mocks, id) ? mocks[id] : require(id)),
    loadedModule,
    loadedModule.exports,
    {
      setInterval: () => 1,
      clearInterval() {},
      setTimeout() {
        throw new Error("A domain conflict must not be retried")
      },
    }
  )
  return loadedModule.exports
}

test("blocked domain produces a field-specific error before any registration request", async () => {
  let calls = 0
  const { authServices, PartnerDomainUnavailableError } = harness({
    get: async (url, options) => {
      calls++
      assert.equal(url, "/partners/registrations/domain-availability")
      assert.equal(options.params.domain, "EXAMPLE.COM.VN")
      return { data: { isSuccess: true, data: { available: false } } }
    },
    post() {
      throw new Error("No OTP or registration expected")
    },
  })
  await assert.rejects(
    authServices.checkPartnerDomain("  EXAMPLE.COM.VN  "),
    (error) => error instanceof PartnerDomainUnavailableError
  )
  assert.equal(calls, 1)
})

test("available domain passes and malformed or failed check cannot pass silently", async () => {
  const available = harness({
    get: async () => ({ data: { isSuccess: true, data: { available: true } } }),
  })
  await available.authServices.checkPartnerDomain("example.com.vn")
  const malformed = harness({
    get: async () => ({ data: { isSuccess: true, data: {} } }),
  })
  await assert.rejects(
    malformed.authServices.checkPartnerDomain("example.com.vn"),
    /Chưa kiểm tra được tên miền/
  )
  const unavailable = harness({
    get: async () => {
      throw new Error("Không thể kết nối máy chủ")
    },
  })
  await assert.rejects(
    unavailable.authServices.checkPartnerDomain("example.com.vn"),
    /Không thể kết nối máy chủ/
  )
})

test("domain conflict at finalize is not retried or treated as unknown submission", async () => {
  let finalizeCalls = 0
  let statusCalls = 0
  const { authServices, PartnerDomainUnavailableError } = harness({
    get() {
      statusCalls++
      throw new Error("Must not poll a definitive domain conflict")
    },
    post: async (url) => {
      if (url.endsWith("/precheck"))
        return {
          data: { isSuccess: true, data: { draftToken: "draft", uploads: [] } },
        }
      if (url.endsWith("/finalize")) {
        finalizeCalls++
        throw {
          isAxiosError: true,
          response: {
            status: 409,
            data: {
              message: "Tên miền đã có hồ sơ đang chờ duyệt",
              data: {
                code: "DOMAIN_ALREADY_REGISTERED",
                field: "officialDomains",
              },
            },
          },
        }
      }
      throw new Error("Unexpected request " + url)
    },
  })
  await assert.rejects(
    authServices.registerPartner(
      {},
      {
        businessLicenseFiles: [],
        ownershipProofFiles: [],
        authorizationFiles: [],
      }
    ),
    (error) => error instanceof PartnerDomainUnavailableError
  )
  assert.equal(finalizeCalls, 1)
  assert.equal(statusCalls, 0)
})
