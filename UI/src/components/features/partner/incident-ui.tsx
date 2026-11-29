import type { PartnerIncident } from "@/features/partner/types/partner-incident.types"
export const incidentInput =
  "min-h-11 rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground focus-visible:outline-2 focus-visible:outline-primary disabled:opacity-50"
export const incidentButton =
  incidentInput +
  " inline-flex items-center justify-center gap-2 font-semibold hover:bg-muted"
export function IncidentLoading() {
  return (
    <div
      role="status"
      aria-label="Đang tải dữ liệu"
      className="animate-pulse space-y-3"
    >
      <div className="h-20 rounded-lg bg-muted" />
      <div className="h-48 rounded-lg bg-muted" />
      <span className="sr-only">Đang tải…</span>
    </div>
  )
}
export function IncidentError({
  message,
  retry,
}: {
  message: string
  retry: () => void
}) {
  return (
    <div
      role="alert"
      className="space-y-3 rounded-lg border border-destructive/40 bg-card p-5"
    >
      <p>{message}</p>
      <button className={incidentButton} onClick={retry}>
        Thử lại
      </button>
    </div>
  )
}
export function IncidentStatus({
  status,
}: {
  status: PartnerIncident["status"]
}) {
  return (
    <span
      className={`inline-flex rounded-md px-2 py-1 text-xs font-semibold ${status === "ACTIVE" ? "bg-destructive/10 text-destructive" : "bg-muted text-muted-foreground"}`}
    >
      {status === "ACTIVE" ? "Còn hiệu lực" : "Đã rút lại xác nhận"}
    </span>
  )
}
export function incidentDate(value: string | null) {
  if (!value) return "—"
  return new Intl.DateTimeFormat("vi-VN", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Asia/Ho_Chi_Minh",
  }).format(
    new Date(/(?:Z|[+-]\d{2}:\d{2})$/.test(value) ? value : `${value}+07:00`)
  )
}
