import { AdminEscalationsWorkspace } from "@/components/features/admin/escalations/admin-escalations-workspace"

export default async function AdminEscalationsDetailPage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const { id } = await params
  const numericId = Number.parseInt(id.replace(/\D/g, ""), 10)

  return (
    <AdminEscalationsWorkspace
      initialSelectedId={Number.isFinite(numericId) && numericId > 0 ? numericId : undefined}
    />
  )
}
