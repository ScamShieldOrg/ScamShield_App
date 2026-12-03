package com.be.scamshield.constant;

public enum ModerationReasonCode {
    // Report approval reasons
    VERIFIED_SCAM_EVIDENCE(ActionGroup.APPROVE, "Bằng chứng lừa đảo đã được xác thực"),
    CONFIRMED_IMPERSONATION(ActionGroup.APPROVE, "Xác nhận giả mạo tổ chức / thương hiệu"),
    MULTIPLE_CORROBORATED_REPORTS(ActionGroup.APPROVE, "Nhiều báo cáo độc lập trùng khớp"),
    OFFICIAL_PARTNER_INTEL(ActionGroup.APPROVE, "Nguồn tin xác thực từ đối tác / cơ quan chức năng"),
    OTHER_APPROVE(ActionGroup.APPROVE, "Căn cứ phê duyệt khác"),

    // Report rejection reasons
    INSUFFICIENT_EVIDENCE(ActionGroup.REJECT, "Bằng chứng không đủ căn cứ xác minh"),
    UNVERIFIABLE_INDICATOR(ActionGroup.REJECT, "Không thể xác minh chỉ số hoặc dữ liệu mờ nhạt"),
    FALSE_OR_MALICIOUS_REPORT(ActionGroup.REJECT, "Báo cáo sai sự thật hoặc có dấu hiệu vu khống"),
    WHITELISTED_LEGITIMATE_ENTITY(ActionGroup.REJECT, "Đối tượng thuộc danh sách tin cậy hợp pháp"),
    OUT_OF_SCOPE(ActionGroup.REJECT, "Nội dung ngoài phạm vi xử lý của hệ thống"),
    OTHER_REJECT(ActionGroup.REJECT, "Lý do từ chối khác"),

    // Report duplicate merge reasons
    DUPLICATE_ACTIVE_INDICATOR(ActionGroup.MERGE, "Trùng chỉ số đã được xác nhận trong danh sách cảnh báo"),
    DUPLICATE_PENDING_REPORT(ActionGroup.MERGE, "Trùng báo cáo đang chờ hoặc đang được kiểm duyệt"),
    SAME_INCIDENT_CONSOLIDATION(ActionGroup.MERGE, "Gộp cùng vụ việc / bằng chứng trùng lặp"),

    // Dispute retract reasons (remove confirmed indicator from active blacklist)
    OWNERSHIP_VERIFIED_FALSE_POSITIVE(ActionGroup.RETRACT, "Xác minh chính chủ hợp pháp — gắn nhãn nhầm"),
    EVIDENCE_NO_LONGER_VALID(ActionGroup.RETRACT, "Bằng chứng gốc không còn đủ vững"),
    REMEDIATED_COMPROMISED_ASSET(ActionGroup.RETRACT, "Tài sản từng bị chiếm quyền đã được khắc phục"),
    LEGAL_OR_PARTNER_CONFIRMATION(ActionGroup.RETRACT, "Xác nhận pháp lý hoặc đối tác chính thức"),

    // Dispute uphold reasons (reject dispute, keep active blacklist)
    COUNTER_EVIDENCE_INSUFFICIENT(ActionGroup.UPHOLD, "Bằng chứng phản bác chưa đủ thuyết phục"),
    ORIGINAL_EVIDENCE_CONFIRMED(ActionGroup.UPHOLD, "Bằng chứng vi phạm gốc vẫn còn giá trị"),
    OWNERSHIP_NOT_PROVEN(ActionGroup.UPHOLD, "Chưa chứng minh được quyền sở hữu hợp pháp");

    public enum ActionGroup {
        APPROVE,
        REJECT,
        MERGE,
        RETRACT,
        UPHOLD
    }

    private final ActionGroup actionGroup;
    private final String label;

    ModerationReasonCode(ActionGroup actionGroup, String label) {
        this.actionGroup = actionGroup;
        this.label = label;
    }

    public ActionGroup getActionGroup() {
        return actionGroup;
    }

    public String getLabel() {
        return label;
    }

    public boolean supports(ActionGroup group) {
        return this.actionGroup == group;
    }
}
