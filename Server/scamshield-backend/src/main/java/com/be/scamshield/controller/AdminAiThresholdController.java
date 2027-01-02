package com.be.scamshield.controller;

import com.be.scamshield.dto.BaseResponse;
import com.be.scamshield.dto.admin.AdminAiThresholdPreviewResponse;
import com.be.scamshield.dto.admin.AdminAiThresholdStateResponse;
import com.be.scamshield.dto.request.AiThresholdReasonRequest;
import com.be.scamshield.dto.request.PreviewAiThresholdRequest;
import com.be.scamshield.dto.request.UpdateAiThresholdRequest;
import com.be.scamshield.exception.UnauthorizedException;
import com.be.scamshield.security.UserPrincipal;
import com.be.scamshield.service.IAdminAiThresholdService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/admin/ai-thresholds")
@RequiredArgsConstructor
@PreAuthorize("hasRole('ADMINISTRATOR')")
@SecurityRequirement(name = "bearerAuth")
@Tag(name = "Admin AI thresholds", description = "Quản trị ngưỡng chuyển tầng và phân loại của AI Pipeline")
public class AdminAiThresholdController {
    private final IAdminAiThresholdService service;

    @GetMapping
    @Operation(summary = "Lấy cấu hình ngưỡng AI đang hoạt động và lịch sử phiên bản")
    public ResponseEntity<BaseResponse<AdminAiThresholdStateResponse>> getState() {
        return ResponseEntity.ok()
                .cacheControl(CacheControl.noStore())
                .body(new BaseResponse<>(true, "Lấy cấu hình ngưỡng AI thành công", service.getState()));
    }

    @PutMapping
    @Operation(summary = "Cập nhật ngưỡng chuyển tầng và phân loại AI")
    public ResponseEntity<BaseResponse<AdminAiThresholdStateResponse>> update(
            @Valid @RequestBody UpdateAiThresholdRequest request,
            @AuthenticationPrincipal UserPrincipal principal) {
        return ResponseEntity.ok(new BaseResponse<>(true, "Cập nhật ngưỡng AI thành công",
                service.update(request, actorId(principal))));
    }

    @PostMapping("/reset")
    @Operation(summary = "Khôi phục ngưỡng AI về giá trị mặc định")
    public ResponseEntity<BaseResponse<AdminAiThresholdStateResponse>> reset(
            @Valid @RequestBody AiThresholdReasonRequest request,
            @AuthenticationPrincipal UserPrincipal principal) {
        return ResponseEntity.ok(new BaseResponse<>(true, "Khôi phục ngưỡng AI về mặc định thành công",
                service.reset(request, actorId(principal))));
    }

    @PostMapping("/{version}/rollback")
    @Operation(summary = "Khôi phục ngưỡng AI về một phiên bản trước đó")
    public ResponseEntity<BaseResponse<AdminAiThresholdStateResponse>> rollback(
            @PathVariable int version,
            @Valid @RequestBody AiThresholdReasonRequest request,
            @AuthenticationPrincipal UserPrincipal principal) {
        return ResponseEntity.ok(new BaseResponse<>(true, "Khôi phục phiên bản ngưỡng AI thành công",
                service.rollback(version, request, actorId(principal))));
    }

    @PostMapping("/preview")
    @Operation(summary = "Chạy thử định tuyến Tier-1 với ngưỡng ứng viên")
    public ResponseEntity<BaseResponse<AdminAiThresholdPreviewResponse>> preview(
            @Valid @RequestBody PreviewAiThresholdRequest request) {
        return ResponseEntity.ok(new BaseResponse<>(true, "Chạy thử ngưỡng AI thành công",
                service.preview(request)));
    }

    private Long actorId(UserPrincipal principal) {
        if (principal == null || principal.getId() == null) {
            throw new UnauthorizedException("Vui lòng đăng nhập bằng tài khoản quản trị");
        }
        return principal.getId();
    }
}
