export interface BlackItem {
  id: number
  indicatorId: number
  resourceType: string
  title: string
  severity: string
  severityLabel: string
  description: string
  warningCount: number
  categoryName?: string | null
  categoryDescription?: string | null
  sourceReport?: {
    description?: string | null
    categoryName?: string | null
  } | null
  hasPublicImage?: boolean
  confirmedAt: string
  updatedAt: string
}

export type BlackListItem = BlackItem

export interface BlacklistResourceFilterRequest {
  page?: number
  size?: number
  keyword?: string
  resourceType?: string
}

export interface PaginatedBlacklistResponse {
  data: BlackItem[]
  currentPage: number
  totalItems: number
  totalPages: number
  pageSize: number
  hasNext: boolean
  hasPrevious: boolean
}

export interface VerifiedWhitelistIndicator {
  id: number
  resourceType: string
  value: string
  verifiedAt: string | null
}

export interface WhitelistResource {
  id: number
  name: string
  brandName: string
  partnerType: string
  taxId: string | null
  verificationReason: string | null
  legalRepresentative: string | null
  officialHotlines: string[]
  officialDomains: string[]
  smsBrandNames: string[]
  verifiedIndicators: VerifiedWhitelistIndicator[]
  verifiedAt: string | null
}

export interface WhitelistResourceFilterRequest {
  page?: number
  size?: number
  keyword?: string
  sortBy?: "newest" | "name"
}

export interface PaginatedWhitelistResponse {
  data: WhitelistResource[]
  currentPage: number
  totalItems: number
  totalPages: number
  pageSize: number
  hasNext: boolean
  hasPrevious: boolean
}

export interface WhitelistApiResponse {
  isSuccess: boolean
  message: string
  data: PaginatedWhitelistResponse
}

export interface BlacklistApiResponse {
  isSuccess: boolean
  message: string
  data: PaginatedBlacklistResponse
}

export interface CommunityFeedItem {
  id: number
  indicatorType: string
  normalizedValue: string
  displayValue: string
  categoryCode: string | null
  categoryName: string | null
  sourceName: string
  sourceUrl: string | null
  reportedAt: string | null
  evidenceSummary: string | null
  extractedFrom: string[]
  verdict: string | null
  riskScore: number
  blacklistStatus: string
  updatedAt: string | null
}

export interface CommunityFeedFilterRequest {
  page?: number
  size?: number
  keyword?: string
  source?: string
  indicatorType?: string
  categoryCode?: string
}

export interface PaginatedCommunityFeedResponse {
  data: CommunityFeedItem[]
  currentPage: number
  totalItems: number
  totalPages: number
  pageSize: number
  hasNext: boolean
  hasPrevious: boolean
}

export interface CommunityFeedApiResponse {
  isSuccess: boolean
  message: string
  data: PaginatedCommunityFeedResponse
}
