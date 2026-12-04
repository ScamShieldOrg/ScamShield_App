import axios from "axios"
import { authorizeApi } from "@/lib/api/instance"

export interface AuditLogEntry {
  id: number
  actorUserId: number | null
  actorName: string | null
  action: string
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
  entityId: string
  action: string
  reasonCode: string
  startDate: string
  endDate: string
}

export async function getAdminAuditLogs(
  filters: AuditLogFilters,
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
