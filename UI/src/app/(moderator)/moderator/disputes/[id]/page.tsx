import { redirect } from "next/navigation"

export default async function ModeratorDisputesDetailPage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const { id } = await params
  const trimmed = id?.trim()
  redirect(
    trimmed
      ? `/moderator/disputes?id=${encodeURIComponent(trimmed)}`
      : "/moderator/disputes"
  )
}
