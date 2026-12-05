import Link from "next/link"
import {
  CircleNotch,
  FilePdf,
  Image as ImageIcon,
  ShieldCheck,
  ClockCounterClockwise,
  Warning,
  UserCircle,
  CalendarBlank,
  ChartBar,
  Files,
  ChatText,
  PaperPlaneTilt,
  Prohibit,
  Crosshair,
} from "@phosphor-icons/react"
import {
  type AdminAbuseEscalationDetail,
  formatDate,
  formatDateTime,
  formatFlagTypeAlert,
  formatUserStatus,
} from "@/features/admin/services/admin-abuse-escalations"

function MetricCard({
  label,
  value,
  context,
  tone,
  icon,
}: {
  label: string
  value: string
  context: string
  tone?: "danger" | "warning"
  icon?: React.ReactNode
}) {
  return (
    <div className="rounded-xl bg-muted/40 p-3.5 border border-border/60">
      <div className="flex items-center justify-between gap-2">
        <p className="text-[11px] text-muted-foreground font-semibold">{label}</p>
        {icon && <span className="text-muted-foreground">{icon}</span>}
      </div>
      <p
        className={`mt-1.5 font-heading text-2xl sm:text-3xl font-extrabold tracking-tight tabular-nums ${
          tone === "danger"
            ? "text-destructive"
            : tone === "warning"
            ? "text-amber-700 dark:text-amber-400"
            : "text-foreground"
        }`}
      >
        {value}
      </p>
      <p className="mt-1 text-[11px] text-muted-foreground">{context}</p>
    </div>
  )
}

export function EscalationDetail({
  detail,
  isLoading,
}: {
  detail: AdminAbuseEscalationDetail | null
  isLoading?: boolean
}) {
  if (isLoading) {
    return (
      <div className="flex h-96 items-center justify-center rounded-xl border border-border bg-card p-8">
        <CircleNotch size={28} className="animate-spin text-primary" />
        <span className="ml-3 text-xs text-muted-foreground">Đang tải chi tiết hồ sơ...</span>
      </div>
    )
  }

  if (!detail) {
    return (
      <div className="flex h-96 items-center justify-center rounded-xl border border-dashed border-border bg-card p-8 text-center text-xs text-muted-foreground">
        Vui lòng chọn một hồ sơ từ danh sách bên trái để xem chi tiết.
      </div>
    )
  }

  const { escalation, accountDetails, activity, recommendation, previousEscalations, reports, auditTrail } = detail
  const alertInfo = formatFlagTypeAlert(escalation.flagType)

  const reportsCount = reports?.length || 0
  const useActivityWindow = activity.totalReports > 0 && activity.totalReports >= reportsCount

  const totalReportsCount = useActivityWindow ? activity.totalReports : reportsCount
  const rejectedReportsCount = useActivityWindow
    ? activity.rejectedReports
    : reports?.filter(
        (r) =>
          r.status === "REJECTED" ||
          r.status === "WITHDRAWN" ||
          r.latestModeration?.action === "REJECT" ||
          Boolean(r.latestModeration?.reason)
      ).length || 0

  const distinctTargetsCount = useActivityWindow
    ? activity.distinctIndicators
    : new Set(reports?.map((r) => r.targetValue || r.indicatorId).filter(Boolean)).size ||
      reportsCount

  const has7d =
    activity.reports7d !== undefined && activity.reports7d > 0

  const rejectionRate =
    has7d &&
    activity.reviewedRejectedPercentage !== null &&
    activity.reviewedRejectedPercentage !== undefined
      ? Math.round(Number(activity.reviewedRejectedPercentage))
      : useActivityWindow &&
        activity.rejectedPercentage !== null &&
        activity.rejectedPercentage !== undefined
      ? Math.round(Number(activity.rejectedPercentage))
      : totalReportsCount > 0
      ? Math.round((rejectedReportsCount / totalReportsCount) * 100)
      : 0

  const rejectionContext = has7d
    ? `${activity.rejectedReports7d ?? 0}/${activity.reports7d} báo cáo (7 ngày)`
    : `${rejectedReportsCount}/${totalReportsCount} báo cáo`

  return (
    <div className="min-w-0 space-y-4">
      {/* Alert banner */}
      <section
        className="flex items-start gap-3 rounded-xl border border-amber-300/90 bg-amber-50/80 p-3.5 dark:border-amber-900/80 dark:bg-amber-950/30 text-amber-950 dark:text-amber-200"
        aria-labelledby="escalation-alert-heading"
      >
        <Warning size={18} weight="fill" className="mt-0.5 shrink-0 text-amber-600 dark:text-amber-400" />
        <div className="min-w-0">
          <h2
            id="escalation-alert-heading"
            className="font-heading text-xs font-bold text-amber-900 dark:text-amber-300"
          >
            {alertInfo.title}
          </h2>
          <p className="mt-0.5 text-[11px] leading-4 text-amber-900/85 dark:text-amber-200/85">
            {recommendation?.reason || alertInfo.description}
          </p>
        </div>
      </section>

      {/* Tài khoản bị xem xét */}
      <section
        className="rounded-xl border border-border bg-card p-4 shadow-2xs"
        aria-labelledby="account-heading"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2
            id="account-heading"
            className="flex items-center gap-1.5 font-heading text-xs font-bold uppercase tracking-wider text-muted-foreground"
          >
            <UserCircle size={16} weight="duotone" className="text-primary" />
            <span>Tài khoản bị xem xét</span>
          </h2>
          <span className="rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800 px-2.5 py-0.5 text-[10px] font-semibold tracking-wide uppercase">
            {formatUserStatus(escalation.userStatus)}
          </span>
        </div>
        <p className="mt-2.5 font-heading text-lg font-bold tracking-tight text-foreground">
          {escalation.fullName}
        </p>
        <p className="mt-0.5 font-mono text-xs text-muted-foreground">
          {escalation.userCode || `U-${String(escalation.userId).padStart(5, "0")}`} · {escalation.email}
        </p>
        <div className="mt-3 flex flex-wrap gap-4 border-t border-border pt-2.5 text-xs text-muted-foreground">
          <span className="inline-flex items-center gap-1.5">
            <CalendarBlank size={14} />
            Tham gia {formatDate(accountDetails?.joinedAt)}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <ShieldCheck size={14} />
            Uy tín: <strong className="text-foreground">{accountDetails?.reputationPoints ?? "—"}</strong>
          </span>
        </div>
      </section>

      {/* Hoạt động gửi báo cáo */}
      <section
        className="rounded-xl border border-border bg-card p-4 shadow-2xs"
        aria-labelledby="signals-heading"
      >
        <div className="flex items-center justify-between gap-3">
          <h2
            id="signals-heading"
            className="flex items-center gap-1.5 font-heading text-xs font-bold uppercase tracking-wider text-muted-foreground"
          >
            <ChartBar size={16} weight="duotone" className="text-primary" />
            <span>Hoạt động báo cáo</span>
          </h2>
          <span className="rounded-full bg-muted px-2 py-0.5 font-mono text-[10px] font-semibold text-muted-foreground">
            {useActivityWindow ? "24H QUA" : "TỔNG HỢP"}
          </span>
        </div>
        <div className="mt-3 grid gap-3 sm:grid-cols-3">
          <MetricCard
            label="Đã gửi"
            value={String(totalReportsCount)}
            context={useActivityWindow ? "Trong 24h qua" : "Tổng hồ sơ"}
            tone="danger"
            icon={<PaperPlaneTilt size={15} weight="duotone" />}
          />
          <MetricCard
            label="Bị từ chối"
            value={`${rejectionRate}%`}
            context={rejectionContext}
            tone="warning"
            icon={<Prohibit size={15} weight="duotone" />}
          />
          <MetricCard
            label="Đối tượng"
            value={String(distinctTargetsCount)}
            context="Mục tiêu khác nhau"
            icon={<Crosshair size={15} weight="duotone" />}
          />
        </div>
      </section>

      {/* Lịch sử hồ sơ lạm dụng trước đây của tài khoản */}
      {previousEscalations && previousEscalations.length > 0 && (
        <section
          className="rounded-xl border border-border bg-card p-4 shadow-2xs"
          aria-labelledby="prev-escalations-heading"
        >
          <h2
            id="prev-escalations-heading"
            className="flex items-center gap-1.5 font-heading text-xs font-bold uppercase tracking-wider text-muted-foreground"
          >
            <ClockCounterClockwise size={16} weight="duotone" className="text-primary" />
            <span>Hồ sơ lạm dụng trước đây ({previousEscalations.length})</span>
          </h2>
          <div className="mt-3 space-y-2">
            {previousEscalations.map((prev) => (
              <div
                key={prev.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border/70 bg-muted/20 px-3 py-2.5 text-xs"
              >
                <div className="min-w-0 flex-1 space-y-0.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <Link
                      href={`/admin/escalations/${prev.id}`}
                      className="font-mono font-bold text-primary hover:underline"
                    >
                      {prev.escalationCode} ↗
                    </Link>
                    <span className="rounded-full bg-secondary px-2 py-0.5 text-[10px] font-semibold text-secondary-foreground">
                      {prev.status}
                    </span>
                    <span className="font-mono text-[10px] text-muted-foreground">
                      {formatDateTime(prev.createdAt)}
                    </span>
                  </div>
                  {prev.reason && (
                    <p className="line-clamp-1 text-[11px] text-muted-foreground">{prev.reason}</p>
                  )}
                </div>
                <Link
                  href={`/admin/escalations/${prev.id}`}
                  className="shrink-0 rounded-md border border-border bg-background px-2.5 py-1 text-[11px] font-semibold text-foreground hover:bg-muted"
                >
                  Xem hồ sơ
                </Link>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Bằng chứng báo cáo liên quan */}
      <section
        className="rounded-xl border border-border bg-card p-4 shadow-2xs"
        aria-labelledby="evidence-heading"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2
            id="evidence-heading"
            className="flex items-center gap-1.5 font-heading text-xs font-bold uppercase tracking-wider text-muted-foreground"
          >
            <Files size={16} weight="duotone" className="text-primary" />
            <span>Bằng chứng liên quan</span>
          </h2>
          <span className="font-mono text-[10px] text-muted-foreground">
            {reportsCount} báo cáo
          </span>
        </div>

        <div className="mt-3 space-y-3">
          {reports && reports.length > 0 ? (
            reports.map((report) => {
              const statusLabel =
                report.status === "REJECTED"
                  ? "Đã từ chối"
                  : report.status === "APPROVED"
                  ? "Đã xác nhận"
                  : report.status || "Chờ xử lý"
              return (
                <div
                  key={report.id}
                  className="rounded-xl border border-border/80 bg-muted/20 p-3.5 space-y-2.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-bold text-foreground">
                        {(report.reportCode || `RPT-${report.id}`).replace(/^#/, "")}
                      </span>
                      <span className="text-xs font-medium text-foreground/90">
                        · {report.targetValue || "Đối tượng báo cáo"}
                      </span>
                      {report.categoryName && (
                        <span className="rounded-full bg-secondary px-2 py-0.5 text-[10px] font-medium text-secondary-foreground">
                          {report.categoryName}
                        </span>
                      )}
                    </div>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[10px] font-semibold ${
                        report.status === "REJECTED"
                          ? "bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300"
                          : report.status === "APPROVED"
                          ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300"
                          : "bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300"
                      }`}
                    >
                      {statusLabel}
                    </span>
                  </div>

                  {report.latestModeration?.reason && report.status === "REJECTED" && (
                    <div className="rounded-lg border border-rose-200/80 bg-rose-50/70 px-3 py-2 text-[11px] text-rose-900 dark:border-rose-900/60 dark:bg-rose-950/30 dark:text-rose-200">
                      <span className="font-bold">Lý do từ chối: </span>
                      {report.latestModeration.reason}
                    </div>
                  )}

                  {report.description && (
                    <p className="text-xs leading-relaxed text-foreground/90">
                      <span className="font-semibold text-muted-foreground">Mô tả: </span>
                      {report.description}
                    </p>
                  )}

                  {report.reportedMessage && (
                    <p className="rounded-lg border border-border/60 bg-background px-3 py-2 text-[11px] text-muted-foreground">
                      <span className="font-semibold text-foreground">Tin nhắn báo cáo: </span>
                      {report.reportedMessage}
                    </p>
                  )}

                  {report.latestModeration && (
                    <p className="text-[11px] text-muted-foreground">
                      Kiểm duyệt bởi{" "}
                      <span className="font-semibold text-foreground">
                        {report.latestModeration.moderatorName || "Kiểm duyệt viên"}
                      </span>{" "}
                      ({report.latestModeration.action}) · {formatDateTime(report.latestModeration.createdAt)}
                    </p>
                  )}

                  {report.evidences && report.evidences.length > 0 ? (
                    <div className="grid gap-2.5 pt-1 sm:grid-cols-2">
                      {report.evidences.map((ev) => {
                        const isPdf =
                          ev.evidenceType === "PDF" ||
                          ev.fileName?.toLowerCase().endsWith(".pdf")
                        return (
                          <div
                            key={ev.id}
                            className="rounded-lg border border-border bg-card p-2.5 space-y-2"
                          >
                            <div className="flex items-center justify-between gap-2 text-[11px]">
                              <span className="inline-flex items-center gap-1.5 font-medium text-foreground truncate">
                                {isPdf ? (
                                  <FilePdf size={15} className="shrink-0 text-destructive" />
                                ) : (
                                  <ImageIcon size={15} className="shrink-0 text-primary" />
                                )}
                                <span className="truncate">{ev.fileName || `Minh chứng #${ev.id}`}</span>
                              </span>
                              {ev.fileUrl && (
                                <a
                                  href={ev.fileUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="shrink-0 font-semibold text-primary hover:underline"
                                >
                                  Mở tệp
                                </a>
                              )}
                            </div>
                            {!isPdf && ev.fileUrl && (
                              <a
                                href={ev.fileUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="block overflow-hidden rounded-md border border-border/60 bg-muted/40"
                              >
                                <img
                                  src={ev.fileUrl}
                                  alt={ev.fileName || `Minh chứng ${report.reportCode}`}
                                  className="h-32 w-full object-cover transition-transform duration-200 hover:scale-[1.02]"
                                />
                              </a>
                            )}
                            {ev.ocrText && (
                              <p className="line-clamp-2 rounded bg-muted/50 px-2 py-1 font-mono text-[10px] text-muted-foreground">
                                OCR: {ev.ocrText}
                              </p>
                            )}
                          </div>
                        )
                      })}
                    </div>
                  ) : (
                    <p className="text-[11px] italic text-muted-foreground">
                      Không có tệp minh chứng đính kèm cho báo cáo này.
                    </p>
                  )}
                </div>
              )
            })
          ) : (
            <p className="rounded-lg border border-dashed border-border py-6 text-center text-xs text-muted-foreground">
              Không có báo cáo liên quan đính kèm.
            </p>
          )}
        </div>
      </section>

      {/* Nội dung kiểm duyệt viên chuyển */}
      <section
        className="rounded-xl border border-border bg-card p-4 shadow-2xs"
        aria-labelledby="handoff-heading"
      >
        <h2
          id="handoff-heading"
          className="flex items-center gap-1.5 font-heading text-xs font-bold uppercase tracking-wider text-muted-foreground"
        >
          <ChatText size={16} weight="duotone" className="text-primary" />
          <span>Ghi chú từ kiểm duyệt viên</span>
        </h2>
        <blockquote className="mt-3 rounded-lg bg-muted/35 p-3.5 border-l-2 border-primary text-xs leading-relaxed text-foreground font-medium">
          “{escalation.reason}”
        </blockquote>
        {escalation.evidence && (
          <p className="mt-2.5 flex items-start gap-1.5 rounded-lg border border-border/70 bg-muted/20 px-3 py-2 text-[11px] text-muted-foreground">
            <ShieldCheck size={14} className="mt-0.5 shrink-0 text-primary" />
            <span>
              <strong className="text-foreground">Ghi chú bằng chứng:</strong> {escalation.evidence}
            </span>
          </p>
        )}
        <p className="mt-3 font-mono text-[10px] text-muted-foreground">
          {escalation.createdByName || "Kiểm duyệt viên"} · Kiểm duyệt viên ·{" "}
          {formatDateTime(escalation.createdAt)}
        </p>
      </section>

      {/* Lịch sử kiểm toán (Audit Trail) */}
      {auditTrail && auditTrail.length > 0 && (
        <section
          className="rounded-xl border border-border bg-card p-4 shadow-xs"
          aria-labelledby="audit-heading"
        >
          <h2
            id="audit-heading"
            className="flex items-center gap-1.5 font-heading text-sm font-bold text-foreground"
          >
            <ClockCounterClockwise size={16} className="text-primary" />
            <span>Nhật ký kiểm toán hồ sơ</span>
          </h2>
          <ol className="mt-3 space-y-2.5">
            {auditTrail.map((entry) => (
              <li
                key={entry.id}
                className="rounded-lg border border-border/70 bg-muted/20 px-3 py-2.5 text-xs"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-semibold text-foreground">
                    {entry.actorName || "Hệ thống"} ·{" "}
                    <span className="font-mono text-[11px] text-primary">{entry.action}</span>
                  </span>
                  <span className="font-mono text-[10px] text-muted-foreground">
                    {formatDateTime(entry.createdAt)}
                  </span>
                </div>
                {(entry.previousValue || entry.newValue) && (
                  <p className="mt-1 font-mono text-[10px] text-muted-foreground">
                    {entry.previousValue || "—"} → {entry.newValue || "—"}
                  </p>
                )}
                {entry.reason && (
                  <p className="mt-1 text-[11px] text-muted-foreground">{entry.reason}</p>
                )}
              </li>
            ))}
          </ol>
        </section>
      )}
    </div>
  )
}
