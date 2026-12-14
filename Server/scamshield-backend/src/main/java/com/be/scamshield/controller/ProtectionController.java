package com.be.scamshield.controller;

import com.be.scamshield.dto.BaseResponse;
import com.be.scamshield.dto.ProtectionSync.*;
import com.be.scamshield.exception.UnauthorizedException;
import com.be.scamshield.security.UserPrincipal;
import com.be.scamshield.service.IProtectionService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/me/protection/changes")
@RequiredArgsConstructor
@Tag(name="Protection", description="Đồng bộ bảo vệ theo tài khoản")
@SecurityRequirement(name="bearerAuth")
public class ProtectionController {
    private final IProtectionService service;

    @GetMapping
    @Operation(summary="Đọc thay đổi theo nhóm từ vị trí đồng bộ gần nhất")
    public BaseResponse<ChangesPage> pull(@AuthenticationPrincipal UserPrincipal principal, @RequestParam Group group,
            @RequestParam(defaultValue="0") long cursor, @RequestParam(defaultValue="50") int limit) {
        return new BaseResponse<>(true, "Đã tải thay đổi", service.pull(owner(principal), group, cursor, limit));
    }

    @PostMapping
    @Operation(summary="Ghi thay đổi, giữ nguyên operationId khi gửi lại")
    public BaseResponse<Feed> push(@AuthenticationPrincipal UserPrincipal principal, @Valid @RequestBody Batch batch) {
        return new BaseResponse<>(true, "Đã đồng bộ", service.push(owner(principal), batch));
    }

    private Long owner(UserPrincipal principal) {
        if (principal == null || principal.getId() == null) throw new UnauthorizedException("Vui lòng đăng nhập");
        return principal.getId();
    }
}
