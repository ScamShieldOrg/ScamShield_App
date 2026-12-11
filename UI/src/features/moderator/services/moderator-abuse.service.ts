import { authorizeApi } from "@/lib/api/instance"
import axios from "axios"

export type AbuseFlagType = "BULK_REPORTING" | "REPEATED_UNFOUNDED_REPORTING" | "OTHER"

export interface CreateAbuseEscalationPayload {
  flagType: AbuseFlagType
  reason: string
  evidence?: string
  reportIds: number[]
}

export interface SuspectReportItem {
  id: number
  reportCode: string
  targetValue: string
  status: string
  moderationReason: string | null
  whitelisted: boolean
  createdAt: string
}

export interface SuspectPreviousEscalationItem {
  id: number
  escalationCode: string
  status: string
  flagType: string
  reason: string | null
  createdAt: string
}

export interface ModeratorAbuseSuspectItem {
  userId: number
  userCode: string
  fullName: string
  email: string
  userStatus: string
  reputationPoints: number | null
  joinedAt: string | null
  reports24h: number
  reports7d?: number
  totalReports: number
  reviewedReports: number
  rejectedReports: number
  rejectedRate: number
  maliciousRejectsCount?: number
  accidentalRejectsCount?: number
  distinctTargetsCount: number
  verifiedTargetsCount: number
  suggestedFlagType: AbuseFlagType
  detectionReason: string
  escalated: boolean
  latestEscalationCode: string | null
  latestEscalationStatus: string | null
  latestReportAt: string | null
  relatedReports: SuspectReportItem[]
  previousEscalations?: SuspectPreviousEscalationItem[]
}

export interface ModeratorAbuseEscalationItem {
  id: number
  escalationCode: string
  userId: number
  reportId: number | null
  reportIds: number[]
  createdByUserId: number | null
  createdByName: string | null
  flagType: string
  severity: string
  reason: string
  evidence: string | null
  status: "PENDING" | "DISMISSED" | "OPEN"
  createdAt: string
}

export interface PaginatedResult<T> {
  data: T[]
  totalItems: number
  totalPages: number
  pageSize: number
  currentPage: number
  hasNext: boolean
  hasPrevious: boolean
}

interface ApiResponse<T> {
  isSuccess: boolean
  message: string
  data: T | null
}

export const moderatorAbuseService = {
  async createEscalation(
    userId: number,
    payload: CreateAbuseEscalationPayload
  ): Promise<ModeratorAbuseEscalationItem> {
    try {
      const response = await authorizeApi.post<ApiResponse<ModeratorAbuseEscalationItem>>(
        `/moderator/users/${userId}/abuse-escalations`,
        payload
      )
      if (!response.data.isSuccess || !response.data.data) {
        throw new Error(response.data.message || "Không thể chuyển hồ sơ lạm dụng cho Quản trị viên.")
      }
      return response.data.data
    } catch (error) {
      if (axios.isAxiosError<ApiResponse<unknown>>(error)) {
        throw new Error(error.response?.data?.message || "Không thể kết nối máy chủ.")
      }
      throw error
    }
  },

  async getEscalations(
    userId: number,
    params?: { status?: string; page?: number; size?: number }
  ): Promise<PaginatedResult<ModeratorAbuseEscalationItem>> {
    try {
      const response = await authorizeApi.get<ApiResponse<PaginatedResult<ModeratorAbuseEscalationItem>>>(
        `/moderator/users/${userId}/abuse-escalations`,
        {
          params: {
            status: params?.status,
            page: params?.page ?? 0,
            size: params?.size ?? 20,
          },
        }
      )
      if (!response.data.isSuccess || !response.data.data) {
        throw new Error(response.data.message || "Không thể tải lịch sử hồ sơ lạm dụng.")
      }
      return response.data.data
    } catch (error) {
      if (axios.isAxiosError<ApiResponse<unknown>>(error)) {
        throw new Error(error.response?.data?.message || "Không thể kết nối máy chủ.")
      }
      throw error
    }
  },

  async getSuspects(params?: {
    tab?: "ALL" | "PENDING" | "ESCALATED"
    search?: string
  }): Promise<ModeratorAbuseSuspectItem[]> {
    try {
      const response = await authorizeApi.get<ApiResponse<ModeratorAbuseSuspectItem[]>>(
        "/moderator/abuse-suspects",
        {
          params: {
            tab: params?.tab ?? "PENDING",
            search: params?.search?.trim() || undefined,
          },
        }
      )
      if (!response.data.isSuccess || !response.data.data) {
        throw new Error(response.data.message || "Không thể tải danh sách tài khoản nghi ngờ.")
      }
      return response.data.data
    } catch (error) {
      if (axios.isAxiosError<ApiResponse<unknown>>(error)) {
        throw new Error(error.response?.data?.message || "Không thể kết nối máy chủ.")
      }
      throw error
    }
  },

  async dismissSuspect(
    userId: number,
    reason?: string
  ): Promise<ModeratorAbuseEscalationItem> {
    try {
      const response = await authorizeApi.post<ApiResponse<ModeratorAbuseEscalationItem>>(
        `/moderator/users/${userId}/abuse-escalations/dismiss`,
        reason ? { reason } : {}
      )
      if (!response.data.isSuccess || !response.data.data) {
        throw new Error(response.data.message || "Không thể bỏ qua nghi vấn lạm dụng.")
      }
      return response.data.data
    } catch (error) {
      if (axios.isAxiosError<ApiResponse<unknown>>(error)) {
        throw new Error(error.response?.data?.message || "Không thể kết nối máy chủ.")
      }
      throw error
    }
  },
}
