package com.be.scamshield.dto.request;

import com.be.scamshield.constant.ModerationReasonCode;
import com.fasterxml.jackson.annotation.JsonIgnore;
import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.AssertTrue;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.Size;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
@Schema(description = "Yêu cầu ra quyết định thẩm định báo cáo lừa đảo dành cho kiểm duyệt viên")
public class ModeratorDecisionRequest {

    public enum DecisionType {
        APPROVE,
        REJECT,
        MERGE
    }

    @NotNull(message = "Quyết định kiểm duyệt không được để trống")
    @Schema(description = "Quyết định kiểm duyệt (APPROVE: Phê duyệt, REJECT: Từ chối, MERGE: Gộp báo cáo trùng)", example = "APPROVE")
    private DecisionType decision;

    @NotNull(message = "Mã lý do kiểm duyệt không được để trống")
    @Schema(description = "Mã lý do chuẩn hóa bắt buộc tương ứng với quyết định APPROVE / REJECT / MERGE", example = "VERIFIED_SCAM_EVIDENCE")
    private ModerationReasonCode reasonCode;

    @NotBlank(message = "Lý do kiểm duyệt không được để trống")
    @Size(max = 2000, message = "Lý do tối đa 2000 ký tự")
    @Schema(description = "Lý do chi tiết bắt buộc cho mọi quyết định APPROVE / REJECT / MERGE (20–2000 ký tự)", example = "Đã đối chiếu chứng từ giao dịch ngân hàng khớp số tài khoản lừa đảo")
    private String reason;

    @Positive(message = "ID báo cáo gốc phải lớn hơn 0")
    @Schema(description = "ID báo cáo gốc để gộp khi chọn MERGE (nếu để trống hệ thống tự tìm theo chỉ số trùng)", example = "1820")
    private Long targetReportId;

    @Size(max = 255, message = "Lý do công khai tối đa 255 ký tự")
    private String publicReason;

    @Size(max = 4000, message = "Tóm tắt bằng chứng tối đa 4000 ký tự")
    private String publicEvidenceSummary;

    @Positive(message = "ID đối tác phải lớn hơn 0")
    private Long impersonatedPartnerId;

    @Schema(description = "ID của danh mục thủ đoạn lừa đảo (ScamCategory) được xác nhận", example = "1")
    private Long categoryId;

    @JsonIgnore
    @AssertTrue(message = "Quyết định kiểm duyệt bắt buộc lý do chi tiết từ 20 đến 2000 ký tự")
    public boolean isReasonValid() {
        if (reason == null) {
            return false;
        }
        int length = reason.strip().length();
        return length >= 20 && length <= 2000;
    }

    @JsonIgnore
    @AssertTrue(message = "Mã lý do kiểm duyệt không khớp với loại quyết định đã chọn")
    public boolean isReasonCodeMatchingDecision() {
        if (decision == null || reasonCode == null) {
            return true;
        }
        ModerationReasonCode.ActionGroup expectedGroup = switch (decision) {
            case APPROVE -> ModerationReasonCode.ActionGroup.APPROVE;
            case REJECT -> ModerationReasonCode.ActionGroup.REJECT;
            case MERGE -> ModerationReasonCode.ActionGroup.MERGE;
        };
        return reasonCode.supports(expectedGroup);
    }
}
