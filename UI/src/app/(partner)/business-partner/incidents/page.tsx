import { Suspense } from "react"
import { PartnerIncidentsView } from "@/components/features/partner/partner-incidents-view"
import { IncidentLoading } from "@/components/features/partner/incident-ui"
export default function Page() {
  return (
    <Suspense fallback={<IncidentLoading />}>
      <PartnerIncidentsView />
    </Suspense>
  )
}
