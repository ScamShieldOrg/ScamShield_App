import assert from "node:assert/strict"
import fs from "node:fs"
import vm from "node:vm"
import test from "node:test"
import ts from "typescript"

function loadTsModule(relativePath, imports) {
  const source = fs.readFileSync(new URL(relativePath, import.meta.url), "utf8")
  const code = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
    },
  }).outputText
  const exports = {}
  vm.compileFunction(code, ["exports", "require"])(exports, (name) => {
    assert.ok(name in imports, `Unexpected dependency: ${name}`)
    return imports[name]
  })
  return exports
}

const presets = loadTsModule(
  "../src/components/features/admin/thresholds/threshold-presets.ts",
  {}
)

const BOUNDS = {
  tier1TauLowMin: 0.01,
  tier1TauLowMax: 0.45,
  tier1TauHighMin: 0.55,
  tier1TauHighMax: 0.99,
  tier1MinGap: 0.1,
  tier2LowRiskMin: 0.05,
  tier2LowRiskMax: 0.5,
  tier2ScamRiskMin: 0.5,
  tier2ScamRiskMax: 0.95,
  tier2MinGap: 0.05,
}

const DEFAULTS = {
  tier1TauLow: 0.06,
  tier1TauHigh: 0.7,
  tier2LowRiskThreshold: 0.4,
  tier2ScamRiskThreshold: 0.6,
}

function makeState(version, values = DEFAULTS) {
  const item = {
    version,
    ...values,
    reason: `Version ${version}`,
    actionType: version === 1 ? "DEFAULT_SEED" : "UPDATE",
    sourceVersion: null,
    changedByUserId: version === 1 ? null : 7,
    changedByName: version === 1 ? "System" : "Admin",
    isActive: true,
    createdAt: "2027-01-02T10:00:00Z",
  }
  return {
    active: item,
    defaults: DEFAULTS,
    bounds: BOUNDS,
    lockedCalibration: {
      tier1ModelVersion: "ViSoBERT-tier1-v4-arm1-seed42",
      tier1Temperature: 0.7944,
      tier2UnanimousScamThreshold: 0.85,
      tier2DefenderMaxVeto: 0.15,
      tier2DefenderMinConfidence: 0.7,
      guardrailsLocked: true,
    },
    policyVersion: version === 1 ? "v3" : `v3-cfg-${version}`,
    isDefault: version === 1,
    versions: [item],
  }
}

function createHookHarness({
  getAdminAiThresholds,
  updateAdminAiThresholds,
  resetAdminAiThresholds,
  rollbackAdminAiThresholds,
  previewAdminAiThresholds,
  getAdminAuditLogs,
}) {
  const slots = []
  let cursor = 0
  let pendingEffect = null
  let effectMounted = false

  const react = {
    useState(initial) {
      const index = cursor++
      if (!(index in slots)) {
        slots[index] = typeof initial === "function" ? initial() : initial
      }
      return [
        slots[index],
        (value) => {
          slots[index] =
            typeof value === "function" ? value(slots[index]) : value
        },
      ]
    },
    useRef(initial) {
      const index = cursor++
      if (!(index in slots)) slots[index] = { current: initial }
      return slots[index]
    },
    useCallback(fn) {
      return fn
    },
    useMemo(fn) {
      return fn()
    },
    useEffect(fn) {
      if (!effectMounted) {
        effectMounted = true
        pendingEffect = fn
      }
    },
  }

  const axiosMock = {
    default: {
      isCancel: () => false,
      isAxiosError: (e) => Boolean(e && e.isAxiosError),
    },
  }

  const { useAiThresholds } = loadTsModule(
    "../src/components/features/admin/thresholds/use-ai-thresholds.ts",
    {
      react,
      axios: axiosMock,
      "@/features/admin/services/admin-ai-thresholds": {
        getAdminAiThresholds,
        updateAdminAiThresholds,
        resetAdminAiThresholds,
        rollbackAdminAiThresholds,
        previewAdminAiThresholds,
      },
      "@/features/admin/services/admin-audit-logs": {
        getAdminAuditLogs,
      },
      "./threshold-presets": presets,
    }
  )

  function RenderHook() {
    cursor = 0
    const result = useAiThresholds()
    if (pendingEffect) {
      const run = pendingEffect
      pendingEffect = null
      run()
    }
    return result
  }

  return { render: RenderHook }
}

test("threshold-presets preserves draft precision, parses Tier-1 independently, and enforces safety bounds", () => {
  const precise = {
    tier1TauLow: 0.123456,
    tier1TauHigh: 0.876543,
    tier2LowRiskThreshold: 0.345678,
    tier2ScamRiskThreshold: 0.654321,
  }
  const draft = presets.toThresholdDraft(precise, "Kiểm thử độ chính xác")
  assert.equal(draft.tier1TauLow, "0.123456")
  assert.equal(draft.tier1TauHigh, "0.876543")
  assert.deepEqual(presets.parseDraftThresholds(draft), precise)

  const tier1Only = presets.parseTier1Thresholds({
    tier1TauLow: "0.08",
    tier1TauHigh: "0.75",
    tier2LowRiskThreshold: "",
    tier2ScamRiskThreshold: "invalid",
  })
  assert.deepEqual(tier1Only, { tier1TauLow: 0.08, tier1TauHigh: 0.75 })

  assert.equal(presets.validateThresholdNumbers(draft, BOUNDS), null)
  assert.ok(
    presets.validateTier1Numbers(
      { tier1TauLow: "0.005", tier1TauHigh: "0.70" },
      BOUNDS
    )
  )
  assert.ok(
    presets.validateThresholdNumbers(
      {
        tier1TauLow: "0.06",
        tier1TauHigh: "0.70",
        tier2LowRiskThreshold: "0.49",
        tier2ScamRiskThreshold: "0.52",
      },
      BOUNDS
    )
  )
  assert.ok(presets.validateReason("ab"))
  assert.equal(presets.validateReason("Lý do hợp lệ"), null)
})

test("admin-ai-thresholds unwraps field-level Validation Error messages and passes 125s mutation timeout", async () => {
  const recordedCalls = []
  const authorizeApi = {
    get: async (url, config) => {
      recordedCalls.push({ method: "GET", url, config })
      return { data: { isSuccess: true, message: "ok", data: makeState(1) } }
    },
    put: async (url, body, config) => {
      recordedCalls.push({ method: "PUT", url, body, config })
      return { data: { isSuccess: true, message: "ok", data: makeState(2) } }
    },
    post: async (url, body, config) => {
      recordedCalls.push({ method: "POST", url, body, config })
      return { data: { isSuccess: true, message: "ok", data: makeState(3) } }
    },
  }

  const service = loadTsModule(
    "../src/features/admin/services/admin-ai-thresholds.ts",
    {
      axios: {
        default: {
          isCancel: () => false,
          isAxiosError: (err) => Boolean(err && err.isAxiosError),
        },
      },
      "@/lib/api/instance": { authorizeApi },
    }
  )

  await service.updateAdminAiThresholds({ ...DEFAULTS, reason: "Test update" })
  await service.resetAdminAiThresholds("Test reset")
  await service.rollbackAdminAiThresholds(1, "Test rollback")

  assert.equal(recordedCalls[0].config.timeout, 125000)
  assert.equal(recordedCalls[1].config.timeout, 125000)
  assert.equal(recordedCalls[2].config.timeout, 125000)

  const validationAxiosError = {
    isAxiosError: true,
    response: {
      data: {
        message: "Validation Error",
        data: {
          reason: "Lý do thay đổi cần tối thiểu 3 ký tự.",
          message: "Nội dung tin nhắn không vượt quá 4000 ký tự.",
        },
      },
    },
  }
  const parsed = service.extractApiError(validationAxiosError, "Fallback error")
  assert.match(parsed.message, /Lý do thay đổi/)
  assert.match(parsed.message, /4000 ký tự/)
  assert.notEqual(parsed.message, "Validation Error")
})

test("useAiThresholds allows Tier-1 preview when Tier-2 draft is blank and invalidates stale previews", async () => {
  const previewResult = {
    scamProbability: 0.72,
    latencyMs: 31,
    matchedCues: [],
    urlThreatMatch: false,
    currentDecision: {
      routing: "TIER1_SCAM_RISK",
      fastpathVerdict: "SCAM_RISK",
      guardrailTriggered: false,
      guardrailReason: null,
      tauLow: 0.06,
      tauHigh: 0.7,
    },
    candidateDecision: {
      routing: "ESCALATE_TIER2",
      fastpathVerdict: null,
      guardrailTriggered: false,
      guardrailReason: null,
      tauLow: 0.06,
      tauHigh: 0.8,
    },
    routingChanged: true,
  }

  const { render } = createHookHarness({
    getAdminAiThresholds: async () => makeState(1),
    updateAdminAiThresholds: async () => makeState(2),
    resetAdminAiThresholds: async () => makeState(3),
    rollbackAdminAiThresholds: async () => makeState(4),
    previewAdminAiThresholds: async () => previewResult,
    getAdminAuditLogs: async () => ({ data: [] }),
  })

  render()
  await new Promise((resolve) => setTimeout(resolve, 10))

  render().updateField("tier2LowRiskThreshold", "")
  render().updateField("tier1TauHigh", "0.80")

  const ok = await render().runPreview("Tin nhắn kiểm thử Tier-1")
  assert.equal(ok, true)
  assert.equal(render().preview.routingChanged, true)
  assert.equal(render().previewMessage, "Tin nhắn kiểm thử Tier-1")

  render().updateField("tier1TauLow", "0.08")
  assert.equal(render().preview, null)
  assert.equal(render().previewMessage, null)
})

test("useAiThresholds rejects delayed reload responses that precede a successful mutation", async () => {
  let resolveSlowReload
  let getCallCount = 0

  const { render } = createHookHarness({
    getAdminAiThresholds: async () => {
      getCallCount += 1
      if (getCallCount === 1) return makeState(1)
      return new Promise((resolve) => {
        resolveSlowReload = resolve
      })
    },
    updateAdminAiThresholds: async () =>
      makeState(2, {
        tier1TauLow: 0.1,
        tier1TauHigh: 0.85,
        tier2LowRiskThreshold: 0.45,
        tier2ScamRiskThreshold: 0.68,
      }),
    resetAdminAiThresholds: async () => makeState(3),
    rollbackAdminAiThresholds: async () => makeState(4),
    previewAdminAiThresholds: async () => {
      throw new Error("unused")
    },
    getAdminAuditLogs: async () => ({ data: [] }),
  })

  render()
  await new Promise((resolve) => setTimeout(resolve, 10))
  assert.equal(render().state.active.version, 1)

  render().reload()
  render().updateField("tier1TauHigh", "0.85")
  render().setReason("Cập nhật phiên bản mới")
  render().setConfirmed(true)
  const applied = await render().applyChanges()
  assert.equal(applied, true)
  assert.equal(render().state.active.version, 2)

  resolveSlowReload(makeState(1))
  await new Promise((resolve) => setTimeout(resolve, 10))
  assert.equal(render().state.active.version, 2)
  assert.equal(render().draft.tier1TauHigh, "0.85")
})
