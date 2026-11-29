"use client"

import { useCallback, useState } from "react"
import Link from "next/link"
import {
  ArrowLeft,
  Bank,
  Buildings,
  CalendarCheck,
  CheckCircle,
  FileText,
  Globe,
  Info,
  Phone,
  Scales,
  ShieldCheck,
  Tag,
  X,
} from "@phosphor-icons/react"
import { PartnerDisputeCard } from "./partner-dispute-card"
import { getPartnerIncident } from "@/features/partner/services/partner-incident.service"
import { getMyDisputes } from "@/features/dispute/services/dispute.service"
import { useIncidentResource } from "@/features/partner/hooks/use-incident-resource"
import { DisputeSubmissionForm } from "@/components/features/dispute/dispute-submission-form"
import type { PartnerIncident } from "@/features/partner/types/partner-incident.types"
import {
  IncidentError,
  IncidentLoading,
  IncidentStatus,
  incidentButton,
  incidentDate,
} from "./incident-ui"
import { cn } from "@/lib/utils"

const INDICATOR_TYPE_META: Record<
  PartnerIncident["indicatorType"],
  { label: string; icon: typeof Globe }
> = {
  URL: { label: "URL / Website", icon: Globe },
  PHONE: { label: "Số điện thoại", icon: Phone },
  BANK_ACCOUNT: { label: "Tài khoản ngân hàng", icon: Bank },
}

export function PartnerIncidentDetail({ id }: { id: number }) {
  const [showForm, setShowForm] = useState(false)
  const [disputePage, setDisputePage] = useState(0)
  const [notice, setNotice] = useState("")

  const load = useCallback(async () => {
    const [incident, disputes, openDisputes] = await Promise.all([
      getPartnerIncident(id),
      getMyDisputes({ confirmedIndicatorId: id, page: disputePage, size: 10 }),
      getMyDisputes({
        confirmedIndicatorId: id,
        status: ["PENDING", "IN_REVIEW", "NEEDS_MORE_INFO"],
        page: 0,
        size: 1,
      }),
    ])
    return {
      incident,
      disputes,
      hasOpenDispute:
        (openDisputes.totalItems ?? openDisputes.totalElements ?? 0) > 0,
    }
  }, [id, disputePage])

  const { data, error, retry } = useIncidentResource(
    `${id}:${disputePage}`,
    load
  )

  if (error) return <IncidentError message={error} retry={retry} />
  if (!data) return <IncidentLoading />

  const i = data.incident
  const disputes = data.disputes.data || data.disputes.content || []
  const canSubmitDispute = i.status === "ACTIVE" && !data.hasOpenDispute
  const indicatorMeta = INDICATOR_TYPE_META[i.indicatorType] ?? {
    label: i.indicatorType,
    icon: Globe,
  }
  const IndicatorIcon = indicatorMeta.icon

  const metadataItems = [
    {
      label: "Loại chỉ báo",
      value: indicatorMeta.label,
      icon: IndicatorIcon,
      highlight: false,
    },
    {
      label: "Loại lừa đảo",
      value: i.category || "Chưa phân loại",
      icon: Tag,
      highlight: false,
    },
    {
      label: "Ngày xác nhận",
      value: incidentDate(i.confirmedAt),
      icon: CalendarCheck,
      highlight: false,
    },
    {
      label: "Thương hiệu bị mạo danh",
      value: i.partnerName || "Không liên kết",
      icon: Buildings,
      highlight: Boolean(i.partnerName),
    },
  ]

  return (
    <section className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href="/business-partner/incidents"
          className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-card px-3 py-1.5 text-sm font-medium text-foreground transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
        >
          <ArrowLeft size={15} aria-hidden="true" />
          <span>Danh sách vụ việc</span>
        </Link>

        <span className="text-xs font-medium text-muted-foreground tabular-nums">
          Mã vụ việc #{i.id}
        </span>
      </div>

      {/* Hero Summary Card */}
      <header className="space-y-5 rounded-2xl border border-border bg-card p-5 shadow-xs sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0 flex-1 space-y-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <IncidentStatus status={i.status} />
              <span className="inline-flex items-center gap-1.5 rounded-md border border-border bg-muted/50 px-2.5 py-1 text-xs font-medium text-foreground">
                <IndicatorIcon
                  size={14}
                  className="text-muted-foreground"
                  aria-hidden="true"
                />
                {indicatorMeta.label}
              </span>
            </div>

            <h1 className="font-heading text-xl font-bold break-all text-foreground sm:text-2xl">
              {i.indicatorValue}
            </h1>
          </div>

          {canSubmitDispute && !showForm && (
            <button
              type="button"
              aria-expanded={showForm}
              aria-controls="partner-counter-evidence"
              onClick={() => setShowForm(true)}
              className="inline-flex min-h-10 shrink-0 cursor-pointer items-center justify-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground shadow-xs transition-colors hover:bg-primary/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            >
              <Scales size={16} aria-hidden="true" />
              <span>Gửi bằng chứng phản bác</span>
            </button>
          )}
        </div>

        <dl className="grid gap-3 border-t border-border/70 pt-4 sm:grid-cols-2 lg:grid-cols-4">
          {metadataItems.map(({ label, value, icon: ItemIcon, highlight }) => (
            <div
              key={label}
              className={cn(
                "rounded-xl border p-3.5",
                highlight
                  ? "border-primary/25 bg-primary/5"
                  : "border-border/70 bg-muted/25"
              )}
            >
              <dt className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
                <ItemIcon size={14} className="shrink-0" aria-hidden="true" />
                <span>{label}</span>
              </dt>
              <dd className="mt-1.5 text-sm font-bold break-words text-foreground">
                {value}
              </dd>
            </div>
          ))}
        </dl>

        {i.status === "RETRACTED" && (
          <div
            role="status"
            className="flex items-start gap-2.5 rounded-xl border border-border bg-muted/60 p-4 text-sm text-foreground"
          >
            <Info
              size={18}
              className="mt-0.5 shrink-0 text-muted-foreground"
              aria-hidden="true"
            />
            <p className="leading-relaxed">
              Xác nhận đã được rút lại ngày{" "}
              <strong className="font-semibold">
                {incidentDate(i.retractedAt)}
              </strong>
              . Vụ việc được lưu trong lịch sử và không tính vào số vụ việc còn
              hiệu lực.
            </p>
          </div>
        )}
      </header>

      {/* Verification Result Card */}
      <article className="space-y-4 rounded-2xl border border-border bg-card p-5 shadow-xs sm:p-6">
        <div className="flex items-center gap-2.5 border-b border-border/70 pb-3.5">
          <div className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
            <ShieldCheck size={18} weight="duotone" aria-hidden="true" />
          </div>
          <div>
            <h2 className="font-heading text-base font-bold text-foreground">
              Kết quả xác minh
            </h2>
            <p className="text-xs text-muted-foreground">
              Thông tin công khai được ghi nhận sau quá trình kiểm duyệt.
            </p>
          </div>
        </div>

        <div className="grid gap-4 md:grid-cols-2">
          <div className="space-y-2 rounded-xl border border-border/80 bg-muted/20 p-4">
            <h3 className="flex items-center gap-1.5 text-xs font-bold tracking-wide text-muted-foreground uppercase">
              <FileText size={14} aria-hidden="true" />
              <span>Lý do xác minh công khai</span>
            </h3>
            <p className="text-sm leading-relaxed break-words whitespace-pre-wrap text-foreground">
              {i.publicReason || (
                <span className="text-muted-foreground italic">
                  Chưa có lý do công khai.
                </span>
              )}
            </p>
          </div>

          <div className="space-y-2 rounded-xl border border-border/80 bg-muted/20 p-4">
            <h3 className="flex items-center gap-1.5 text-xs font-bold tracking-wide text-muted-foreground uppercase">
              <ShieldCheck size={14} aria-hidden="true" />
              <span>Tóm tắt bằng chứng đã rà soát</span>
            </h3>
            <p className="text-sm leading-relaxed break-words whitespace-pre-wrap text-foreground">
              {i.publicEvidenceSummary || (
                <span className="text-muted-foreground italic">
                  Chưa có tóm tắt bằng chứng.
                </span>
              )}
            </p>
          </div>
        </div>
      </article>

      {notice && (
        <div
          role="status"
          className="flex items-center gap-2.5 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-4 text-sm font-medium text-emerald-900 dark:border-emerald-400/30 dark:bg-emerald-500/15 dark:text-emerald-100"
        >
          <CheckCircle
            size={18}
            weight="fill"
            className="shrink-0 text-emerald-600 dark:text-emerald-400"
            aria-hidden="true"
          />
          <span>{notice}</span>
        </div>
      )}

      {showForm && canSubmitDispute && (
        <section
          id="partner-counter-evidence"
          className="space-y-4 rounded-2xl border border-primary/35 bg-card p-5 shadow-xs sm:p-6"
        >
          <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border/70 pb-3">
            <div>
              <h2 className="font-heading text-base font-bold text-foreground">
                Bằng chứng phản bác
              </h2>
              <p className="mt-0.5 text-xs text-muted-foreground">
                Cung cấp tài liệu chứng minh chỉ báo này thuộc quyền sở hữu hợp
                pháp hoặc không có hành vi mạo danh.
              </p>
            </div>
            <button
              type="button"
              aria-expanded={showForm}
              aria-controls="partner-counter-evidence"
              onClick={() => setShowForm(false)}
              className="inline-flex min-h-9 shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-border bg-muted px-3 py-1.5 text-xs font-semibold text-foreground transition-colors hover:bg-muted/80 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            >
              <X size={14} aria-hidden="true" />
              <span>Đóng biểu mẫu</span>
            </button>
          </div>
          <DisputeSubmissionForm
            incident={{
              id: i.id,
              indicatorType: i.indicatorType,
              indicatorValue: i.indicatorValue,
            }}
            onSuccess={() => {
              setShowForm(false)
              setNotice(
                "Đã gửi hồ sơ phản bác. Bạn có thể theo dõi kết quả bên dưới."
              )
              retry()
            }}
          />
        </section>
      )}

      {/* Dispute History Card */}
      <section className="space-y-4 rounded-2xl border border-border bg-card p-5 shadow-xs sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/70 pb-3.5">
          <div className="flex items-center gap-2">
            <Scales
              size={18}
              className="text-muted-foreground"
              aria-hidden="true"
            />
            <h2 className="font-heading text-base font-bold text-foreground">
              Hồ sơ phản bác của bạn
            </h2>
          </div>
          <span className="rounded-full bg-muted px-2.5 py-0.5 text-xs font-semibold text-muted-foreground tabular-nums">
            {disputes.length} hồ sơ
          </span>
        </div>

        {disputes.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-border bg-muted/20 px-4 py-8 text-center">
            <FileText
              size={28}
              className="text-muted-foreground/70"
              aria-hidden="true"
            />
            <p className="text-sm font-medium text-foreground">
              Bạn chưa gửi hồ sơ phản bác cho vụ việc này.
            </p>
            {canSubmitDispute && !showForm && (
              <p className="text-xs text-muted-foreground">
                Nếu phát hiện nhầm lẫn, bạn có thể nhấn{" "}
                <button
                  type="button"
                  onClick={() => setShowForm(true)}
                  className="font-semibold text-primary underline underline-offset-2 hover:text-primary/80"
                >
                  Gửi bằng chứng phản bác
                </button>{" "}
                để yêu cầu rà soát lại.
              </p>
            )}
          </div>
        ) : (
          <ul className="space-y-3">
            {disputes.map((d) => (
              <PartnerDisputeCard key={d.id} dispute={d} />
            ))}
          </ul>
        )}

        {data.disputes.totalPages > 1 && (
          <nav
            className="flex items-center justify-between border-t border-border/70 pt-3"
            aria-label="Phân trang hồ sơ phản bác"
          >
            <span className="text-xs text-muted-foreground tabular-nums">
              Trang {disputePage + 1} / {data.disputes.totalPages}
            </span>
            <div className="flex gap-2">
              <button
                className={incidentButton}
                disabled={disputePage === 0}
                onClick={() => setDisputePage((p) => p - 1)}
              >
                Trước
              </button>
              <button
                className={incidentButton}
                disabled={disputePage + 1 >= data.disputes.totalPages}
                onClick={() => setDisputePage((p) => p + 1)}
              >
                Sau
              </button>
            </div>
          </nav>
        )}
      </section>
    </section>
  )
}
