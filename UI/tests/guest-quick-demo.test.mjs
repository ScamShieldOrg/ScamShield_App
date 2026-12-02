import assert from "node:assert/strict"
import fs from "node:fs"
import vm from "node:vm"
import test from "node:test"
import ts from "typescript"

function loadTsModule(relativePath, customRequire = () => ({})) {
  const source = fs.readFileSync(new URL(relativePath, import.meta.url), "utf8")
  const transpiled = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, esModuleInterop: true },
  }).outputText
  const exportsObj = {}
  vm.compileFunction(transpiled, ["exports", "module", "require"])(
    exportsObj,
    { exports: exportsObj },
    customRequire
  )
  return exportsObj
}

const inputHelpers = loadTsModule(
  "../src/components/features/check/scam-input-helpers.ts"
)
const guestQuickDemo = loadTsModule(
  "../src/features/check/utils/guest-quick-demo.ts",
  (specifier) => {
    if (specifier === "@/components/features/check/scam-input-helpers") {
      return inputHelpers
    }
    return {}
  }
)
const checkService = loadTsModule(
  "../src/features/check/services/check.service.ts",
  () => ({})
)

const { QUICK_SCENARIOS } = inputHelpers
const { findGuestQuickDemo, isGuestQuickDemo } = guestQuickDemo
const { mapBackendDtoToScanResponse } = checkService

function toGuestType(type) {
  return type === "TEXT" ? "MESSAGE" : type
}

test("every QUICK_SCENARIOS sample resolves to a Tier-1-only guest demo result", () => {
  for (const scenario of QUICK_SCENARIOS) {
    const guestType = toGuestType(scenario.type)
    assert.equal(isGuestQuickDemo(guestType, scenario.sample), true)
    const demo = findGuestQuickDemo(guestType, scenario.sample)
    assert.ok(demo, `Expected demo result for ${scenario.id}`)
    assert.equal(demo.decidedByStage, "TIER1_DEMO")
    if (demo.aiDetails) {
      assert.equal(demo.aiDetails.tierExecuted, 1)
      assert.equal(demo.aiDetails.councilAudit, null)
    }

    const mapped = mapBackendDtoToScanResponse(
      demo,
      5,
      guestType,
      scenario.sample
    )
    assert.equal(mapped.status, "success")
    assert.notEqual(mapped.execution_provenance, "TIER2_FORENSIC_COUNCIL")
  }
})

test("phone and bank account quick demo samples match with spaces stripped", () => {
  assert.equal(isGuestQuickDemo("PHONE", "0912345678"), true)
  assert.equal(isGuestQuickDemo("BANK_ACCOUNT", "19036281928301"), true)
})

test("non-demo inputs return null so real checks continue using backend quota", () => {
  assert.equal(
    findGuestQuickDemo("MESSAGE", "Chao ban, nho chuyen khoan cho minh"),
    null
  )
  assert.equal(findGuestQuickDemo("URL", "https://example.com"), null)
  assert.equal(findGuestQuickDemo("PHONE", "0988777666"), null)
  assert.equal(findGuestQuickDemo("BANK_ACCOUNT", "1234567890"), null)
  assert.equal(isGuestQuickDemo("MESSAGE", ""), false)
})
