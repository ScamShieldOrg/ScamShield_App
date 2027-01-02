import axios from "axios"
import { authorizeApi } from "@/lib/api/instance"

export interface AiThresholdValues {
  tier1TauLow: number
  tier1TauHigh: number
  tier2LowRiskThreshold: number
  tier2ScamRiskThreshold: number
}

export interface AiThresholdBounds {
  tier1TauLowMin: number
  tier1TauLowMax: number
  tier1TauHighMin: number
  tier1TauHighMax: number
  tier1MinGap: number
  tier2LowRiskMin: number
  tier2LowRiskMax: number
  tier2ScamRiskMin: number
  tier2ScamRiskMax: number
  tier2MinGap: number
}

export interface AiLockedCalibration {
  tier1ModelVersion: string
  tier1Temperature: number
  tier2UnanimousScamThreshold: number
  tier2DefenderMaxVeto: number
  tier2DefenderMinConfidence: number
  guardrailsLocked: boolean
}

export type AiThresholdActionType =
  | "DEFAULT_SEED"
  | "UPDATE"
  | "RESET_DEFAULT"
  | "ROLLBACK"

export interface AiThresholdVersionItem extends AiThresholdValues {
  version: number
  reason: string
  actionType: AiThresholdActionType
  sourceVersion: number | null
  changedByUserId: number | null
  changedByName: string | null
  isActive: boolean
  createdAt: string
}

export interface AdminAiThresholdState {
  active: AiThresholdVersionItem
  defaults: AiThresholdValues
  bounds: AiThresholdBounds
  lockedCalibration: AiLockedCalibration
  policyVersion: string
  isDefault: boolean
  versions: AiThresholdVersionItem[]
}

export type AiTier1Routing =
  | "TIER1_LOW_RISK"
  | "ESCALATE_TIER2"
  | "TIER1_SCAM_RISK"

export type AiFastpathVerdict = "LOW_RISK" | "SCAM_RISK" | null

export interface AiTier1PreviewDecision {
  routing: AiTier1Routing
  fastpathVerdict: AiFastpathVerdict
  guardrailTriggered: boolean
  guardrailReason: string | null
  tauLow: number
  tauHigh: number
}

export interface AdminAiThresholdPreview {
  scamProbability: number
  latencyMs: number
  matchedCues: string[]
  urlThreatMatch: boolean
  currentDecision: AiTier1PreviewDecision
  candidateDecision: AiTier1PreviewDecision
  routingChanged: boolean
}

interface ApiResponse<T> {
  isSuccess: boolean
  message: string
  data: T
}

export function extractApiError(
  error: unknown,
  fallbackMessage: string,
  signal?: AbortSignal
): Error {
  if (signal?.aborted || axios.isCancel(error)) {
    return error instanceof Error ? error : new Error("Đã hủy yêu cầu")
  }
  if (axios.isAxiosError(error)) {
    const responseData = error.response?.data as
      | { message?: unknown; data?: unknown }
      | undefined
    const serverMessage =
      typeof responseData?.message === "string"
        ? responseData.message.trim()
        : ""
    if (
      serverMessage === "Validation Error" &&
      responseData?.data &&
      typeof responseData.data === "object" &&
      !Array.isArray(responseData.data)
    ) {
      const fieldMessages = Object.values(
        responseData.data as Record<string, unknown>
      )
        .filter((item): item is string => typeof item === "string")
        .map((item) => item.trim())
        .filter(Boolean)
      if (fieldMessages.length > 0) {
        return new Error(fieldMessages.join(" · "))
      }
    }
    return new Error(serverMessage || fallbackMessage)
  }
  if (error instanceof Error && error.message.trim()) {
    return error
  }
  return new Error(fallbackMessage)
}

async function unwrapResponse<T>(
  request: Promise<{ data: ApiResponse<T> }>,
  fallbackMessage: string,
  signal?: AbortSignal
): Promise<T> {
  try {
    const { data } = await request
    if (data.isSuccess && data.data != null) {
      return data.data
    }
    throw new Error(data.message || fallbackMessage)
  } catch (error) {
    throw extractApiError(error, fallbackMessage, signal)
  }
}

export function getAdminAiThresholds(
  signal?: AbortSignal
): Promise<AdminAiThresholdState> {
  return unwrapResponse(
    authorizeApi.get<ApiResponse<AdminAiThresholdState>>(
      "/admin/ai-thresholds",
      { signal }
    ),
    "Không thể tải cấu hình ngưỡng AI Pipeline.",
    signal
  )
}

// Covers backend pre-fetch + remote mutation + reconciliation budget.
const MUTATION_TIMEOUT_MS = 125_000

export function updateAdminAiThresholds(
  payload: AiThresholdValues & { reason: string }
): Promise<AdminAiThresholdState> {
  return unwrapResponse(
    authorizeApi.put<ApiResponse<AdminAiThresholdState>>(
      "/admin/ai-thresholds",
      payload,
      { timeout: MUTATION_TIMEOUT_MS }
    ),
    "Không thể cập nhật cấu hình ngưỡng AI Pipeline."
  )
}

export function resetAdminAiThresholds(
  reason: string
): Promise<AdminAiThresholdState> {
  return unwrapResponse(
    authorizeApi.post<ApiResponse<AdminAiThresholdState>>(
      "/admin/ai-thresholds/reset",
      { reason },
      { timeout: MUTATION_TIMEOUT_MS }
    ),
    "Không thể khôi phục ngưỡng AI Pipeline mặc định."
  )
}

export function rollbackAdminAiThresholds(
  version: number,
  reason: string
): Promise<AdminAiThresholdState> {
  return unwrapResponse(
    authorizeApi.post<ApiResponse<AdminAiThresholdState>>(
      `/admin/ai-thresholds/${version}/rollback`,
      { reason },
      { timeout: MUTATION_TIMEOUT_MS }
    ),
    `Không thể hoàn tác về phiên bản v${version}.`
  )
}

export function previewAdminAiThresholds(payload: {
  message: string
  tier1TauLow: number
  tier1TauHigh: number
}): Promise<AdminAiThresholdPreview> {
  return unwrapResponse(
    authorizeApi.post<ApiResponse<AdminAiThresholdPreview>>(
      "/admin/ai-thresholds/preview",
      payload
    ),
    "Không thể chạy thử nghiệm phân loại Tier-1."
  )
}
