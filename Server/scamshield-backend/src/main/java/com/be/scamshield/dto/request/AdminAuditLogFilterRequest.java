package com.be.scamshield.dto.request;

import com.be.scamshield.constant.AuditLogActionGroup;
import jakarta.validation.constraints.AssertTrue;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.Size;
import lombok.Data;
import org.springframework.format.annotation.DateTimeFormat;

import java.time.LocalDate;

@Data
public class AdminAuditLogFilterRequest {

    @Size(max = 255, message = "Loại đối tượng tối đa 255 ký tự")
    private String entityType;

    @Positive(message = "ID đối tượng phải lớn hơn 0")
    private Long entityId;

    @Size(max = 255, message = "Hành động tối đa 255 ký tự")
    private String action;

    private AuditLogActionGroup actionGroup;

    @Size(max = 64, message = "Mã lý do tối đa 64 ký tự")
    private String reasonCode;

    @Size(max = 255, message = "Từ khóa tối đa 255 ký tự")
    private String keyword;

    @DateTimeFormat(iso = DateTimeFormat.ISO.DATE)
    private LocalDate startDate;

    @DateTimeFormat(iso = DateTimeFormat.ISO.DATE)
    private LocalDate endDate;

    @Min(value = 0, message = "Số trang phải từ 0 trở lên")
    @Max(value = 21_474_836, message = "Số trang vượt quá giới hạn")
    private int page;

    @Min(value = 1, message = "Kích thước trang phải từ 1 trở lên")
    @Max(value = 100, message = "Kích thước trang tối đa 100 bản ghi")
    private int size = 10;

    @AssertTrue(message = "Ngày kết thúc phải bằng hoặc sau ngày bắt đầu")
    public boolean isDateRangeValid() {
        return startDate == null || endDate == null || !endDate.isBefore(startDate);
    }
}
