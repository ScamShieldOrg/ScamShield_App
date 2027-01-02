import type { AuditLogActionGroup } from "@/features/admin/services/admin-audit-logs"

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
  DISPUTE_VERDICT: "Ra phán quyết khiếu nại",
  IN_REVIEW: "Tiếp nhận kiểm duyệt",
  PUBLISH_REPORT_IMAGE: "Công khai ảnh bằng chứng",
  CREATE_ABUSE_FLAG: "Gắn cờ lạm dụng",
  RESOLVE_ABUSE_FLAG: "Giải quyết cờ lạm dụng",
  CREATE_ABUSE_ESCALATION: "Tạo hồ sơ lạm dụng",
  DECIDE_ABUSE_ESCALATION_DISMISS: "Bác bỏ nghi vấn lạm dụng",
  DECIDE_ABUSE_ESCALATION_FLAG: "Xác nhận lạm dụng và gắn cờ",
  DECIDE_ABUSE_ESCALATION_SUSPEND: "Tạm đình chỉ tài khoản do lạm dụng",
  DECIDE_ABUSE_ESCALATION_BAN: "Cấm tài khoản do lạm dụng",
  REVIEW_PARTNER_REGISTRATION: "Thẩm định đăng ký đối tác",
  EXPIRE_PARTNER_REGISTRATION: "Hết hạn đăng ký đối tác",
  CREATE_SCAM_CATEGORY: "Tạo phân loại lừa đảo",
  UPDATE_SCAM_CATEGORY: "Cập nhật phân loại lừa đảo",
  UPDATE_OWN_REPORT: "Người gửi cập nhật báo cáo",
  WITHDRAW_OWN_REPORT: "Thu hồi báo cáo",
  VERIFY_PARTNER_SUBMISSION: "Xác minh cảnh báo đối tác",
  REJECT_PARTNER_SUBMISSION: "Từ chối cảnh báo đối tác",
  CONFIRM_INDICATOR_FROM_PARTNER_INTEL: "Xác nhận chỉ báo từ thông tin đối tác",
  CONFIRM_IMPERSONATED_PARTNER: "Xác nhận đối tác bị mạo danh",
  UPDATE_IMPERSONATED_PARTNER: "Cập nhật đối tác bị mạo danh",
  UPDATE_PUBLIC_INCIDENT_EVIDENCE: "Cập nhật bằng chứng công khai",
  UPDATE_AI_THRESHOLD: "Cập nhật ngưỡng AI Pipeline",
  RESET_AI_THRESHOLD: "Khôi phục ngưỡng AI mặc định",
  ROLLBACK_AI_THRESHOLD: "Hoàn tác phiên bản ngưỡng AI",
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
  AI_THRESHOLD_CONFIG: "Ngưỡng AI Pipeline",
}

export function actionLabel(action: string, group: AuditLogActionGroup) {
  if (action === "DISPUTE_VERDICT") {
    if (group === "APPROVED") return ACTION_LABELS.DISPUTE_RETRACT
    if (group === "REJECTED") return ACTION_LABELS.DISPUTE_UPHOLD
  }
  return Object.hasOwn(ACTION_LABELS, action)
    ? ACTION_LABELS[action]
    : "Hành động khác"
}
export function entityLabel(entity: string) {
  return Object.hasOwn(ENTITY_LABELS, entity)
    ? ENTITY_LABELS[entity]
    : "Đối tượng khác"
}

export function formatAuditReason(action: string, reason: string) {
  if (
    !["DISPUTE_RETRACT", "DISPUTE_UPHOLD", "DISPUTE_VERDICT"].includes(action)
  ) {
    return reason
  }
  return reason
    .replace(/^RETRACT \(Thu hồi chỉ số\):\s*/, "Thu hồi chỉ số: ")
    .replace(/^UPHOLD \(Duy trì quyết định\):\s*/, "Duy trì quyết định: ")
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
