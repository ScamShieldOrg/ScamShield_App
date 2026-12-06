import { authorizeApi } from "@/lib/api/instance"
import type { UserScamCheckQuota } from "./user-quota.service"

export interface RankBenefit {
  id: number
  name: string
  minPoints: number
  maxPoints: number | null
  dailyCheckLimit: number
}

export interface UserReputation {
  reputationPoints: number
  rankId: number | null
  nextRank: RankBenefit | null
  ranks: RankBenefit[]
  quota: UserScamCheckQuota
}

export async function getUserReputation(): Promise<UserReputation> {
  const { data } = await authorizeApi.get<{
    isSuccess: boolean
    message: string
    data: UserReputation
  }>("/users/me/reputation")
  if (!data.isSuccess || !data.data) {
    throw new Error(data.message || "Chưa tải được hạng uy tín.")
  }
  return data.data
}
