package com.be.scamshield.dto.request;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import lombok.Data;

import java.math.BigDecimal;

@Data
public class PreviewAiThresholdRequest {
    @NotBlank(message = "Nội dung tin nhắn thử nghiệm không được để trống")
    @Size(max = 4000, message = "Nội dung tin nhắn thử nghiệm không được vượt quá 4000 ký tự")
    private String message;

    @NotNull(message = "Ngưỡng Tier-1 thấp (tau_low) không được để trống")
    private BigDecimal tier1TauLow;

    @NotNull(message = "Ngưỡng Tier-1 cao (tau_high) không được để trống")
    private BigDecimal tier1TauHigh;
}
