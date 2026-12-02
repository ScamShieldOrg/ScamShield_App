package com.be.scamshield.dto.request;

import com.be.scamshield.constant.ModerationReasonCode;
import com.fasterxml.jackson.annotation.JsonIgnore;
import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.AssertTrue;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.util.Locale;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
@Schema(description = "Yêu cầu phán quyết kháng nghị của kiểm duyệt viên")
public class DisputeVerdictRequest {

    @NotBlank(message = "Phán quyết không được để trống")
    @Schema(description = "Phán quyết: RETRACT (thu hồi xác nhận), UPHOLD (duy trì xác nhận)", example = "RETRACT")
    private String verdict;

    @NotNull(message = "Mã lý do phán quyết không được để trống")
    @Schema(description = "Mã lý do chuẩn hóa bắt buộc tương ứng với RETRACT hoặc UPHOLD", example = "OWNERSHIP_VERIFIED_FALSE_POSITIVE")
    private ModerationReasonCode reasonCode;

    @NotBlank(message = "Lý do phán quyết không được để trống")
    @Size(min = 20, max = 255, message = "Lý do bắt buộc phải có từ 20 đến 255 ký tự")
    @Schema(description = "Lý do giải thích đánh giá bằng chứng phản bác và căn cứ ra quyết định (20 đến 255 ký tự)", example = "Bằng chứng giấy phép kinh doanh và chứng từ thuế hợp lệ, xác minh số tổng đài chính thức.")
    private String reason;

    @JsonIgnore
    @AssertTrue(message = "Lý do phán quyết bắt buộc từ 20 đến 2000 ký tự")
    public boolean isReasonLengthValid() {
        if (reason == null) {
            return false;
        }
        int length = reason.strip().length();
        return length >= 20 && length <= 2000;
    }

    @JsonIgnore
    @AssertTrue(message = "Mã lý do phán quyết không khớp với loại phán quyết RETRACT / UPHOLD")
    public boolean isReasonCodeMatchingVerdict() {
        if (verdict == null || verdict.isBlank() || reasonCode == null) {
            return true;
        }
        String normalized = verdict.trim().toUpperCase(Locale.ROOT);
        if ("RETRACT".equals(normalized) || "APPROVED".equals(normalized) || "ACCEPT".equals(normalized)) {
            return reasonCode.supports(ModerationReasonCode.ActionGroup.RETRACT);
        }
        if ("UPHOLD".equals(normalized) || "REJECTED".equals(normalized) || "REJECT".equals(normalized)) {
            return reasonCode.supports(ModerationReasonCode.ActionGroup.UPHOLD);
        }
        return true;
    }
}
