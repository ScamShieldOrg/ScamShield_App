import { Button } from "@/components/ui/button"
import { Play, CheckCircle, WarningCircle } from "@phosphor-icons/react"
import { controlClass, Facts, Panel, Status } from "./governance-primitives"
import { DATASETS, type Metrics } from "./threshold-mock-data"
import type { Governance } from "./use-threshold-governance"

const METRICS: { key: keyof Metrics; label: string; rule: string }[] = [
  { key: "recall", label: "Recall · SCAM", rule: "≥ 93%" },
  { key: "fpr", label: "Cảnh báo nhầm · FPR", rule: "≤ 4%" },
  { key: "f1", label: "F1 · SCAM", rule: "≥ 91%" },
  { key: "precision", label: "Precision · SCAM", rule: "Theo dõi" },
  { key: "unknown", label: "Tỷ lệ UNKNOWN", rule: "Theo dõi" },
  { key: "escalation", label: "Tỷ lệ chuyển tầng", rule: "Theo dõi" },
]
export function ValidationPanel({ state }: { state: Governance }) {
  const {
    draft,
    dataset,
    scenario,
    evaluation,
    running,
    error,
    matched,
    formError,
    selectDataset,
    setScenario,
    validate,
  } = state
  const selected = DATASETS.find((item) => item.id === dataset)!
  const locked = !draft || !!draft.approval || running
  return (
    <Panel
      id="validation"
      title="Validation trên held-out dataset"
      description="Kết quả phải khớp chính xác phiên bản dataset, model và cấu hình đề xuất."
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <label
          htmlFor="heldout-dataset"
          className="min-w-0 text-xs font-semibold"
        >
          Dataset đánh giá
          <select
            id="heldout-dataset"
            className={controlClass}
            value={dataset}
            disabled={locked}
            onChange={(event) => selectDataset(event.target.value)}
          >
            {DATASETS.map((item) => (
              <option key={item.id} value={item.id}>
                {item.id} · {item.samples} mẫu
              </option>
            ))}
          </select>
        </label>
        <label
          htmlFor="validation-scenario"
          className="min-w-0 text-xs font-semibold"
        >
          Kịch bản mô phỏng
          <select
            id="validation-scenario"
            className={controlClass}
            value={scenario}
            disabled={locked}
            onChange={(event) => setScenario(event.target.value)}
          >
            <option value="pass">Đạt tiêu chí</option>
            <option value="fail">Không đạt tiêu chí</option>
            <option value="error">Lỗi đánh giá</option>
          </select>
        </label>
      </div>
      <p className="mt-2 text-xs leading-5 break-all text-muted-foreground">
        {selected.checksum} · Tập held-out riêng; không dùng để huấn luyện.
      </p>
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
        <p className="max-w-xl text-xs leading-5 text-muted-foreground">
          Tiêu chí mock: Recall ≥ 93%, FPR ≤ 4%, F1 ≥ 91%. So sánh hai cấu hình
          trên cùng dataset đã chọn.
        </p>
        <Button
          variant="outline"
          disabled={locked || !!formError}
          onClick={validate}
        >
          <Play aria-hidden="true" />
          {running
            ? "Đang đánh giá…"
            : evaluation
              ? "Chạy lại validation"
              : "Chạy validation"}
        </Button>
      </div>
      {error && (
        <p
          role="alert"
          className="mt-4 rounded-md border border-destructive/30 bg-destructive/5 p-3 text-xs leading-5 text-destructive"
        >
          {error}
        </p>
      )}
      {running ? (
        <div aria-busy="true" role="status" className="mt-5 space-y-3">
          <p className="text-xs text-muted-foreground">
            Đang mô phỏng đánh giá bản đề xuất…
          </p>
          {[1, 2, 3].map((item) => (
            <div
              key={item}
              className="h-8 animate-pulse rounded bg-muted motion-reduce:animate-none"
            />
          ))}
        </div>
      ) : evaluation && matched ? (
        <div className="mt-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Status success={evaluation.passed}>
              {evaluation.passed ? (
                <CheckCircle size={14} aria-hidden="true" />
              ) : (
                <WarningCircle size={14} aria-hidden="true" />
              )}
              {evaluation.passed
                ? "Đạt điều kiện phê duyệt"
                : "Không đạt · Chặn freeze"}
            </Status>
            <span className="text-xs break-all text-muted-foreground">
              {evaluation.id} · {evaluation.at}
            </span>
          </div>
          <Facts
            items={[
              ["Dataset version", evaluation.dataset],
              ["Model version", evaluation.model],
              ["Config version", evaluation.config],
            ]}
          />
          <div className="overflow-x-auto rounded-lg border border-border">
            <table className="w-full text-left text-xs tabular-nums">
              <caption className="sr-only">
                So sánh số liệu mock trên cùng tập held-out đã chọn
              </caption>
              <thead className="bg-muted/50">
                <tr>
                  {["Chỉ số", "Hiện tại", "Đề xuất", "Tiêu chí"].map(
                    (label) => (
                      <th
                        scope="col"
                        className="px-3 py-3 font-semibold"
                        key={label}
                      >
                        {label}
                      </th>
                    )
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {METRICS.map((metric) => (
                  <tr key={metric.key}>
                    <th scope="row" className="px-3 py-3 font-medium">
                      {metric.label}
                    </th>
                    <td className="px-3 py-3">
                      {evaluation.baseline[metric.key].toFixed(1)}%
                    </td>
                    <td className="px-3 py-3 font-semibold">
                      {evaluation.candidate[metric.key].toFixed(1)}%
                    </td>
                    <td className="px-3 py-3 whitespace-nowrap text-muted-foreground">
                      {metric.rule}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="text-xs leading-5 text-muted-foreground">
            Số liệu minh họa theo kịch bản, không phải kết quả chạy mô hình thực
            tế.
          </p>
        </div>
      ) : (
        !running && (
          <div className="mt-5 rounded-lg border border-dashed border-border p-5 text-center">
            <p className="text-sm font-medium">Chưa có validation hợp lệ</p>
            <p className="mt-1 text-xs leading-5 text-muted-foreground">
              {draft
                ? "Hoàn tất bản nháp, chọn dataset và chạy validation để tiếp tục."
                : "Tạo bản nháp để bắt đầu đánh giá thay đổi."}
            </p>
          </div>
        )
      )}
    </Panel>
  )
}
