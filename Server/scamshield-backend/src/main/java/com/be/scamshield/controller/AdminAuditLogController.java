package com.be.scamshield.controller;

import com.be.scamshield.dto.BaseResponse;
import com.be.scamshield.dto.PaginatedResponse;
import com.be.scamshield.dto.admin.AdminAuditLogResponse;
import com.be.scamshield.dto.request.AdminAuditLogFilterRequest;
import com.be.scamshield.serviceImpl.AdminAuditLogService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springdoc.core.annotations.ParameterObject;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.ModelAttribute;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/admin/audit-logs")
@RequiredArgsConstructor
@PreAuthorize("hasRole('ADMINISTRATOR')")
@SecurityRequirement(name = "bearerAuth")
@Tag(name = "Admin audit logs", description = "Tra cứu nhật ký hoạt động dành cho quản trị viên")
public class AdminAuditLogController {

    private final AdminAuditLogService service;

    @GetMapping
    @Operation(summary = "Tra cứu nhật ký hoạt động",
            description = "Lọc theo đối tượng, hành động, nhóm hành động, mã lý do, từ khóa và ngày. Trang bắt đầu từ 0.")
    public ResponseEntity<BaseResponse<PaginatedResponse<AdminAuditLogResponse>>> list(
            @Valid @ModelAttribute @ParameterObject AdminAuditLogFilterRequest filter) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore())
                .body(new BaseResponse<>(true, "Lấy danh sách nhật ký thành công", service.list(filter)));
    }
}
