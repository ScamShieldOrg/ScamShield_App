"use client"
import { useCallback, useState } from "react"
import Link from "next/link"
import { PartnerDisputeCard } from "./partner-dispute-card"
import { getPartnerIncident } from "@/features/partner/services/partner-incident.service"
import { getMyDisputes } from "@/features/dispute/services/dispute.service"
import { useIncidentResource } from "@/features/partner/hooks/use-incident-resource"
import { DisputeSubmissionForm } from "@/components/features/dispute/dispute-submission-form"
import {
  IncidentError,
  IncidentLoading,
  IncidentStatus,
  incidentButton,
  incidentDate,
} from "./incident-ui"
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
    return { incident, disputes, hasOpenDispute: (openDisputes.totalItems ?? openDisputes.totalElements ?? 0) > 0 }
  }, [id, disputePage])
  const { data, error, retry } = useIncidentResource(
    `${id}:${disputePage}`,
    load
  )
  if (error) return <IncidentError message={error} retry={retry} />
  if (!data) return <IncidentLoading />
  const i = data.incident
  const disputes = data.disputes.data || data.disputes.content || []
  const canSubmitDispute =
    i.status === "ACTIVE" && !data.hasOpenDispute
  return (
    <section className="space-y-6">
      <Link
        className="text-sm text-primary underline"
        href="/business-partner/incidents"
      >
        ← Danh sách vụ việc
      </Link>
      <header className="space-y-3">
        <h1 className="font-heading text-2xl font-bold break-all">
          {i.indicatorValue}
        </h1>
        <IncidentStatus status={i.status} />
      </header>
      <dl className="grid gap-4 rounded-lg border border-border bg-card p-5 sm:grid-cols-2">
        {[
          ["Loại chỉ báo", i.indicatorType],
          ["Loại lừa đảo", i.category || "Chưa phân loại"],
          ["Ngày xác nhận", incidentDate(i.confirmedAt)],
          ["Thương hiệu bị mạo danh", i.partnerName],
        ].map(([label, value]) => (
          <div key={label}>
            <dt className="text-sm text-muted-foreground">{label}</dt>
            <dd className="mt-1 font-semibold">{value}</dd>
          </div>
        ))}
      </dl>
      <article className="space-y-4 rounded-lg border border-border bg-card p-5">
        <h2 className="text-lg font-bold">Kết quả xác minh</h2>
        <p className="break-words whitespace-pre-wrap">{i.publicReason}</p>
        <h3 className="font-semibold">Tóm tắt bằng chứng đã rà soát</h3>
        <p className="text-sm break-words whitespace-pre-wrap">
          {i.publicEvidenceSummary}
        </p>
        {i.status === "RETRACTED" && (
          <p className="rounded-lg bg-muted p-4 text-sm">
            Xác nhận đã được rút lại ngày {incidentDate(i.retractedAt)}. Vụ việc
            được lưu trong lịch sử và không tính vào số vụ việc còn hiệu lực.
          </p>
        )}
      </article>
      {notice && (
        <p role="status" className="rounded-lg bg-muted p-4">
          {notice}
        </p>
      )}
      {canSubmitDispute && (
        <div className="flex flex-wrap gap-3">
          <button
            className={incidentButton}
            aria-expanded={showForm}
            aria-controls="partner-counter-evidence"
            onClick={() => setShowForm((v) => !v)}
          >
            {showForm ? "Đóng biểu mẫu" : "Gửi bằng chứng phản bác"}
          </button>
        </div>
      )}
      {showForm && canSubmitDispute && (
        <section
          id="partner-counter-evidence"
          className="rounded-lg border border-border bg-card p-4"
        >
          <h2 className="mb-4 text-lg font-bold">Bằng chứng phản bác</h2>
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
      <section className="space-y-3">
        <h2 className="text-lg font-bold">Hồ sơ phản bác của bạn</h2>
        {disputes.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            Bạn chưa gửi hồ sơ phản bác cho vụ việc này.
          </p>
        ) : (
          <ul className="space-y-3">
            {disputes.map((d) => (
              <PartnerDisputeCard key={d.id} dispute={d} />
            ))}
          </ul>
        )}
        {data.disputes.totalPages > 1 && (
          <nav className="flex gap-2" aria-label="Phân trang hồ sơ phản bác">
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
          </nav>
        )}
      </section>
    </section>
  )
}
