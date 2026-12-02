"use client"

import { useState, useEffect } from "react"
import { ArrowDown, CaretDoubleRight } from "@phosphor-icons/react"
import { toast } from "react-toastify"
import { ReportSubmissionError } from "@/components/features/report/report-submission-error"
import { ReportForm } from "@/components/features/report/report-form"
import { RecentReportsTable } from "@/components/features/report/recent-reports-table"
import { ScamErrorCallout } from "@/components/features/check/scam-error-callout"
import { useScamCheckTheme } from "@/components/features/check/scam-check-theme"
import { ScamTactileSurface } from "@/components/features/check/scam-tactile-surface"
import { PageInfoTooltip } from "@/components/shared/page-info-tooltip"
import { cn } from "@/lib/utils"
import {
  submitScamReport,
  getMyReports,
} from "@/features/report/services/report.service"
import {
  CreateReportPayload,
  RecentReportItem,
} from "@/features/report/types/report.types"

export default function UserReportsNewPage() {
  const { theme } = useScamCheckTheme()
  const [reports, setReports] = useState<RecentReportItem[]>([])
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [uploadProgress, setUploadProgress] = useState(0)
  const [reportsRevision, setReportsRevision] = useState(0)
  const [settledRevision, setSettledRevision] = useState(-1)
  const [reportsError, setReportsError] = useState<string | null>(null)

  const isLoadingReports = settledRevision !== reportsRevision

  useEffect(() => {
    let active = true
    void getMyReports()
      .then((data) => {
        if (!active) return
        setReports(data || [])
        setReportsError(null)
      })
      .catch((err) => {
        if (!active) return
        setReports([])
        setReportsError(
          err instanceof Error
            ? err.message
            : "Không thể tải danh sách báo cáo gần đây."
        )
      })
      .finally(() => {
        if (active) setSettledRevision(reportsRevision)
      })
    return () => {
      active = false
    }
  }, [reportsRevision])

  const handleSubmit = async (payload: CreateReportPayload) => {
    if (isSubmitting) return
    setIsSubmitting(true)
    setUploadProgress(0)
    try {
      const res = await submitScamReport(payload, setUploadProgress)
      if (res.success) {
        toast.success("Đã gửi báo cáo. Vui lòng theo dõi kết quả kiểm duyệt.")
        const newReport: RecentReportItem = {
          id: res.reportId,
          targetValue: payload.targetIdentifier,
          targetType: payload.threatType,
          category: res.categoryName,
          submittedDate: "Vừa xong",
          evidenceCount: res.evidenceCount,
          status: "PENDING",
          rewardPoints: res.rewardPoints,
        }
        setReports((prev) => [newReport, ...prev])
      }
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : "Không thể gửi báo cáo lừa đảo. Vui lòng thử lại!"
      toast.error(<ReportSubmissionError message={message} />)
      throw err
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <div className="mx-auto w-full min-w-0 max-w-6xl space-y-5 font-sans antialiased">
      {/* Clean Page Header (aligned with /user/history and /user/reports) */}
      <header className="space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="font-heading text-2xl font-bold tracking-[-0.025em] text-foreground sm:text-3xl">
              Báo cáo đối tượng lừa đảo
            </h1>
            <PageInfoTooltip
              label="Thông tin trang báo cáo"
              text="Cung cấp thông tin và minh chứng để kiểm duyệt viên xác minh."
            />
          </div>

          <a
            href="#report-recent"
            className={cn(
              "inline-flex min-h-10 shrink-0 items-center justify-center gap-2 rounded-full border px-4 text-xs font-semibold transition-[background-color,border-color,color] duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring motion-reduce:transition-none",
              theme.secondaryButton
            )}
          >
            <span>Báo cáo gần đây</span>
            <ArrowDown size={14} weight="bold" aria-hidden="true" />
          </a>
        </div>

        {/* Simplified 1 » 2 » 3 Stepper Breadcrumb (directly on canvas) */}
        <nav aria-label="Các phần của báo cáo" className="pt-0.5">
          <ol className="flex flex-wrap items-center gap-y-1.5 text-xs font-semibold sm:text-sm">
            {[
              ["report-target", "Đối tượng"],
              ["report-evidence", "Thông tin & minh chứng"],
              ["report-confirmation", "Xác nhận"],
            ].map(([id, label], index, steps) => (
              <li key={id} className="inline-flex items-center">
                <a
                  href={`#${id}`}
                  className={cn(
                    "inline-flex min-h-9 items-center gap-2 rounded-full px-2 py-1 text-foreground transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring motion-reduce:transition-none",
                    theme.tableRowHover
                  )}
                >
                  <span
                    aria-hidden="true"
                    className={cn(
                      "grid size-6 shrink-0 place-items-center rounded-full border text-xs font-bold tabular-nums",
                      theme.tier1Icon
                    )}
                  >
                    {index + 1}
                  </span>
                  <span>{label}</span>
                </a>
                {index < steps.length - 1 && (
                  <CaretDoubleRight
                    aria-hidden="true"
                    size={14}
                    weight="bold"
                    className="mx-1.5 shrink-0 text-muted-foreground/60 sm:mx-2.5"
                  />
                )}
              </li>
            ))}
          </ol>
        </nav>
      </header>

      <ReportForm
        onSubmit={handleSubmit}
        isLoading={isSubmitting}
        uploadProgress={uploadProgress}
      />

      <div id="report-recent" tabIndex={-1} className="min-w-0 space-y-4 scroll-mt-24">
        {reportsError && (
          <ScamErrorCallout
            title="Chưa thể tải báo cáo gần đây"
            message={reportsError}
            preserveDraftHint={false}
            isBusy={isLoadingReports}
            onRetry={() => setReportsRevision((v) => v + 1)}
          />
        )}
        <ScamTactileSurface className="p-4 sm:p-5">
          <RecentReportsTable
            items={reports}
            isLoading={isLoadingReports}
            compact
          />
        </ScamTactileSurface>
      </div>
    </div>
  )
}
