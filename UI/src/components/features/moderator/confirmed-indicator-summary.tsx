"use client"

import { useCallback } from "react"
import { getConfirmedIndicator } from "@/features/partner/services/partner-incident.service"
import { useIncidentResource } from "@/features/partner/hooks/use-incident-resource"
import {
  IncidentError,
  IncidentLoading,
  IncidentStatus,
  incidentDate,
} from "@/components/features/partner/incident-ui"

export function ConfirmedIndicatorSummary({
  id,
  sourceReportCode,
}: {
  id: number
  sourceReportCode?: string | null
}) {
  const load = useCallback(() => getConfirmedIndicator(id), [id])
  const { data, error, retry } = useIncidentResource(String(id), load)

  return (
    <section className="space-y-4 rounded-2xl border border-border bg-card p-4 sm:p-5">
      <h2 className="text-base font-semibold">Chỉ báo đã xác nhận</h2>
      {error ? (
        <IncidentError message={error} retry={retry} />
      ) : !data ? (
        <IncidentLoading />
      ) : (
        <>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="min-w-0 text-sm font-semibold wrap-anywhere">
              {data.indicatorValue}
            </p>
            <IncidentStatus status={data.status} />
          </div>
          <dl className="space-y-4 text-sm">
            <div>
              <dt className="text-xs text-muted-foreground">
                Thời điểm xác nhận chỉ báo
              </dt>
              <dd className="mt-1">{incidentDate(data.confirmedAt)}</dd>
            </div>
            {sourceReportCode !== undefined && (
              <div>
                <dt className="text-xs text-muted-foreground">Báo cáo nguồn</dt>
                <dd className="mt-1">
                  {sourceReportCode || "Chưa có báo cáo nguồn liên kết."}
                </dd>
              </div>
            )}
            <div>
              <dt className="font-medium">Lý do công khai chỉ báo</dt>
              <dd className="mt-2 leading-relaxed wrap-anywhere whitespace-pre-wrap">
                {data.publicReason || "Chưa có lý do công khai."}
              </dd>
            </div>
            <div>
              <dt className="font-medium">
                Tóm tắt bằng chứng đã loại bỏ thông tin nhạy cảm
              </dt>
              <dd className="mt-2 leading-relaxed wrap-anywhere whitespace-pre-wrap">
                {data.publicEvidenceSummary || "Chưa có tóm tắt bằng chứng."}
              </dd>
            </div>
            {data.partnerId != null && (
              <div>
                <dt className="text-xs text-muted-foreground">
                  Liên kết đối tác
                </dt>
                <dd className="mt-1">
                  {data.partnerName || "Đối tác doanh nghiệp"}
                </dd>
                <dd className="mt-1 text-muted-foreground">
                  {incidentDate(data.partnerReviewedAt)}
                </dd>
              </div>
            )}
          </dl>
        </>
      )}
    </section>
  )
}
