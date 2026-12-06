import { Button } from "@/components/ui/button"
import { LockSimple, Plus, CheckCircle } from "@phosphor-icons/react"
import { controlClass, Facts, Panel, Status } from "./governance-primitives"
import { MOCK_ADMIN, type Parameters } from "./threshold-mock-data"
import type { Governance } from "./use-threshold-governance"

const FIELDS: {
  key: keyof Parameters
  label: string
  hint: string
  min: number
  max: number
  step: string
}[] = [
  {
    key: "low",
    label: "Ngưỡng LOW-RISK",
    hint: "p < ngưỡng thấp → LOW-RISK",
    min: 0,
    max: 1,
    step: "0.01",
  },
  {
    key: "high",
    label: "Ngưỡng SCAM-RISK",
    hint: "p > ngưỡng cao → SCAM-RISK",
    min: 0,
    max: 1,
    step: "0.01",
  },
  {
    key: "routing",
    label: "Ngưỡng chuyển tầng",
    hint: "max(p, 1 − p) < τ → tầng 2",
    min: 0.5,
    max: 1,
    step: "0.01",
  },
  {
    key: "temperature",
    label: "Nhiệt độ hiệu chỉnh",
    hint: "Temperature scaling · 0 < T ≤ 10",
    min: 0.0001,
    max: 10,
    step: "0.0001",
  },
]
export function ActiveConfiguration({ state }: { state: Governance }) {
  const { active, draft, running, createDraft } = state
  return (
    <Panel
      id="active-config"
      title="Cấu hình đang áp dụng"
      description="Phiên bản đang hoạt động trong phiên mô phỏng này."
      action={
        <Status success>
          <CheckCircle size={14} aria-hidden="true" /> Đang áp dụng
        </Status>
      }
    >
      <Facts
        items={[
          ["Config version", active.id],
          ["Model version", active.model],
          ["Held-out dataset", active.evaluation?.dataset ?? "—"],
          ["Người phê duyệt", active.approval?.by ?? "—"],
        ]}
      />
      <div className="my-5 grid grid-cols-1 gap-px overflow-hidden rounded-lg border border-border bg-border sm:grid-cols-3">
        {[
          ["LOW-RISK", `p < ${active.params.low}`],
          [
            "UNKNOWN / REVIEW",
            `${active.params.low} ≤ p ≤ ${active.params.high}`,
          ],
          ["SCAM-RISK", `p > ${active.params.high}`],
        ].map(([label, range]) => (
          <div key={label} className="bg-muted p-3">
            <p className="text-xs font-semibold">{label}</p>
            <p className="mt-1 font-mono text-sm">{range}</p>
          </div>
        ))}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="flex items-center gap-2 text-xs text-muted-foreground">
          <LockSimple size={16} aria-hidden="true" /> Đã freeze ·{" "}
          {active.approval?.at} · τ = {active.params.routing}
        </p>
        <Button onClick={() => createDraft()} disabled={!!draft || running}>
          <Plus aria-hidden="true" /> Tạo bản nháp
        </Button>
      </div>
    </Panel>
  )
}
export function ConfigurationEditor({ state }: { state: Governance }) {
  const { draft, running, edit, formError, discardDraft } = state
  if (!draft) return null
  const locked = !!draft.approval || running
  return (
    <Panel
      id="draft-config"
      title={`Bản đề xuất · ${draft.id}`}
      description="Giữ nguyên cấu hình đang áp dụng cho đến khi bản đề xuất được phê duyệt và kích hoạt."
      action={
        <Status>
          {draft.approval ? "Đã freeze · Chờ kích hoạt" : "Bản nháp"}
        </Status>
      }
    >
      <p className="mb-5 text-xs break-words text-muted-foreground">
        Model: <strong className="text-foreground">{draft.model}</strong> ·
        Người tạo: {MOCK_ADMIN}
      </p>
      <fieldset disabled={locked} className="grid min-w-0 gap-5 sm:grid-cols-2">
        <legend className="sr-only">Thông số cấu hình đề xuất</legend>
        {FIELDS.map((field) => (
          <label
            key={field.key}
            className="min-w-0 text-xs font-semibold"
            htmlFor={`config-${field.key}`}
          >
            {field.label}
            <input
              id={`config-${field.key}`}
              type="number"
              inputMode="decimal"
              min={field.min}
              max={field.max}
              step={field.step}
              value={draft.params[field.key]}
              onChange={(event) => edit({ [field.key]: event.target.value })}
              className={controlClass}
              aria-invalid={!!formError}
              aria-describedby={`hint-${field.key} config-form-error`}
            />
            <span
              id={`hint-${field.key}`}
              className="mt-1 block text-xs leading-5 font-normal text-muted-foreground"
            >
              {field.hint}
            </span>
          </label>
        ))}
        <label
          htmlFor="config-reason"
          className="text-xs font-semibold sm:col-span-2"
        >
          Lý do thay đổi <span className="text-destructive">*</span>
          <textarea
            id="config-reason"
            rows={3}
            maxLength={1000}
            value={draft.reason}
            onChange={(event) => edit({}, event.target.value)}
            className={controlClass}
            placeholder="Ví dụ: giảm cảnh báo nhầm nhưng giữ recall tối thiểu 93%."
          />
        </label>
      </fieldset>
      <p
        id="config-form-error"
        className="mt-3 text-xs leading-5 text-destructive"
        aria-live="polite"
      >
        {!locked && formError}
      </p>
      <p className="mt-3 rounded-md bg-muted/50 p-3 text-xs leading-5 text-muted-foreground">
        Vùng giữa hai ngưỡng trả UNKNOWN hoặc tiếp tục phân tích. Mọi thay đổi
        sau validation đều yêu cầu đánh giá lại; bản đã freeze được khóa chỉnh
        sửa.
      </p>
      {!draft.approval && (
        <Button
          className="mt-4"
          variant="ghost"
          disabled={running}
          onClick={discardDraft}
        >
          Bỏ bản nháp
        </Button>
      )}
    </Panel>
  )
}
