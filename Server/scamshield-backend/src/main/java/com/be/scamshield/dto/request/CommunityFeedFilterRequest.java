package com.be.scamshield.dto.request;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.Pattern;
import lombok.Data;

@Data
public class CommunityFeedFilterRequest {

    @Min(value = 0, message = "Số trang phải lớn hơn hoặc bằng 0")
    private int page = 0;

    @Min(value = 1, message = "Số phần tử mỗi trang tối thiểu là 1")
    @Max(value = 50, message = "Số phần tử mỗi trang tối đa là 50")
    private int size = 10;

    private String keyword;

    private String source;

    @Pattern(regexp = "^$|^[A-Z_]+$", message = "Loại chỉ số phải là chữ in hoa và dấu gạch dưới")
    private String indicatorType;

    @Pattern(regexp = "^$|^[A-Z0-9_]+$", message = "Mã phân loại không hợp lệ")
    private String categoryCode;
}
