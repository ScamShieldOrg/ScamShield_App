package com.be.scamshield.dto.request;

import com.be.scamshield.constant.DisputeIndicatorType;
import com.be.scamshield.constant.DisputeLegalRelationship;
import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.AssertTrue;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import lombok.Data;

import java.util.List;

@Data
@Schema(description = "Thông tin gửi khiếu nại công khai không cần tài khoản; gửi JSON trong multipart part request")
public class SubmitPublicDisputeRequest {

    @NotBlank(message = "Họ tên hoặc tên tổ chức không được để trống")
    @Size(max = 150, message = "Họ tên hoặc tên tổ chức tối đa 150 ký tự")
    @Schema(example = "Công ty TNHH ABC")
    private String submitterName;

    @NotBlank(message = "Email liên hệ để nhận kết quả không được để trống")
    @Email(message = "Email liên hệ không đúng định dạng")
    @Size(max = 255, message = "Email liên hệ tối đa 255 ký tự")
    @Schema(example = "owner@company.vn")
    private String submitterContact;

    @NotNull(message = "Vui lòng chọn loại chỉ số cần khiếu nại")
    @Schema(example = "PHONE", allowableValues = {"PHONE", "URL", "BANK_ACCOUNT"})
    private DisputeIndicatorType indicatorType;

    @NotBlank(message = "Chỉ số cần khiếu nại không được để trống")
    @Size(max = 255, message = "Chỉ số cần khiếu nại tối đa 255 ký tự")
    @Schema(description = "Giá trị chỉ số đang nằm trong danh sách cảnh báo ACTIVE", example = "0912443882")
    private String indicatorValue;

    @NotNull(message = "Vui lòng chọn quan hệ pháp lý với chỉ số")
    @Schema(example = "OWNER")
    private DisputeLegalRelationship legalRelationship;

    @NotBlank(message = "Lý do khiếu nại và giải trình không được để trống")
    @Size(min = 20, max = 10000, message = "Lý do khiếu nại phải từ 20 đến 10000 ký tự")
    @Schema(example = "Đây là số điện thoại chính chủ của tôi và chưa từng thực hiện hành vi lừa đảo.")
    private String reason;

    @Size(max = 10, message = "Mỗi hồ sơ tối đa 10 mô tả tài liệu")
    @Schema(description = "Mô tả tùy chọn theo thứ tự của các tệp trong multipart part files. Dùng chuỗi rỗng cho tệp không có mô tả.")
    private List<@Size(max = 255, message = "Mô tả tài liệu tối đa 255 ký tự") String> evidenceDescriptions;

    @AssertTrue(message = "Bạn phải cam kết thông tin và tài liệu chính xác, chịu trách nhiệm pháp lý")
    @Schema(description = "Phải true khi gửi hồ sơ; backend tự ghi thời điểm đồng ý cam kết", example = "true")
    private boolean agreeTerms;
}
