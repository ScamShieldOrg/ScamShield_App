import axios from "axios"
import { authorizeApi } from "@/lib/api/instance"

export type AuditLogActionGroup = "APPROVED" | "REJECTED" | "OTHER"

export interface AuditLogEntry {
  id: number
  actorUserId: number | null
  actorName: string | null
  action: string
  actionGroup: AuditLogActionGroup
  entityType: string
  entityId: number | null
  previousValue: string | null
  newValue: string | null
  reasonCode: string | null
  reason: string
  createdAt: string
}

export interface AuditLogPage {
  data: AuditLogEntry[]
  currentPage: number
  totalItems: number
  totalPages: number
  pageSize: number
  hasNext: boolean
  hasPrevious: boolean
}

export interface AuditLogFilters {
  keyword: string
  entityType: string
  period: "all" | "3" | "7" | "30" | "90"
  actionGroup: AuditLogActionGroup | ""
}

type AuditLogQueryParams = Partial<
  Record<
    | "keyword"
    | "entityType"
    | "entityId"
    | "actionGroup"
    | "startDate"
    | "endDate",
    string
  >
>

const vietnamDate = new Intl.DateTimeFormat("sv-SE", {
  timeZone: "Asia/Ho_Chi_Minh",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
})

export function buildAuditLogQuery(
  filters: AuditLogFilters
): AuditLogQueryParams {
  const query: AuditLogQueryParams = {}
  const keyword = filters.keyword.trim()
  const entityId = /^#?([1-9]\d{0,18})$/.exec(keyword)?.[1]

  if (entityId && BigInt(entityId) <= BigInt("9223372036854775807")) {
    query.entityId = entityId
  } else if (keyword) {
    query.keyword = keyword
  }
  if (filters.entityType) query.entityType = filters.entityType
  if (filters.actionGroup) query.actionGroup = filters.actionGroup

  if (filters.period !== "all") {
    const endDate = vietnamDate.format(new Date())
    const start = new Date(`${endDate}T00:00:00Z`)
    start.setUTCDate(start.getUTCDate() - (Number(filters.period) - 1))
    query.startDate = start.toISOString().slice(0, 10)
    query.endDate = endDate
  }

  return query
}

export async function getAdminAuditLogs(
  filters: AuditLogQueryParams,
  page: number,
  size: number,
  signal: AbortSignal
): Promise<AuditLogPage> {
  const params = new URLSearchParams({ page: String(page), size: String(size) })
  for (const [key, value] of Object.entries(filters)) {
    if (value.trim()) params.set(key, value.trim())
  }

  try {
    const { data } = await authorizeApi.get<{
      isSuccess: boolean
      message: string
      data: AuditLogPage
    }>("/admin/audit-logs", { params, signal })
    if (data.isSuccess && data.data) return data.data
    throw new Error(data.message || "Không thể tải nhật ký hoạt động")
  } catch (error) {
    if (axios.isAxiosError(error) && !signal.aborted) {
      throw new Error(
        error.response?.data?.message || "Không thể tải nhật ký hoạt động"
      )
    }
    throw error
  }
}
