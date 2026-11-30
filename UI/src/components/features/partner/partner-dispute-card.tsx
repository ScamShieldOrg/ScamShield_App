import {
  Clock,
  MagnifyingGlass,
  WarningCircle,
  CheckCircle,
  XCircle,
  FileText,
} from "@phosphor-icons/react"
import type {
  DisputeListItem,
  DisputeStatus,
} from "@/features/dispute/types/dispute.types"
import { incidentDate } from "./incident-ui"

const states = {
  DRAFT: {
    label: "Bản nháp",
    icon: FileText,
    classes: "border-border bg-muted text-muted-foreground",
    description: "Hồ sơ chưa được gửi xét duyệt.",
  },
  PENDING: {
    label: "Chờ xét duyệt",
    icon: Clock,
    classes:
      "border-amber-200 bg-amber-50 text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200",
    description:
      "Đã tiếp nhận hồ sơ. Vui lòng chờ Moderator xem xét bằng chứng phản bác.",
  },
  IN_REVIEW: {
    label: "Đang xét duyệt",
    icon: MagnifyingGlass,
    classes:
      "border-blue-200 bg-blue-50 text-blue-900 dark:border-blue-800 dark:bg-blue-950/40 dark:text-blue-200",
    description:
      "Moderator đang đánh giá hồ sơ và bằng chứng phản bác của bạn.",
  },
  NEEDS_MORE_INFO: {
    label: "Cần bổ sung bằng chứng",
    icon: WarningCircle,
    classes:
      "border-orange-200 bg-orange-50 text-orange-900 dark:border-orange-800 dark:bg-orange-950/40 dark:text-orange-200",
    description: "Hồ sơ cần thêm thông tin để tiếp tục xét duyệt.",
  },
  APPROVED: {
    label: "Đã chấp nhận",
    icon: CheckCircle,
    classes:
      "border-emerald-200 bg-emerald-50 text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200",
    description:
      "Moderator đã chấp nhận hồ sơ phản bác. Xem kết quả xử lý bên dưới.",
  },
  REJECTED: {
    label: "Đã từ chối",
    icon: XCircle,
    classes:
      "border-rose-200 bg-rose-50 text-rose-900 dark:border-rose-800 dark:bg-rose-950/40 dark:text-rose-200",
    description:
      "Moderator duy trì xác nhận chỉ báo sau khi xem xét hồ sơ phản bác.",
  },
} satisfies Record<
  DisputeStatus,
  { label: string; icon: typeof Clock; classes: string; description: string }
>

export function PartnerDisputeCard({ dispute }: { dispute: DisputeListItem }) {
  const state = states[dispute.status] || {
    label: "Đang cập nhật",
    icon: FileText,
    classes: "border-border bg-muted text-muted-foreground",
    description: "Trạng thái hồ sơ đang được cập nhật.",
  }
  const Icon = state.icon
  return (
    <li className="space-y-4 rounded-lg border border-border bg-card p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h3 className="min-w-0 font-semibold wrap-anywhere">
          {dispute.disputeCode}
        </h3>
        <span
          className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold ${state.classes}`}
        >
          <Icon size={16} aria-hidden="true" />
          {state.label}
        </span>
      </div>
      <p className="text-sm leading-relaxed text-muted-foreground">
        {(dispute.status === "PENDING" || dispute.status === "IN_REVIEW"
          ? dispute.progressMessage
          : null) || state.description}
      </p>
      {dispute.status === "NEEDS_MORE_INFO" && dispute.supplementReason && (
        <div className="space-y-1 rounded-lg bg-muted p-3 text-sm">
          <p className="font-semibold">Thông tin cần bổ sung</p>
          <p className="wrap-anywhere whitespace-pre-wrap">
            {dispute.supplementReason}
          </p>
          {dispute.supplementDeadline && (
            <p className="text-xs text-muted-foreground">
              Hạn bổ sung: {incidentDate(dispute.supplementDeadline)}
            </p>
          )}
        </div>
      )}
      {(dispute.resolutionReason ||
        dispute.resolutionAction === "CORRECT_PARTNER") && (
        <div className="space-y-2 border-t border-border pt-3 text-sm">
          <p className="font-semibold">Kết quả xử lý</p>
          {dispute.resolutionAction === "CORRECT_PARTNER" && (
            <p>Đã điều chỉnh liên kết thương hiệu; chỉ báo vẫn còn hiệu lực.</p>
          )}
          {dispute.resolutionReason && (
            <p className="wrap-anywhere whitespace-pre-wrap">
              {dispute.resolutionReason}
            </p>
          )}
        </div>
      )}
      <div className="flex flex-wrap gap-x-6 gap-y-2 border-t border-border pt-3 text-xs text-muted-foreground">
        <p>
          Đã gửi: <time>{incidentDate(dispute.createdAt)}</time>
        </p>
        {dispute.resolvedAt && (
          <p>
            Đã xử lý: <time>{incidentDate(dispute.resolvedAt)}</time>
          </p>
        )}
      </div>
    </li>
  )
}
