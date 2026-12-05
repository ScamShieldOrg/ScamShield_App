import assert from "node:assert/strict"
import fs from "node:fs"
import vm from "node:vm"
import test from "node:test"
import ts from "typescript"

// Exercise the local workflow without a browser, network or authentication service.
function loadModule(file, imports) {
  const source = fs.readFileSync(new URL(`../src/components/features/admin/thresholds/${file}.ts`, import.meta.url), "utf8")
  const code = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText
  const exports = {}
  vm.compileFunction(code, ["exports", "require"])(exports, name => {
    assert.ok(name in imports, `Unexpected dependency: ${name}`)
    return imports[name]
  })
  return exports
}
const data = loadModule("threshold-mock-data", {})
function workflow() {
  const slots = []
  let cursor = 0
  const react = {
    useState(initial) {
      const index = cursor++
      if (!(index in slots)) slots[index] = initial
      return [slots[index], value => { slots[index] = typeof value === "function" ? value(slots[index]) : value }]
    },
    useRef(initial) {
      const index = cursor++
      return slots[index] ??= { current: initial }
    },
  }
  const { useThresholdGovernance } = loadModule("use-threshold-governance", { react, "./threshold-mock-data": data })
  return () => { cursor = 0; return useThresholdGovernance() }
}
function prepare(render) {
  render().createDraft()
  render().edit({ low: "0.30", high: "0.88" }, "Giảm cảnh báo nhầm trên held-out dataset.")
}

test("blocks approval/activation without validation and rejects invalid threshold bands", () => {
  const render = workflow()
  prepare(render)
  render().setNote("Phê duyệt")
  render().setConfirmed(true)
  render().approve()
  render().activate()
  assert.equal(render().canApprove, false)
  assert.equal(render().active.id, "CFG-014")
  assert.equal(render().versions.length, 1)
  render().edit({ low: "0.95", high: "0.85" })
  assert.ok(render().formError)
  assert.ok(data.parameterError({ ...data.INITIAL_PARAMETERS, low: "" }))
  assert.ok(data.parameterError({ ...data.INITIAL_PARAMETERS, temperature: "0" }))
})

test("failed validation and evaluation errors cannot unlock freeze", async () => {
  const render = workflow()
  prepare(render)
  render().setScenario("fail")
  await render().validate()
  render().setNote("Đề xuất")
  render().setConfirmed(true)
  assert.equal(render().evaluation.passed, false)
  assert.equal(render().canApprove, false)
  render().setScenario("error")
  await render().validate()
  assert.equal(render().evaluation, null)
  assert.ok(render().error)
  assert.equal(render().canApprove, false)
})

test("editing or changing dataset invalidates previously passing evidence", async () => {
  const render = workflow()
  prepare(render)
  await render().validate()
  render().setNote("Đạt")
  render().setConfirmed(true)
  assert.equal(render().canApprove, true)
  render().edit({ routing: "0.92" })
  assert.equal(render().evaluation, null)
  assert.equal(render().canApprove, false)
  assert.equal(render().confirmed, false)
  await render().validate()
  render().selectDataset(data.DATASETS[1].id)
  assert.equal(render().evaluation, null)
  assert.equal(render().canApprove, false)
})

test("freeze preserves evidence and approver; activation is separate and auditable", async () => {
  const render = workflow()
  prepare(render)
  await render().validate()
  render().setNote("Đã kiểm tra recall, FPR và F1; chấp nhận thay đổi.")
  render().setConfirmed(true)
  render().approve()
  const frozen = render().draft
  assert.equal(render().active.id, "CFG-014")
  assert.equal(frozen.approval.by, data.MOCK_ADMIN)
  assert.equal(frozen.evaluation.config, frozen.id)
  assert.equal(frozen.evaluation.model, frozen.model)
  assert.equal(frozen.evaluation.dataset, data.DATASETS[0].id)
  render().edit({ low: "0.1" })
  assert.equal(render().draft.params.low, "0.30")
  render().activate()
  assert.equal(render().active.id, frozen.id)
  assert.equal(render().draft, null)
  assert.equal(render().versions.length, 2)
  assert.ok(render().audit.some(entry => entry.action === "Phê duyệt & freeze"))
  assert.equal(render().audit[0].action, "Kích hoạt")
})

test("discarding a draft preserves the active version and permits another proposal", () => {
  const render = workflow()
  prepare(render)
  const discardedId = render().draft.id
  render().discardDraft()
  assert.equal(render().draft, null)
  assert.equal(render().active.id, "CFG-014")
  render().createDraft()
  assert.notEqual(render().draft.id, discardedId)
})
