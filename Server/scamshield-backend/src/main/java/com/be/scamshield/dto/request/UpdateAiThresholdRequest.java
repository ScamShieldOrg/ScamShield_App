package com.be.scamshield.dto.request;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import lombok.Data;

import java.math.BigDecimal;

@Data
public class UpdateAiThresholdRequest {
    @NotNull(message = "Ngưỡng Tier-1 thấp (tau_low) không được để trống")
    private BigDecimal tier1TauLow;

    @NotNull(message = "Ngưỡng Tier-1 cao (tau_high) không được để trống")
    private BigDecimal tier1TauHigh;

    @NotNull(message = "Ngưỡng Tier-2 rủi ro thấp không được để trống")
    private BigDecimal tier2LowRiskThreshold;

    @NotNull(message = "Ngưỡng Tier-2 nguy cơ lừa đảo không được để trống")
    private BigDecimal tier2ScamRiskThreshold;

    @NotBlank(message = "Lý do thay đổi không được để trống")
    @Size(min = 3, max = 500, message = "Lý do thay đổi phải từ 3 đến 500 ký tự")
    private String reason;
}
