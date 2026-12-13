import axios from "axios"
import { authorizeApi } from "@/lib/api/instance"

export interface CollectedIndicatorPreview {
  indicatorType: string
  normalizedValue: string
  displayValue: string
  primaryCategory: string
  verdict: string
  freshness: string
  ageDays: number | null
  crawlStatus: string
  reportedAt: string | null
  riskScore: number
  sources: string[]
  sourceUrls: string[]
  evidenceSummary: string
}

export interface DataCollectorStatus {
  cronEnabled: boolean
  cronExpression: string
  running: boolean
  lastRunAt: string | null
  lastTriggerType: string
  lastRunStatus: string
  lastMessage: string
  lastInsertedCount: number
  lastSkippedExistingCount: number
  totalCleanedFileRecords: number
  recentItems: CollectedIndicatorPreview[]
}

export interface DataCollectorRunPayload {
  runCrawler: boolean
  site: string
  maxPages: number
  onlyNew: boolean
}

interface ApiResponse<T> {
  isSuccess: boolean
  message: string
  data: T
}

export class DataCollectorApiError extends Error {
  constructor(
    message: string,
    public readonly status?: number
  ) {
    super(message)
  }
}

async function unwrap<T>(
  promise: Promise<{ data: ApiResponse<T> }>
): Promise<T> {
  try {
    const response = (await promise).data
    if (!response.isSuccess || response.data == null) {
      throw new DataCollectorApiError(
        response.message || "Không thể tải dữ liệu DataCollector."
      )
    }
    return response.data
  } catch (error) {
    if (error instanceof DataCollectorApiError) throw error
    if (axios.isAxiosError(error)) {
      throw new DataCollectorApiError(
        error.response?.data?.message || "Không thể kết nối máy chủ.",
        error.response?.status
      )
    }
    throw error
  }
}

export const adminDataCollector = {
  getStatus(): Promise<DataCollectorStatus> {
    return unwrap(
      authorizeApi.get<ApiResponse<DataCollectorStatus>>(
        "/api/admin/data-collector/status"
      )
    )
  },

  runManual(payload: DataCollectorRunPayload): Promise<DataCollectorStatus> {
    return unwrap(
      authorizeApi.post<ApiResponse<DataCollectorStatus>>(
        "/api/admin/data-collector/run",
        payload
      )
    )
  },
}
