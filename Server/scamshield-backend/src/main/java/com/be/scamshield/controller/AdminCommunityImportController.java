package com.be.scamshield.controller;

import com.be.scamshield.dto.BaseResponse;
import com.be.scamshield.dto.admin.AdminCommunityImportResponse;
import com.be.scamshield.dto.request.AdminCommunityImportRequest;
import com.be.scamshield.exception.UnauthorizedException;
import com.be.scamshield.security.UserPrincipal;
import com.be.scamshield.service.IAdminCommunityImportService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/admin/community-imports")
@RequiredArgsConstructor
@PreAuthorize("hasRole('ADMINISTRATOR')")
@SecurityRequirement(name = "bearerAuth")
@Tag(name = "Admin community imports", description = "Nhập dữ liệu tín hiệu cộng đồng từ DataCollector qua hàng chờ kiểm duyệt và bảo vệ Whitelist")
public class AdminCommunityImportController {

    private final IAdminCommunityImportService adminCommunityImportService;

    @PostMapping
    @Operation(
            summary = "Nhập batch tín hiệu cộng đồng từ DataCollector",
            description = "Mặc định đưa các bản ghi vào hàng chờ kiểm duyệt (STAGING_QUEUE -> Report PENDING). "
                    + "Tự động bỏ qua các chỉ số đã nằm trong danh sách trắng VERIFIED, ghi vết AuditLog bất biến "
                    + "và làm mới Redis Blacklist cache nếu xác nhận trực tiếp."
    )
    public ResponseEntity<BaseResponse<AdminCommunityImportResponse>> importBatch(
            @AuthenticationPrincipal UserPrincipal principal,
            @Valid @RequestBody AdminCommunityImportRequest request) {
        if (principal == null || principal.getId() == null) {
            throw new UnauthorizedException("Vui lòng đăng nhập với tài khoản quản trị viên");
        }
        AdminCommunityImportResponse response = adminCommunityImportService.importBatch(principal.getId(), request);
        return ResponseEntity.ok(new BaseResponse<>(true, "Nhập dữ liệu cộng đồng thành công", response));
    }
}
