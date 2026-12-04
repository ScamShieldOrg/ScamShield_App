package com.be.scamshield.controller;

import com.be.scamshield.dto.BaseResponse;
import com.be.scamshield.dto.response.ModeratorAbuseSuspectResponse;
import com.be.scamshield.service.IModeratorAbuseSuspectService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import io.swagger.v3.oas.annotations.tags.Tag;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

@RestController
@RequestMapping("/api/moderator/abuse-suspects")
@RequiredArgsConstructor
@PreAuthorize("hasRole('MODERATOR')")
@SecurityRequirement(name = "bearerAuth")
@Tag(name = "Moderator Abuse Suspects", description = "Danh sách tài khoản có dấu hiệu lạm dụng hệ thống báo cáo")
public class ModeratorAbuseSuspectController {

    private final IModeratorAbuseSuspectService suspectService;

    @GetMapping
    @Operation(summary = "Lấy danh sách tài khoản nghi ngờ lạm dụng",
            description = "Tổng hợp từ toàn bộ DB: >= 3 báo cáo trong 24h hoặc >= 2 báo cáo bị từ chối với tỷ lệ >= 50% trên tổng báo cáo đã duyệt, hoặc đang có cờ PENDING/OPEN.")
    public ResponseEntity<BaseResponse<List<ModeratorAbuseSuspectResponse>>> getSuspects(
            @RequestParam(defaultValue = "PENDING") String tab,
            @RequestParam(required = false) String search) {
        List<ModeratorAbuseSuspectResponse> suspects = suspectService.getSuspects(tab, search);
        return ResponseEntity.ok(new BaseResponse<>(true, "Lấy danh sách tài khoản nghi ngờ lạm dụng thành công", suspects));
    }
}
