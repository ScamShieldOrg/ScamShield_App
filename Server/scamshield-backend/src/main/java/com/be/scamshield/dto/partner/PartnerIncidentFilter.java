package com.be.scamshield.dto.partner;

import jakarta.validation.constraints.*;
import lombok.Data;
import org.springframework.format.annotation.DateTimeFormat;
import java.time.LocalDate;

@Data
public class PartnerIncidentFilter {
    @Size(max = 255, message = "Từ khóa tối đa 255 ký tự")
    private String search;
    @Pattern(regexp = "ACTIVE|RETRACTED|ALL", message = "Trạng thái không hợp lệ")
    private String status = "ACTIVE";
    @DateTimeFormat(iso = DateTimeFormat.ISO.DATE)
    private LocalDate confirmedFrom;
    @DateTimeFormat(iso = DateTimeFormat.ISO.DATE)
    private LocalDate confirmedTo;
    @Min(value = 0, message = "Trang không được âm")
    @Max(value = 100000, message = "Trang vượt giới hạn")
    private int page = 0;
    @Min(value = 1, message = "Kích thước trang phải lớn hơn 0")
    private int size = 20;
}
