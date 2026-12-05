import { useState } from "react"
import { Button } from "@/components/ui/button"
import { LockSimple, RocketLaunch, ShieldCheck } from "@phosphor-icons/react"
import { controlClass, Panel } from "./governance-primitives"
import { MOCK_ADMIN } from "./threshold-mock-data"
import type { Governance } from "./use-threshold-governance"

export function ApprovalPanel({ state }: { state: Governance }) {
  const [activationConfirmed, setActivationConfirmed] = useState(false)
  const {
    draft,
    matched,
    evaluation,
    running,
    note,
    confirmed,
    canApprove,
    setNote,
    setConfirmed,
    approve,
    activate,
  } = state
  const ready =
    !!draft && !draft.approval && matched && !!evaluation?.passed && !running
  return (
    <Panel
      id="approval"
      title="Phê duyệt & phát hành"
      description="Chỉ freeze khi có bằng chứng validation đạt và xác nhận của Administrator."
    >
      <ol className="mb-5 space-y-3 text-xs">
        {[
          ["Có bản cấu hình đề xuất", !!draft],
          ["Validation khớp dataset / model / config", matched],
          ["Kết quả đạt tiêu chí đánh giá", matched && !!evaluation?.passed],
        ].map(([label, ok]) => (
          <li key={String(label)} className="flex items-start gap-2">
            <ShieldCheck
              size={17}
              aria-hidden="true"
              className={
                ok
                  ? "shrink-0 text-emerald-700 dark:text-emerald-300"
                  : "shrink-0 text-muted-foreground"
              }
            />
            <span>
              {String(label)}{" "}
              <span className="text-muted-foreground">
                · {ok ? "Đã đáp ứng" : "Chưa đáp ứng"}
              </span>
            </span>
          </li>
        ))}
      </ol>
      {draft?.approval ? (
        <div className="space-y-4">
          <div className="rounded-lg border border-border bg-muted/40 p-4 text-xs leading-5">
            <p className="flex items-center gap-2 font-semibold">
              <LockSimple size={16} aria-hidden="true" />
              {draft.id} đã được freeze
            </p>
            <p className="mt-2">Phê duyệt: {draft.approval.by}</p>
            <p>{draft.approval.at}</p>
            <p className="mt-2 break-words">{draft.approval.note}</p>
          </div>
          <label className="flex cursor-pointer items-start gap-2 text-xs leading-5">
            <input
              type="checkbox"
              className="mt-1 size-4 shrink-0 accent-primary"
              checked={activationConfirmed}
              onChange={(event) => setActivationConfirmed(event.target.checked)}
            />
            Tôi xác nhận thay thế {state.active.id} bằng {draft.id} trong phiên
            mô phỏng.
          </label>
          <Button
            className="w-full"
            disabled={!activationConfirmed}
            onClick={activate}
          >
            <RocketLaunch aria-hidden="true" />
            Kích hoạt {draft.id}
          </Button>
        </div>
      ) : (
        <fieldset disabled={!ready} className="min-w-0 space-y-4">
          <legend className="sr-only">Xác nhận phê duyệt cấu hình</legend>
          <p className="text-xs leading-5 break-words text-muted-foreground">
            Người phê duyệt (mock):{" "}
            <strong className="text-foreground">{MOCK_ADMIN}</strong>
          </p>
          <label
            htmlFor="approval-note"
            className="block text-xs font-semibold"
          >
            Ý kiến phê duyệt <span className="text-destructive">*</span>
            <textarea
              id="approval-note"
              rows={3}
              maxLength={1000}
              className={controlClass}
              value={note}
              onChange={(event) => setNote(event.target.value)}
              placeholder="Ghi nhận kết quả và lý do chấp nhận thay đổi."
            />
          </label>
          <label className="flex cursor-pointer items-start gap-2 text-xs leading-5">
            <input
              type="checkbox"
              className="mt-1 size-4 shrink-0 accent-primary"
              checked={confirmed}
              onChange={(event) => setConfirmed(event.target.checked)}
            />
            Tôi đã kiểm tra kết quả held-out validation và đồng ý freeze phiên
            bản này.
          </label>
          <Button className="w-full" disabled={!canApprove} onClick={approve}>
            <LockSimple aria-hidden="true" />
            Phê duyệt & freeze
          </Button>
        </fieldset>
      )}
      <p className="mt-4 text-xs leading-5 text-muted-foreground">
        {draft?.approval
          ? "Freeze đã khóa thông số. Kích hoạt là bước riêng và sẽ ghi thêm audit log."
          : ready
            ? "Nhập ý kiến và xác nhận để tiếp tục. Freeze không tự động kích hoạt."
            : "Phê duyệt đang khóa: cần validation hợp lệ và đạt tiêu chí."}
      </p>
    </Panel>
  )
}
