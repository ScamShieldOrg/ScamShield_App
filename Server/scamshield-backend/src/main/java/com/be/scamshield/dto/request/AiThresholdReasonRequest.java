package com.be.scamshield.dto.request;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import lombok.Data;

@Data
public class AiThresholdReasonRequest {
    @NotBlank(message = "Lý do thực hiện không được để trống")
    @Size(min = 3, max = 500, message = "Lý do thực hiện phải từ 3 đến 500 ký tự")
    private String reason;
}
