export type TargetType = "MESSAGE" | "PHONE" | "URL" | "BANK_ACCOUNT" | string

export type HistoryTargetTypeFilter =
  | "all"
  | "MESSAGE"
  | "PHONE"
  | "URL"
  | "BANK_ACCOUNT"

export type HistoryRiskStatus = "DANGEROUS" | "SAFE" | "UNKNOWN"

export interface HistoryItem {
  id: string
  timestamp: string
  createdAt?: string
  isRetroactive?: boolean
  targetType: TargetType
  targetValue: string
  targetDetail?: string | null
  snippet: string
  category: string
  verdictLabel: string
  verdictStatus: HistoryRiskStatus
  riskScore: number
  decidedByStage?: string | null
}

export interface HistoryFilterState {
  searchQuery: string
  timeRange: string
  targetType: string
  riskStatus: "ALL" | HistoryRiskStatus
}

export interface ScamCheckRiskCounts {
  all: number
  dangerous: number
  suspicious?: number
  safe: number
  unknown: number
}

export interface ScamCheckHistoryParams {
  search?: string
  timeRange?: "7_days" | "30_days" | "90_days" | "all" | string
  targetType?: HistoryTargetTypeFilter | string
  riskStatus?: "ALL" | HistoryRiskStatus | string
  page?: number // 0-based index for backend
  size?: number
}

export interface PaginatedData<T> {
  data: T[]
  currentPage: number
  totalItems: number
  totalPages: number
  pageSize: number
  hasNext: boolean
  hasPrevious: boolean
}

export interface ScamCheckHistoryResponse {
  items: PaginatedData<HistoryItem>
  riskCounts: ScamCheckRiskCounts
  periodLabel: string
}

export interface HistoryApiResponse<T> {
  isSuccess: boolean
  message: string
  data: T
}
