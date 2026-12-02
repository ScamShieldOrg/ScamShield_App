export type { AuditLogEntry } from "@/features/admin/services/admin-audit-logs"
export const ACTION_LABELS: Record<string, string> = {
  UPDATE_ROLE: "Thay đổi vai trò",
  UPDATE_STATUS: "Thay đổi trạng thái tài khoản",
  MODERATION_APPROVE: "Duyệt báo cáo",
  MODERATION_REJECT: "Từ chối báo cáo",
  MODERATION_MERGE: "Gộp báo cáo",
  MODERATION_RETRACT: "Thu hồi chỉ báo",
  DISPUTE_RETRACT: "Chấp nhận khiếu nại",
  DISPUTE_UPHOLD: "Từ chối khiếu nại",
  IN_REVIEW: "Tiếp nhận kiểm duyệt",
  CREATE_ABUSE_ESCALATION: "Tạo hồ sơ lạm dụng",
  DECIDE_ABUSE_ESCALATION_DISMISS: "Bác bỏ nghi vấn lạm dụng",
  REVIEW_PARTNER_REGISTRATION: "Thẩm định đăng ký đối tác",
  CREATE_SCAM_CATEGORY: "Tạo phân loại lừa đảo",
  UPDATE_SCAM_CATEGORY: "Cập nhật phân loại lừa đảo",
  WITHDRAW_OWN_REPORT: "Thu hồi báo cáo",
  VERIFY_PARTNER_SUBMISSION: "Xác minh cảnh báo đối tác",
  REJECT_PARTNER_SUBMISSION: "Từ chối cảnh báo đối tác",
}

export const ENTITY_LABELS: Record<string, string> = {
  USER: "Tài khoản",
  REPORT: "Báo cáo",
  DISPUTE: "Khiếu nại",
  CONFIRMED_INDICATOR: "Chỉ báo đã xác nhận",
  REPORT_EVIDENCE: "Bằng chứng báo cáo",
  ABUSE_FLAG: "Hồ sơ lạm dụng",
  PARTNER_PROFILE: "Hồ sơ đối tác",
  SCAM_CATEGORY: "Phân loại lừa đảo",
  PARTNER_OFFICIAL_ALERT: "Cảnh báo đối tác",
}

export function actionLabel(action: string) {
  return ACTION_LABELS[action] ?? action
}
export function entityLabel(entity: string) {
  return ENTITY_LABELS[entity] ?? entity
}
export const UNKNOWN_ACTOR = "Không có thông tin người thực hiện"

export function formatAuditTime(timestamp: string) {
  return new Intl.DateTimeFormat("vi-VN", {
    timeZone: "Asia/Ho_Chi_Minh",
    dateStyle: "short",
    timeStyle: "medium",
  }).format(new Date(timestamp))
}

export function formatAuditValue(value: string | null) {
  if (value === null) return "Không có"
  try {
    return JSON.stringify(JSON.parse(value), null, 2)
  } catch {
    return value
  }
}
