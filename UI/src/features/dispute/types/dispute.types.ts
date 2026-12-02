export type DisputeIndicatorType =
  "PHONE" | "BANK_ACCOUNT" | "URL" | "BRANDNAME"

export type DisputeLegalRelationship =
  "OWNER" | "LEGAL_REPRESENTATIVE" | "AUTHORIZED_REPRESENTATIVE"

export type DisputeStatus =
  | "DRAFT"
  | "PENDING"
  | "IN_REVIEW"
  | "NEEDS_MORE_INFO"
  | "APPROVED"
  | "REJECTED"

export type DisputePriority = "NORMAL" | "HIGH"

export interface DisputeAttachment {
  id: number
  evidenceType: string
  fileName: string | null
  fileUrl: string | null
  fileSize: number | null
  contentType: string | null
  description?: string | null
  verificationStatus: string
  createdAt: string
}

export interface DisputeIndicatorSummary {
  id: number
  type: string
  displayValue: string
  blacklistStatus: string
  retractedAt: string | null
}

export interface DisputeListItem {
  resolutionAction?: "RETRACT" | "UPHOLD" | "CORRECT_PARTNER" | null
  id: number
  disputeCode: string
  status: DisputeStatus
  priority: DisputePriority
  reason: string
  legalRelationship: DisputeLegalRelationship
  declarationAcceptedAt: string | null
  progressMessage: string | null
  estimatedResolutionAt: string | null
  supplementReason: string | null
  supplementDeadline: string | null
  resolutionReason: string | null
  resolutionDocumentUrl: string | null
  createdAt: string
  updatedAt: string | null
  resolvedAt: string | null
  indicator: DisputeIndicatorSummary
  evidenceCount: number
  attachments: DisputeAttachment[]
}

export interface DisputeSummary {
  timezone: string
  generatedAt: string
  totalSubmitted: number
  pending: number
  inReview: number
  needsMoreInfo: number
  approved: number
  rejected: number
  averageResolutionHours: number | null
  restorationRate: number | null
}

export interface DisputeFormResponse {
  id: number
  disputeCode: string
  status: DisputeStatus
  indicatorType: DisputeIndicatorType | null
  indicatorValue: string | null
  legalRelationship: DisputeLegalRelationship | null
  reason: string | null
  declarationAcceptedAt: string | null
  createdAt: string
  updatedAt: string | null
  attachments: DisputeAttachment[]
}

export interface SubmitDisputePayload {
  confirmedIndicatorId?: number
  indicatorType: DisputeIndicatorType
  indicatorValue: string
  legalRelationship: DisputeLegalRelationship
  reason: string
  agreeTerms: boolean
  removedEvidenceIds?: number[]
}

export interface SaveDisputeDraftPayload {
  indicatorType?: DisputeIndicatorType
  indicatorValue?: string
  legalRelationship?: DisputeLegalRelationship
  reason?: string
  removedEvidenceIds?: number[]
}

export interface DisputeListParams {
  confirmedIndicatorId?: number
  status?: DisputeStatus[]
  page?: number
  size?: number
}

export interface SubmitPublicDisputePayload {
  submitterName: string
  submitterContact: string
  indicatorType: Exclude<DisputeIndicatorType, "BRANDNAME">
  indicatorValue: string
  legalRelationship: DisputeLegalRelationship
  reason: string
  agreeTerms: boolean
  evidenceDescriptions?: string[]
}

export interface PublicDisputeSubmissionResponse {
  id: number
  disputeCode: string
  trackingToken: string
  status: DisputeStatus
  indicatorType: DisputeIndicatorType | null
  indicatorValue: string | null
  submitterName: string
  submitterContactMasked: string
  legalRelationship: DisputeLegalRelationship | null
  reason: string
  declarationAcceptedAt: string | null
  createdAt: string
  evidenceCount: number
  attachments: DisputeAttachment[]
}

export interface PublicDisputeTrackingResponse {
  id: number
  disputeCode: string
  status: DisputeStatus
  indicatorType: DisputeIndicatorType | null
  indicatorValue: string | null
  blacklistStatus: "ACTIVE" | "RETRACTED" | null
  retractedAt: string | null
  progressMessage: string | null
  resolutionAction: "RETRACT" | "UPHOLD" | "CORRECT_PARTNER" | null
  resolutionReason: string | null
  createdAt: string
  updatedAt: string | null
  resolvedAt: string | null
  evidenceCount: number
}
