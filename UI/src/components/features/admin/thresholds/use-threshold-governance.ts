import { useRef, useState } from "react"
import {
  BASELINE,
  DATASETS,
  FAIL_METRICS,
  INITIAL_AUDIT,
  INITIAL_VERSION,
  MOCK_ADMIN,
  PASS_METRICS,
  fingerprint,
  mockTime,
  parameterError,
  passesPolicy,
  type AuditEntry,
  type ConfigVersion,
  type Evaluation,
  type Parameters,
} from "./threshold-mock-data"

export function useThresholdGovernance() {
  const [versions, setVersions] = useState<ConfigVersion[]>([INITIAL_VERSION])
  const [activeId, setActiveId] = useState(INITIAL_VERSION.id)
  const [draft, setDraft] = useState<ConfigVersion | null>(null)
  const [dataset, setDataset] = useState(DATASETS[0].id)
  const [scenario, setScenario] = useState("pass")
  const [evaluation, setEvaluation] = useState<Evaluation | null>(null)
  const [running, setRunning] = useState(false)
  const [error, setError] = useState("")
  const [notice, setNotice] = useState("")
  const [note, setNote] = useState("")
  const [confirmed, setConfirmed] = useState(false)
  const [audit, setAudit] = useState(INITIAL_AUDIT)
  const sequence = useRef(15)
  const active = versions.find((version) => version.id === activeId)!
  const formError = draft
    ? parameterError(draft.params) ||
      (!draft.reason.trim()
        ? "Cần nhập lý do thay đổi trước khi validation."
        : null)
    : null
  const matched =
    !!draft &&
    !!evaluation &&
    evaluation.fingerprint === fingerprint(draft, dataset)
  const canApprove =
    !!draft &&
    !draft.approval &&
    !running &&
    !formError &&
    matched &&
    !!evaluation?.passed &&
    !!note.trim() &&
    confirmed

  function log(action: string, config: string, detail: string) {
    const entry: AuditEntry = {
      id: crypto.randomUUID(),
      at: mockTime(),
      actor: MOCK_ADMIN,
      action,
      config,
      detail,
    }
    setAudit((current) => [entry, ...current])
  }
  function invalidate() {
    setEvaluation(null)
    setNote("")
    setConfirmed(false)
    setError("")
  }
  function createDraft(source = active) {
    if (draft || running) return
    const id = `CFG-${String(sequence.current++).padStart(3, "0")}`
    setDraft({
      id,
      model: source.model,
      params: { ...source.params },
      reason: "",
      createdBy: MOCK_ADMIN,
    })
    invalidate()
    setNotice(`Đã tạo bản nháp ${id} từ ${source.id}.`)
    log(
      "Tạo bản nháp",
      id,
      `Sao chép ${source.id} · ${source.model} · ${JSON.stringify(source.params)}`
    )
  }
  function discardDraft() {
    if (!draft || draft.approval || running) return
    log(
      "Bỏ bản nháp",
      draft.id,
      `Bỏ đề xuất: ${draft.reason || "Chưa có lý do"}. Cấu hình đang áp dụng giữ nguyên.`
    )
    setDraft(null)
    invalidate()
    setNotice("Đã bỏ bản nháp. Có thể tạo đề xuất mới từ lịch sử phiên bản.")
  }
  function edit(params: Partial<Parameters>, reason?: string) {
    if (!draft || draft.approval || running) return
    const next = {
      ...draft,
      params: { ...draft.params, ...params },
      reason: reason ?? draft.reason,
    }
    setDraft(next)
    if (evaluation) {
      setNotice(
        "Bản nháp đã thay đổi. Kết quả validation cũ bị hủy; cần đánh giá lại."
      )
      log(
        "Hủy hiệu lực validation",
        draft.id,
        `${evaluation.id} không còn áp dụng sau khi sửa bản nháp.`
      )
    }
    invalidate()
  }
  function selectDataset(value: string) {
    if (running || draft?.approval) return
    setDataset(value)
    if (evaluation && draft)
      log(
        "Đổi dataset",
        draft.id,
        `${dataset} → ${value}; hủy hiệu lực ${evaluation.id}.`
      )
    invalidate()
  }
  async function validate() {
    if (!draft || draft.approval || running || formError) return
    invalidate()
    setRunning(true)
    setNotice("")
    log(
      "Bắt đầu validation",
      draft.id,
      `${dataset} · ${draft.model} · ${JSON.stringify(draft.params)} · ${draft.reason}`
    )
    // Local demonstration only. These fixtures are not model measurements.
    await new Promise((resolve) => setTimeout(resolve, 750))
    setRunning(false)
    if (scenario === "error") {
      setError(
        "Không thể hoàn tất validation mô phỏng. Chọn kịch bản khác và thử lại; bản nháp chưa được phê duyệt."
      )
      log(
        "Validation lỗi",
        draft.id,
        `${dataset} · Kịch bản lỗi mô phỏng; không tạo kết quả đánh giá.`
      )
      return
    }
    const candidate = scenario === "pass" ? PASS_METRICS : FAIL_METRICS
    const result: Evaluation = {
      id: `VAL-${crypto.randomUUID().slice(0, 8)}`,
      config: draft.id,
      model: draft.model,
      dataset,
      fingerprint: fingerprint(draft, dataset),
      at: mockTime(),
      baseline: active.evaluation?.candidate ?? BASELINE,
      candidate,
      passed: passesPolicy(candidate),
    }
    setEvaluation(result)
    log(
      result.passed ? "Validation đạt" : "Validation không đạt",
      draft.id,
      `${result.id} · ${dataset} · ${draft.model} · ${JSON.stringify(candidate)}`
    )
    setNotice(
      result.passed
        ? "Validation mô phỏng đạt. Có thể xem xét phê duyệt."
        : "Validation mô phỏng không đạt. Cấu hình bị chặn phê duyệt/freeze."
    )
  }
  function approve() {
    if (!canApprove || !draft || !evaluation) return
    const approval = { by: MOCK_ADMIN, at: mockTime(), note: note.trim() }
    const frozen = { ...draft, evaluation, approval }
    setDraft(frozen)
    setVersions((current) => [frozen, ...current])
    log(
      "Phê duyệt & freeze",
      draft.id,
      `${evaluation.id} · ${dataset} · ${draft.model} · ${JSON.stringify(draft.params)} · ${note.trim()}`
    )
    setNotice(
      `Đã phê duyệt và freeze ${draft.id}. Cấu hình chưa được kích hoạt.`
    )
  }
  function activate() {
    if (!draft?.approval || !draft.evaluation?.passed || draft.id === activeId)
      return
    const previous = activeId
    setActiveId(draft.id)
    log(
      "Kích hoạt",
      draft.id,
      `${previous} → ${draft.id} · ${draft.model} · ${draft.evaluation.id} · ${draft.approval.note}`
    )
    setNotice(`Đã kích hoạt ${draft.id} trong bản mô phỏng.`)
    setDraft(null)
    invalidate()
  }
  return {
    versions,
    active,
    draft,
    dataset,
    scenario,
    evaluation,
    running,
    error,
    notice,
    note,
    confirmed,
    audit,
    formError,
    matched,
    canApprove,
    setScenario,
    setNote,
    setConfirmed,
    createDraft,
    discardDraft,
    edit,
    selectDataset,
    validate,
    approve,
    activate,
  }
}
export type Governance = ReturnType<typeof useThresholdGovernance>
