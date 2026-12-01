import Link from "next/link"
import { Eye } from "@phosphor-icons/react"
import type { PartnerIncident } from "@/features/partner/types/partner-incident.types"
import { IncidentStatus, incidentDate } from "./incident-ui"
function IncidentViewLink({ incident }: { incident: PartnerIncident }) {
  return (
    <Link
      href={`/business-partner/incidents/${incident.id}`}
      aria-label={`Xem chi tiết vụ việc ${incident.indicatorValue}`}
      title="Xem chi tiết"
      className="inline-flex size-11 shrink-0 items-center justify-center rounded-lg text-primary transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
    >
      <Eye size={20} aria-hidden="true" />
    </Link>
  )
}

export function PartnerIncidentResults({
  incidents,
}: {
  incidents: PartnerIncident[]
}) {
  return (
    <>
      <div className="hidden overflow-x-auto rounded-lg border border-border bg-card md:block">
        <table className="w-full text-left text-sm">
          <caption className="sr-only">Các vụ việc đã xác nhận</caption>
          <thead className="bg-muted text-muted-foreground">
            <tr>
              {["Chỉ báo", "Loại lừa đảo", "Ngày xác nhận", "Trạng thái"].map(
                (h) => (
                  <th className="p-4" scope="col" key={h}>
                    {h}
                  </th>
                )
              )}
              <th className="w-16 p-4" scope="col">
                <span className="sr-only">Xem chi tiết</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {incidents.map((i) => (
              <tr key={i.id} className="border-t border-border">
                <td className="max-w-sm p-4 break-all">
                  <span className="font-semibold">{i.indicatorValue}</span>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {i.indicatorType}
                  </p>
                </td>
                <td className="p-4">{i.category || "Chưa phân loại"}</td>
                <td className="p-4">{incidentDate(i.confirmedAt)}</td>
                <td className="p-4">
                  <IncidentStatus status={i.status} />
                </td>
                <td className="p-2 text-right">
                  <IncidentViewLink incident={i} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <ul className="space-y-3 md:hidden">
        {incidents.map((i) => (
          <li
            className="space-y-2 rounded-lg border border-border bg-card p-4"
            key={i.id}
          >
            <p className="font-bold break-all">{i.indicatorValue}</p>
            <p className="text-sm">{i.category || i.indicatorType}</p>
            <p className="text-xs text-muted-foreground">
              {incidentDate(i.confirmedAt)}
            </p>
            <div className="flex items-center justify-between gap-3">
              <IncidentStatus status={i.status} />
              <IncidentViewLink incident={i} />
            </div>
          </li>
        ))}
      </ul>
    </>
  )
}
