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

export function ConfirmedIndicatorSummary({ id }: { id: number }) {
  const load = useCallback(() => getConfirmedIndicator(id), [id])
  const { data, error, retry } = useIncidentResource(String(id), load)

  return (
    <section className="space-y-4 rounded-2xl border border-border bg-card p-4 sm:p-5">
      <h2 className="text-base font-semibold">Liên kết đối tác đã xác nhận</h2>
      {error ? (
        <IncidentError message={error} retry={retry} />
      ) : !data ? (
        <IncidentLoading />
      ) : (
        <>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="min-w-0 text-sm font-semibold wrap-anywhere">
              {data.partnerName || "Không liên kết đối tác"}
            </p>
            <IncidentStatus status={data.status} />
          </div>
          <dl className="space-y-4 text-sm">
            <div>
              <dt className="text-xs text-muted-foreground">
                Thời điểm xác nhận liên kết
              </dt>
              <dd className="mt-1">{incidentDate(data.partnerReviewedAt)}</dd>
            </div>
            {data.partnerId != null && (
              <>
                <div>
                  <dt className="font-medium">
                    Lý do xét duyệt được công khai
                  </dt>
                  <dd className="mt-2 leading-relaxed wrap-anywhere whitespace-pre-wrap">
                    {data.publicReason || "Chưa có nội dung công khai."}
                  </dd>
                </div>
                <div>
                  <dt className="font-medium">
                    Tóm tắt bằng chứng đã loại bỏ thông tin nhạy cảm
                  </dt>
                  <dd className="mt-2 leading-relaxed wrap-anywhere whitespace-pre-wrap">
                    {data.publicEvidenceSummary ||
                      "Chưa có tóm tắt bằng chứng."}
                  </dd>
                </div>
              </>
            )}
          </dl>
        </>
      )}
    </section>
  )
}
