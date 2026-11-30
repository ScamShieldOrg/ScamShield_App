package com.be.scamshield.controller;

import com.be.scamshield.dto.*;
import com.be.scamshield.dto.partner.*;
import com.be.scamshield.security.UserPrincipal;
import com.be.scamshield.service.IPartnerIncidentService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.*;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/partner/incidents")
@RequiredArgsConstructor
@PreAuthorize("hasRole('BUSINESS_PARTNER')")
@Tag(name = "Partner Incidents", description = "Vụ việc mạo danh đã xác nhận của tổ chức hiện tại")
public class PartnerIncidentController {
    private final IPartnerIncidentService service;

    @GetMapping
    @Operation(summary = "Tìm kiếm và lọc vụ việc của đối tác")
    public ResponseEntity<BaseResponse<PaginatedResponse<PartnerIncidentResponse>>> list(
            @AuthenticationPrincipal UserPrincipal user, @Valid @ModelAttribute PartnerIncidentFilter filter) {
        return response(service.list(user.getId(), filter));
    }

    @GetMapping("/summary")
    @Operation(summary = "Thống kê theo tìm kiếm và ngày, độc lập với bộ lọc trạng thái")
    public ResponseEntity<BaseResponse<PartnerIncidentSummary>> summary(
            @AuthenticationPrincipal UserPrincipal user, @Valid @ModelAttribute PartnerIncidentFilter filter) {
        return response(service.summary(user.getId(), filter));
    }

    @GetMapping("/{id}")
    @Operation(summary = "Xem thông tin công khai của vụ việc thuộc tổ chức")
    public ResponseEntity<BaseResponse<PartnerIncidentResponse>> detail(
            @AuthenticationPrincipal UserPrincipal user, @PathVariable Long id) {
        return response(service.detail(user.getId(), id));
    }

    private <T> ResponseEntity<BaseResponse<T>> response(T data) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore())
                .body(new BaseResponse<>(true, "Thành công", data));
    }
}
