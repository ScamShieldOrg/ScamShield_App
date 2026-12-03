import assert from "node:assert/strict"
import fs from "node:fs"
import path from "node:path"
import vm from "node:vm"
import { createRequire } from "node:module"
import { fileURLToPath } from "node:url"
import test from "node:test"
import ts from "typescript"
import React from "react"
import { renderToStaticMarkup } from "react-dom/server"
import * as icons from "@phosphor-icons/react"

const root = fileURLToPath(new URL("../", import.meta.url))
const require = createRequire(import.meta.url)

function load(relative, mocks = {}, cache = new Map()) {
  const filename = path.join(root, relative)
  if (cache.has(filename)) return cache.get(filename).exports
  const loadedModule = { exports: {} }
  cache.set(filename, loadedModule)
  const source = ts.transpileModule(fs.readFileSync(filename, "utf8"), {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      jsx: ts.JsxEmit.ReactJSX,
      target: ts.ScriptTarget.ES2020,
      esModuleInterop: true,
    },
  }).outputText
  vm.compileFunction(source, ["require", "module", "exports"], { filename })(
    (id) => {
      if (Object.hasOwn(mocks, id)) return mocks[id]
      if (id.startsWith("@/") || id.startsWith(".")) {
        const base = id.startsWith("@/")
          ? path.join(root, "src", id.slice(2))
          : path.resolve(path.dirname(filename), id)
        const target = [base + ".ts", base + ".tsx"].find((candidate) =>
          fs.existsSync(candidate)
        )
        if (target) return load(path.relative(root, target), mocks, cache)
      }
      return require(id)
    },
    loadedModule,
    loadedModule.exports
  )
  return loadedModule.exports
}

export const fixture = {
  domain: "example.com.vn",
  status: "PENDING",
  recordName: "_scamshield-verification.example.com.vn",
  recordHost: "_scamshield-verification",
  recordValue: "scamshield-verification=" + "t".repeat(43),
  expiresAt: "2026-12-08T08:00:00",
  verifiedAt: null,
  reviewDueAt: null,
  lastCheckedAt: null,
  lastCheckResult: null,
  csrfToken: "c".repeat(43),
  safeBrowsing: {
    status: "NOT_CHECKED",
    source: "Google Safe Browsing",
    checkedUrls: [],
    threatTypes: [],
    checkedAt: null,
  },
}

export function renderFixture(mode, overrides = {}) {
  const mocks = {
    "@phosphor-icons/react": icons,
    "@/lib/api/instance": { publicApi: {} },
    "@/lib/firebase/recaptcha": { getRecaptchaToken: async () => "captcha" },
    "next/link": ({ children, ...props }) =>
      React.createElement("a", props, children),
    "@/features/auth/hooks/use-domain-verification": {
      useDomainVerification: () => ({
        mode,
        data: mode === "ready" ? { ...fixture, ...overrides } : null,
        busy: false,
        error: mode === "error" ? "Không thể kết nối máy chủ." : "",
        message: "",
        load() {},
        perform() {},
        recovered() {},
      }),
    },
  }
  const { DomainVerificationView } = load(
    "src/components/features/auth/domain-verification-view.tsx",
    mocks
  )
  return renderToStaticMarkup(React.createElement(DomainVerificationView))
}

test("pending page renders exact TXT and permission states never disclose it", () => {
  assert.ok(renderFixture("ready").includes(fixture.recordValue))
  for (const mode of ["loading", "recovery", "processed", "error"]) {
    const html = renderFixture(mode)
    assert.ok(!html.includes(fixture.recordValue), mode)
    assert.match(html, /<h1/)
  }
  assert.match(renderFixture("recovery"), /Khôi phục quyền truy cập/)
  assert.match(
    renderFixture("recovery"),
    /one-time-code|Số điện thoại đã đăng ký/
  )
})

test("expired page offers new code and successful page shows original 48-hour deadline", () => {
  assert.match(renderFixture("ready", { status: "EXPIRED" }), /Lấy mã DNS mới/)
  const html = renderFixture("ready", {
    status: "VERIFIED",
    verifiedAt: "2026-12-01T08:00:00",
    reviewDueAt: "2026-12-03T08:00:00",
  })
  assert.match(html, /Đăng ký thành công/)
  assert.match(html, /48 giờ/)
  assert.ok(!html.includes(fixture.recordValue))
  assert.ok(!html.includes(">Xác thực</button>"))
})

test("service sends dedicated CSRF header and OTP fields without secrets in URLs", async () => {
  const calls = []
  const publicApi = {
    get: async (...args) => {
      calls.push(args)
      return { data: { isSuccess: true, data: fixture } }
    },
    post: async (...args) => {
      calls.push(args)
      return { data: { isSuccess: true, data: fixture } }
    },
  }
  const { domainVerificationService: service } = load(
    "src/features/auth/services/domain-verification.service.ts",
    { "@/lib/api/instance": { publicApi } }
  )
  await service.current()
  await service.check("csrf-test")
  await service.recover("0100112437", "0912345678", "123456")
  assert.equal(calls[1][2].headers["X-Domain-CSRF"], "csrf-test")
  assert.equal(calls[1][2].headers["X-Requested-With"], "ScamShield")
  assert.deepEqual(calls[2][1], {
    taxCode: "0100112437",
    phoneNumber: "0912345678",
    otp: "123456",
  })
  assert.ok(!calls.some(([url]) => /csrf-test|123456|0912345678/.test(url)))
})

test("service preserves unauthorized status and rejects malformed applicant response", async () => {
  let publicApi = {
    get: async () => {
      throw {
        isAxiosError: true,
        response: { status: 401, data: { message: "Cần OTP" } },
      }
    },
  }
  let service = load(
    "src/features/auth/services/domain-verification.service.ts",
    { "@/lib/api/instance": { publicApi } }
  )
  await assert.rejects(
    service.domainVerificationService.current(),
    (error) => error.status === 401 && error.message === "Cần OTP"
  )
  publicApi = {
    get: async () => ({
      data: { isSuccess: true, data: { ...fixture, csrfToken: null } },
    }),
  }
  service = load("src/features/auth/services/domain-verification.service.ts", {
    "@/lib/api/instance": { publicApi },
  })
  await assert.rejects(
    service.domainVerificationService.current(),
    /Dữ liệu xác minh không hợp lệ/
  )
})
