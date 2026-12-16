package com.be.scamshield.dto.request;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.Size;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.util.List;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class AdminCommunityImportRequest {

    public enum ImportMode {
        STAGING_QUEUE,
        DIRECT_CONFIRM
    }

    @Builder.Default
    private ImportMode mode = ImportMode.STAGING_QUEUE;

    @Size(max = 500, message = "Lý do nhập dữ liệu tối đa 500 ký tự")
    private String importReason;

    @NotEmpty(message = "Danh sách bản ghi cần nhập không được để trống")
    @Size(max = 200, message = "Mỗi đợt nhập tối đa 200 bản ghi")
    private List<@Valid CommunityImportRecord> records;

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class CommunityImportRecord {

        @Size(max = 20, message = "Loại chỉ số tối đa 20 ký tự")
        private String indicatorType;

        @NotBlank(message = "Giá trị chỉ số đã chuẩn hóa không được để trống")
        @Size(max = 255, message = "Giá trị chỉ số tối đa 255 ký tự")
        private String normalizedPhone;

        @Size(max = 255, message = "Giá trị hiển thị tối đa 255 ký tự")
        private String displayPhone;

        @Size(max = 100, message = "Tên nhà mạng tối đa 100 ký tự")
        private String carrier;

        private Boolean isHotline;

        @Size(max = 40, message = "Vai trò số điện thoại tối đa 40 ký tự")
        private String phoneRole;

        private Boolean requiresManualReview;

        @Size(max = 64, message = "Mã danh mục lừa đảo tối đa 64 ký tự")
        private String primaryCategory;

        @Min(value = 0, message = "Điểm rủi ro phải từ 0 đến 100")
        @Max(value = 100, message = "Điểm rủi ro phải từ 0 đến 100")
        private Integer riskScore;

        @Size(max = 40, message = "Phán quyết tối đa 40 ký tự")
        private String verdict;

        @Min(value = 0, message = "Số lượt báo cáo không hợp lệ")
        private Integer totalReports;

        private List<String> sources;

        private List<String> extractedFrom;

        private List<String> sourceUrls;

        private List<String> labels;

        @Size(max = 4000, message = "Tóm tắt bằng chứng tối đa 4000 ký tự")
        private String evidenceSummary;
    }
}
