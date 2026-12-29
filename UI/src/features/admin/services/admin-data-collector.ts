import axios from "axios"
import { authorizeApi } from "@/lib/api/instance"

export interface CollectedIndicatorPreview {
  signalId?: number | null
  indicatorType: string
  normalizedValue: string
  displayValue: string
  primaryCategory: string
  primaryCategoryName?: string
  verdict: string
  freshness?: string
  ageDays?: number | null
  crawlStatus?: string
  reportedAt: string | null
  riskScore: number
  sources: string[]
  extractedFrom?: string[]
  sourceUrls: string[]
  evidenceSummary: string
  blacklistStatus?: string
  ragSyncStatus?: string
  ragSyncedAt?: string | null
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
  ragSyncedCount?: number
  totalSignalsCount?: number
  recentItems: CollectedIndicatorPreview[]
}

export interface CommunitySignalActionItemResult {
  signalId: number
  normalizedValue: string | null
  status: string
  reportId: number | null
  ragSyncStatus: string | null
  message: string
}

export interface CommunitySignalActionResponse {
  totalRequested: number
  succeeded: number
  skipped: number
  failed: number
  items: CommunitySignalActionItemResult[]
}

export interface DataCollectorRunPayload {
  runCrawler: boolean
  site: string
  maxPages: number
  onlyNew: boolean
}

export type CommunityImportMode = "STAGING_QUEUE" | "DIRECT_CONFIRM"

export type CommunityImportOutcome =
  | "QUEUED_PENDING"
  | "CONFIRMED_ACTIVE"
  | "SKIPPED_WHITELISTED"
  | "SKIPPED_ALREADY_CONFIRMED"
  | "SKIPPED_DUPLICATE_PENDING"
  | "SKIPPED_INVALID_OR_REJECTED_ROLE"

export interface CommunityImportRecordPayload {
  indicatorType?: string
  normalizedPhone: string
  displayPhone?: string
  carrier?: string
  isHotline?: boolean
  phoneRole?: string
  requiresManualReview?: boolean
  primaryCategory?: string
  riskScore?: number
  verdict?: string
  totalReports?: number
  sources?: string[]
  extractedFrom?: string[]
  sourceUrls?: string[]
  labels?: string[]
  evidenceSummary?: string
}

export interface CommunityImportRequestPayload {
  mode: CommunityImportMode
  importReason?: string
  records: CommunityImportRecordPayload[]
}

export interface CommunityImportItemResult {
  indicatorType: string
  normalizedValue: string
  outcome: CommunityImportOutcome
  indicatorId: number | null
  reportId: number | null
  confirmedIndicatorId: number | null
  message: string
}

export interface CommunityImportResponse {
  mode: CommunityImportMode
  totalReceived: number
  queuedForReview: number
  confirmedDirectly: number
  skippedWhitelisted: number
  skippedAlreadyConfirmed: number
  skippedDuplicatePending: number
  skippedInvalidOrRejectedRole: number
  items: CommunityImportItemResult[]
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
        payload,
        { timeout: 210_000 }
      )
    )
  },

  async promoteSignals(
    signalIds: number[],
    reason?: string
  ): Promise<CommunitySignalActionResponse> {
    const batchSize = 50
    const summary: CommunitySignalActionResponse = {
      totalRequested: 0,
      succeeded: 0,
      skipped: 0,
      failed: 0,
      items: [],
    }
    for (let i = 0; i < signalIds.length; i += batchSize) {
      const chunk = signalIds.slice(i, i + batchSize)
      const part = await unwrap(
        authorizeApi.post<ApiResponse<CommunitySignalActionResponse>>(
          "/api/admin/data-collector/signals/promote",
          {
            signalIds: chunk,
            ...(reason?.trim() ? { reason: reason.trim() } : {}),
          },
          { timeout: 60_000 }
        )
      )
      summary.totalRequested += part.totalRequested
      summary.succeeded += part.succeeded
      summary.skipped += part.skipped
      summary.failed += part.failed
      summary.items.push(...(part.items ?? []))
    }
    return summary
  },

  async syncSignalsToRag(
    signalIds: number[],
    reason?: string
  ): Promise<CommunitySignalActionResponse> {
    const batchSize = 10
    const summary: CommunitySignalActionResponse = {
      totalRequested: 0,
      succeeded: 0,
      skipped: 0,
      failed: 0,
      items: [],
    }
    for (let i = 0; i < signalIds.length; i += batchSize) {
      const chunk = signalIds.slice(i, i + batchSize)
      const part = await unwrap(
        authorizeApi.post<ApiResponse<CommunitySignalActionResponse>>(
          "/api/admin/data-collector/signals/sync-rag",
          {
            signalIds: chunk,
            ...(reason?.trim() ? { reason: reason.trim() } : {}),
          },
          { timeout: 120_000 }
        )
      )
      summary.totalRequested += part.totalRequested
      summary.succeeded += part.succeeded
      summary.skipped += part.skipped
      summary.failed += part.failed
      summary.items.push(...(part.items ?? []))
    }
    return summary
  },

  async importCommunityJson(
    payload: CommunityImportRequestPayload
  ): Promise<CommunityImportResponse> {
    const batchSize = 200
    const summary: CommunityImportResponse = {
      mode: payload.mode,
      totalReceived: 0,
      queuedForReview: 0,
      confirmedDirectly: 0,
      skippedWhitelisted: 0,
      skippedAlreadyConfirmed: 0,
      skippedDuplicatePending: 0,
      skippedInvalidOrRejectedRole: 0,
      items: [],
    }

    for (let i = 0; i < payload.records.length; i += batchSize) {
      const chunk = payload.records.slice(i, i + batchSize)
      const part = await unwrap(
        authorizeApi.post<ApiResponse<CommunityImportResponse>>(
          "/api/admin/community-imports",
          {
            mode: payload.mode,
            ...(payload.importReason?.trim()
              ? { importReason: payload.importReason.trim() }
              : {}),
            records: chunk,
          }
        )
      )
      summary.totalReceived += part.totalReceived
      summary.queuedForReview += part.queuedForReview
      summary.confirmedDirectly += part.confirmedDirectly
      summary.skippedWhitelisted += part.skippedWhitelisted
      summary.skippedAlreadyConfirmed += part.skippedAlreadyConfirmed
      summary.skippedDuplicatePending += part.skippedDuplicatePending
      summary.skippedInvalidOrRejectedRole += part.skippedInvalidOrRejectedRole
      summary.items.push(...(part.items ?? []))
    }

    return summary
  },
}
