import assert from "node:assert/strict"
import fs from "node:fs"
import vm from "node:vm"
import test from "node:test"
import ts from "typescript"

const rawSource = fs.readFileSync(
  new URL(
    "../src/components/features/history/history-helpers.ts",
    import.meta.url
  ),
  "utf8"
)

const transpiled = ts.transpileModule(rawSource, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, esModuleInterop: true },
}).outputText

const moduleExports = {}
vm.compileFunction(transpiled, ["exports", "module", "require"])(
  moduleExports,
  { exports: moduleExports },
  () => ({})
)

const {
  DEFAULT_HISTORY_TIME_RANGE,
  DEFAULT_HISTORY_TARGET_TYPE,
  hasActiveHistoryFilters,
  buildPaginationRange,
  getHistoryRiskMeta,
  getHistoryTargetMeta,
  isIdentifierTargetType,
  formatHistoryDateTime,
} = moduleExports

test("hasActiveHistoryFilters detects default vs narrowed filter state", () => {
  assert.equal(
    hasActiveHistoryFilters({
      searchQuery: "   ",
      timeRange: DEFAULT_HISTORY_TIME_RANGE,
      targetType: DEFAULT_HISTORY_TARGET_TYPE,
      riskStatus: "ALL",
    }),
    false
  )

  assert.equal(
    hasActiveHistoryFilters({
      searchQuery: "0912",
      timeRange: DEFAULT_HISTORY_TIME_RANGE,
      targetType: DEFAULT_HISTORY_TARGET_TYPE,
      riskStatus: "ALL",
    }),
    true
  )

  assert.equal(
    hasActiveHistoryFilters({
      searchQuery: "",
      timeRange: "7_days",
      targetType: DEFAULT_HISTORY_TARGET_TYPE,
      riskStatus: "ALL",
    }),
    true
  )

  assert.equal(
    hasActiveHistoryFilters({
      searchQuery: "",
      timeRange: DEFAULT_HISTORY_TIME_RANGE,
      targetType: "PHONE",
      riskStatus: "ALL",
    }),
    true
  )

  assert.equal(
    hasActiveHistoryFilters({
      searchQuery: "",
      timeRange: DEFAULT_HISTORY_TIME_RANGE,
      targetType: DEFAULT_HISTORY_TARGET_TYPE,
      riskStatus: "DANGEROUS",
    }),
    true
  )
})

test("buildPaginationRange returns compact sequences with ellipsis for large page counts", () => {
  assert.deepEqual(buildPaginationRange(1, 1), [1])
  assert.deepEqual(buildPaginationRange(3, 6), [1, 2, 3, 4, 5, 6])
  assert.deepEqual(buildPaginationRange(1, 12), [1, 2, "ellipsis", 12])
  assert.deepEqual(buildPaginationRange(6, 12), [
    1,
    "ellipsis",
    5,
    6,
    7,
    "ellipsis",
    12,
  ])
  assert.deepEqual(buildPaginationRange(12, 12), [1, "ellipsis", 11, 12])
  assert.deepEqual(buildPaginationRange(99, 5), [1, 2, 3, 4, 5])
})

test("getHistoryRiskMeta maps core verdict statuses and collapses SUSPICIOUS to UNKNOWN", () => {
  assert.equal(getHistoryRiskMeta("DANGEROUS").status, "DANGEROUS")
  assert.equal(getHistoryRiskMeta("SCAM_RISK").status, "DANGEROUS")
  assert.equal(getHistoryRiskMeta("SAFE").status, "SAFE")
  assert.equal(getHistoryRiskMeta("LOW_RISK").status, "SAFE")
  assert.equal(getHistoryRiskMeta("UNKNOWN").status, "UNKNOWN")
  assert.equal(getHistoryRiskMeta("SUSPICIOUS").status, "UNKNOWN")
  assert.equal(getHistoryRiskMeta(undefined).status, "UNKNOWN")
})

test("getHistoryTargetMeta maps the 4 canonical target types with matching labels", () => {
  assert.deepEqual(
    {
      iconKey: getHistoryTargetMeta("PHONE").iconKey,
      label: getHistoryTargetMeta("PHONE").label,
    },
    { iconKey: "phone", label: "Số điện thoại" }
  )
  assert.deepEqual(
    {
      iconKey: getHistoryTargetMeta("URL").iconKey,
      label: getHistoryTargetMeta("URL").label,
    },
    { iconKey: "url", label: "Đường dẫn (URL)" }
  )
  assert.deepEqual(
    {
      iconKey: getHistoryTargetMeta("DOMAIN").iconKey,
      label: getHistoryTargetMeta("DOMAIN").label,
    },
    { iconKey: "url", label: "Đường dẫn (URL)" }
  )
  assert.deepEqual(
    {
      iconKey: getHistoryTargetMeta("BANK_ACCOUNT").iconKey,
      label: getHistoryTargetMeta("BANK_ACCOUNT").label,
    },
    { iconKey: "bank", label: "Tài khoản ngân hàng" }
  )
  assert.deepEqual(
    {
      iconKey: getHistoryTargetMeta("MESSAGE").iconKey,
      label: getHistoryTargetMeta("MESSAGE").label,
    },
    { iconKey: "message", label: "Tin nhắn" }
  )
  assert.deepEqual(
    {
      iconKey: getHistoryTargetMeta("OTHER").iconKey,
      label: getHistoryTargetMeta("OTHER").label,
    },
    { iconKey: "message", label: "Tin nhắn" }
  )
})

test("isIdentifierTargetType distinguishes structured identifiers from prose messages", () => {
  assert.equal(isIdentifierTargetType("PHONE"), true)
  assert.equal(isIdentifierTargetType("URL"), true)
  assert.equal(isIdentifierTargetType("DOMAIN"), true)
  assert.equal(isIdentifierTargetType("BANK_ACCOUNT"), true)
  assert.equal(isIdentifierTargetType("MESSAGE"), false)
  assert.equal(isIdentifierTargetType("TEXT"), false)
})

test("formatHistoryDateTime handles empty, invalid, and valid ISO timestamps", () => {
  assert.equal(formatHistoryDateTime(null), null)
  assert.equal(formatHistoryDateTime(""), null)
  assert.equal(formatHistoryDateTime("not-a-date"), "not-a-date")
  const formatted = formatHistoryDateTime("2026-11-24T05:30:00.000Z")
  assert.equal(typeof formatted, "string")
  assert.ok(formatted.includes("2026"))
})
