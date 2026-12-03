package com.be.scamshield.controller;

import com.be.scamshield.dto.*;
import com.be.scamshield.dto.partner.PartnerIncidentResponse;
import com.be.scamshield.service.IConfirmedIndicatorService;
import java.util.List;
import com.be.scamshield.dto.partner.PartnerSuggestionResponse;
import com.be.scamshield.dto.request.PartnerSuggestionRequest;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.*;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/moderator/confirmed-indicators")
@RequiredArgsConstructor
@Validated
@PreAuthorize("hasRole('MODERATOR')")
@Tag(name = "Confirmed Indicator Review", description = "Gợi ý đối tác khi duyệt và xem thông tin chỉ báo đã xác nhận")
public class ConfirmedIndicatorController {
    private final IConfirmedIndicatorService service;

    @PostMapping("/partner-suggestions")
    @Operation(summary = "Gợi ý đối tác liên quan từ nội dung hồ sơ", description = "Đối chiếu thông tin nhận diện, tên miền gần giống theo Levenshtein, đổi đuôi và thương hiệu kèm từ bổ sung của các đối tác VERIFIED. Không phân trang và không tự xác nhận liên kết thương hiệu.")
    public ResponseEntity<BaseResponse<List<PartnerSuggestionResponse>>> suggestions(
            @Valid @RequestBody PartnerSuggestionRequest request) {
        return response(service.suggestPartners(request));
    }

    @GetMapping("/{id}")
    @PreAuthorize("hasAnyRole('MODERATOR', 'ADMINISTRATOR')")
    @Operation(summary = "Xem thông tin chỉ báo đã xác nhận (chỉ đọc)")
    public ResponseEntity<BaseResponse<PartnerIncidentResponse>> detail(@PathVariable Long id) {
        return response(service.detail(id));
    }

    private <T> ResponseEntity<BaseResponse<T>> response(T data) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(new BaseResponse<>(true, "Thành công", data));
    }
}
