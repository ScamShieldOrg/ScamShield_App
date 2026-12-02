import type { ModerationReasonCode } from "../constants/moderation-reason-codes"

export type DisputeStatus =
  | "Đang xét"
  | "Chấp nhận"
  | "Từ chối"
  | "PENDING"
  | "IN_REVIEW"
  | "APPROVED"
  | "REJECTED"
  | string

export type OriginalDecision = "Approved" | "Rejected" | string

export interface DisputeEvidence {
  id: string
  rawId?: number
  name: string
  type: "pdf" | "image" | "video" | string
  url?: string
  downloadUrl?: string
  description?: string | null
}

export interface ModeratorDisputeItem {
  confirmedIndicatorId?: number
  publicDispute?: boolean
  partnerDispute?: boolean
  partnerName?: string | null
  resolutionAction?: "RETRACT" | "UPHOLD" | "CORRECT_PARTNER" | null
  resolutionReasonCode?: string | null
  id: string
  rawId?: number
  originalReportId: string | null
  targetIdentifier: string
  targetType?: string
  category: string
  disputedBy: string
  disputedAt: string
  legalRelationship?: string | null
  submitterContact?: string | null
  status: DisputeStatus
  statusCode?: string
  originalDecision: OriginalDecision
  disputeReason: string
  evidences: DisputeEvidence[]
  evidenceCount?: number
  assignedTo?: string
  resolvedBy?: string
  resolvedAt?: string
  resolutionReason?: string
}

export interface ModeratorDisputeFilterParams {
  page?: number
  size?: number
  status?: string
  search?: string
  sort?: string
}

export interface DisputeQueueResponseData {
  items: ModeratorDisputeItem[]
  pendingCount: number
  totalItems: number
  currentPage: number
  pageSize: number
  totalPages: number
  hasNext: boolean
  hasPrevious: boolean
}

export interface DisputeVerdictPayload {
  disputeId: string | number
  verdict: "RETRACT" | "UPHOLD"
  reasonCode: ModerationReasonCode
  reason: string
}
