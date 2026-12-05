import { Button } from "@/components/ui/button"
import { Facts, Panel, Status } from "./governance-primitives"
import type { Governance } from "./use-threshold-governance"

export function GovernanceHistory({ state }: { state: Governance }) {
  const { versions, active, draft, audit, createDraft } = state
  return (
    <div className="space-y-5">
      <Panel
        id="versions"
        title="Lịch sử phiên bản"
        description="Mỗi phiên bản freeze giữ nguyên cấu hình, bằng chứng đánh giá và phê duyệt."
      >
        <div className="divide-y divide-border">
          {versions.map((version) => (
            <details
              key={version.id}
              className="group py-3 first:pt-0 last:pb-0"
            >
              <summary className="cursor-pointer rounded-md text-sm focus-visible:outline-2 focus-visible:outline-ring">
                <span className="inline-flex flex-wrap items-center gap-3 py-1">
                  <strong>{version.id}</strong>
                  <Status success={version.id === active.id}>
                    {version.id === active.id ? "Đang áp dụng" : "Đã freeze"}
                  </Status>
                  <span className="text-xs text-muted-foreground">
                    {version.approval?.at}
                  </span>
                  <span className="text-xs text-muted-foreground">
                    Xem chi tiết
                  </span>
                </span>
              </summary>
              <div className="mt-4 space-y-4 rounded-lg bg-muted/30 p-4">
                <Facts
                  items={[
                    ["Model version", version.model],
                    ["Dataset version", version.evaluation?.dataset ?? "—"],
                    ["Người tạo", version.createdBy],
                    ["Người phê duyệt", version.approval?.by ?? "—"],
                  ]}
                />
                <dl className="grid gap-3 text-xs sm:grid-cols-2">
                  <div>
                    <dt className="text-muted-foreground">
                      Thông số đã freeze
                    </dt>
                    <dd className="mt-1 leading-5">
                      LOW {version.params.low} · HIGH {version.params.high} · τ{" "}
                      {version.params.routing} · T {version.params.temperature}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-muted-foreground">
                      Kết quả validation · {version.evaluation?.id}
                    </dt>
                    <dd className="mt-1 leading-5">
                      Recall {version.evaluation?.candidate.recall}% · FPR{" "}
                      {version.evaluation?.candidate.fpr}% · F1{" "}
                      {version.evaluation?.candidate.f1}%
                    </dd>
                  </div>
                </dl>
                <p className="text-xs leading-5 break-words">
                  <span className="text-muted-foreground">
                    Lý do thay đổi:{" "}
                  </span>
                  {version.reason}
                </p>
                <p className="text-xs leading-5 break-words">
                  <span className="text-muted-foreground">
                    Ý kiến phê duyệt:{" "}
                  </span>
                  {version.approval?.note}
                </p>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={!!draft}
                  onClick={() => createDraft(version)}
                >
                  Tạo bản nháp từ {version.id}
                </Button>
                <p className="text-xs leading-5 text-muted-foreground">
                  Khôi phục thông số qua bản nháp mới; cần validation và phê
                  duyệt trước khi áp dụng.
                </p>
              </div>
            </details>
          ))}
        </div>
      </Panel>
      <Panel
        id="config-audit"
        title="Audit log cấu hình AI"
        description="Nhật ký mô phỏng theo thứ tự mới nhất; chỉ xem, không chỉnh sửa."
      >
        <ol className="divide-y divide-border">
          {audit.map((entry) => (
            <li
              key={entry.id}
              className="grid gap-2 py-4 first:pt-0 last:pb-0 md:grid-cols-[10rem_1fr]"
            >
              <p className="text-xs leading-5 text-muted-foreground">
                {entry.at}
                <span className="block font-mono">{entry.config}</span>
              </p>
              <div className="min-w-0">
                <p className="text-sm font-semibold">{entry.action}</p>
                <p className="mt-1 text-xs text-muted-foreground">
                  {entry.actor}
                </p>
                <p className="mt-2 text-xs leading-5 break-words">
                  {entry.detail}
                </p>
              </div>
            </li>
          ))}
        </ol>
      </Panel>
    </div>
  )
}
