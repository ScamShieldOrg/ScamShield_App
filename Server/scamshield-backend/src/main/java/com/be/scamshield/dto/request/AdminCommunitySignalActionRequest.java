package com.be.scamshield.dto.request;

import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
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
public class AdminCommunitySignalActionRequest {

    @NotEmpty(message = "Danh sách tín hiệu cần xử lý không được để trống")
    @Size(max = 200, message = "Mỗi lần thao tác tối đa 200 tín hiệu")
    private List<@NotNull(message = "ID tín hiệu không được null") Long> signalIds;

    @Size(max = 500, message = "Lý do không vượt quá 500 ký tự")
    private String reason;
}
