export interface PartnerIncident {
  id: number
  indicatorId: number
  indicatorType: "PHONE" | "URL" | "BANK_ACCOUNT"
  indicatorValue: string
  category: string | null
  status: "ACTIVE" | "RETRACTED"
  confirmedAt: string
  publicReason: string | null
  publicEvidenceSummary: string | null
  retractedAt: string | null
  partnerId: number | null
  partnerName: string | null
  partnerReviewedAt: string | null
  version: number
}
export interface IncidentPage<T> {
  data: T[]
  currentPage: number
  totalItems: number
  totalPages: number
  hasNext: boolean
  hasPrevious: boolean
}
export interface PartnerIncidentSummary {
  active: number
  retracted: number
  total: number
}
export interface IncidentPublication {
  impersonatedPartnerId?: number
  publicReason: string
  publicEvidenceSummary: string
}
export type PartnerSuggestionContext =
  | { reportId: number }
  | { partnerSubmissionId: number }
  | { confirmedIndicatorId: number }
  | { disputeId: number }
export interface PartnerSuggestion {
  id: number
  name: string
  reasons: string[]
  matchSources?: {
    sourceType: string
    evidenceId: number | null
    sourceLabel: string
    sourceText: string | null
    reasons: string[]
  }[]
}
