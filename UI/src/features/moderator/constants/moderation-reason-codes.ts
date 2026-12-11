export type ReportDecisionAction = "APPROVE" | "REJECT"
export type DisputeVerdictAction = "RETRACT" | "UPHOLD"
export type ModerationActionGroup = ReportDecisionAction | DisputeVerdictAction

export interface ModerationReasonCodeOption {
  code: ModerationReasonCode
  group: ModerationActionGroup | "MERGE" // Historical labels only.
  label: string
}

export const MODERATION_REASON_CODE_OPTIONS = [
  // APPROVE
  {
    code: "VERIFIED_SCAM_EVIDENCE",
    group: "APPROVE",
    label: "Bằng chứng lừa đảo đã được xác thực",
  },
  {
    code: "CONFIRMED_IMPERSONATION",
    group: "APPROVE",
    label: "Xác nhận giả mạo tổ chức / thương hiệu",
  },
  {
    code: "MULTIPLE_CORROBORATED_REPORTS",
    group: "APPROVE",
    label: "Nhiều báo cáo độc lập trùng khớp",
  },
  {
    code: "OFFICIAL_PARTNER_INTEL",
    group: "APPROVE",
    label: "Nguồn tin xác thực từ đối tác / cơ quan chức năng",
  },
  {
    code: "OTHER_APPROVE",
    group: "APPROVE",
    label: "Căn cứ chấp thuận khác",
  },
  // REJECT
  {
    code: "INSUFFICIENT_EVIDENCE",
    group: "REJECT",
    label: "Bằng chứng không đủ căn cứ xác minh",
  },
  {
    code: "UNVERIFIABLE_INDICATOR",
    group: "REJECT",
    label: "Không thể xác minh chỉ số hoặc dữ liệu mờ nhạt",
  },
  {
    code: "FALSE_OR_MALICIOUS_REPORT",
    group: "REJECT",
    label: "Báo cáo sai sự thật hoặc có dấu hiệu vu khống",
  },
  {
    code: "WHITELISTED_LEGITIMATE_ENTITY",
    group: "REJECT",
    label: "Đối tượng thuộc danh sách tin cậy hợp pháp",
  },
  {
    code: "OUT_OF_SCOPE",
    group: "REJECT",
    label: "Nội dung ngoài phạm vi xử lý của hệ thống",
  },
  {
    code: "OTHER_REJECT",
    group: "REJECT",
    label: "Lý do từ chối khác",
  },
  // Legacy merge reasons retained only for displaying historical audit records.
  {
    code: "DUPLICATE_ACTIVE_INDICATOR",
    group: "MERGE",
    label: "Trùng chỉ số đã được xác nhận trong danh sách cảnh báo",
  },
  {
    code: "DUPLICATE_PENDING_REPORT",
    group: "MERGE",
    label: "Trùng báo cáo đang chờ hoặc đang được kiểm duyệt",
  },
  {
    code: "SAME_INCIDENT_CONSOLIDATION",
    group: "MERGE",
    label: "Gộp cùng vụ việc / bằng chứng trùng lặp",
  },
  // RETRACT
  {
    code: "OWNERSHIP_VERIFIED_FALSE_POSITIVE",
    group: "RETRACT",
    label: "Xác minh chính chủ hợp pháp — gắn nhãn nhầm",
  },
  {
    code: "EVIDENCE_NO_LONGER_VALID",
    group: "RETRACT",
    label: "Bằng chứng gốc không còn đủ vững",
  },
  {
    code: "REMEDIATED_COMPROMISED_ASSET",
    group: "RETRACT",
    label: "Tài sản từng bị chiếm quyền đã được khắc phục",
  },
  {
    code: "LEGAL_OR_PARTNER_CONFIRMATION",
    group: "RETRACT",
    label: "Xác nhận pháp lý hoặc đối tác chính thức",
  },
  // UPHOLD
  {
    code: "COUNTER_EVIDENCE_INSUFFICIENT",
    group: "UPHOLD",
    label: "Bằng chứng phản bác chưa đủ thuyết phục",
  },
  {
    code: "ORIGINAL_EVIDENCE_CONFIRMED",
    group: "UPHOLD",
    label: "Bằng chứng vi phạm gốc vẫn còn giá trị",
  },
  {
    code: "OWNERSHIP_NOT_PROVEN",
    group: "UPHOLD",
    label: "Chưa chứng minh được quyền sở hữu hợp pháp",
  },
] as const

export type ModerationReasonCode =
  (typeof MODERATION_REASON_CODE_OPTIONS)[number]["code"]

export function getReasonCodesForAction(
  group: ModerationActionGroup
): readonly ModerationReasonCodeOption[] {
  return MODERATION_REASON_CODE_OPTIONS.filter((item) => item.group === group)
}

export function getModerationReasonCodeLabel(
  code?: string | null
): string | null {
  if (!code) return null
  return (
    MODERATION_REASON_CODE_OPTIONS.find((item) => item.code === code)?.label ??
    null
  )
}
