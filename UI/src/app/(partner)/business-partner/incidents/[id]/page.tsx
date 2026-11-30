import { PartnerIncidentDetail } from "@/components/features/partner/partner-incident-detail"
export default async function Page({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const { id } = await params
  return <PartnerIncidentDetail key={id} id={Number(id)} />
}
