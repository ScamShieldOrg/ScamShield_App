package com.be.scamshield.controller;

import com.be.scamshield.dto.BaseResponse;
import com.be.scamshield.dto.response.UserReputationResponse;
import com.be.scamshield.exception.UnauthorizedException;
import com.be.scamshield.security.UserPrincipal;
import com.be.scamshield.service.IUserReputationService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/users/me/reputation")
@RequiredArgsConstructor
@Tag(name = "User Reputation", description = "Hạng uy tín và quyền lợi kiểm tra")
public class UserReputationController {
    private final IUserReputationService reputation;

    @GetMapping
    @Operation(summary = "Xem hạng uy tín và hạn mức theo hạng", description = "Đọc chính sách hiện tại từ database; không thay đổi điểm hoặc số lượt đã dùng.")
    public ResponseEntity<BaseResponse<UserReputationResponse>> getReputation(
            @AuthenticationPrincipal UserPrincipal user) {
        if (user == null) throw new UnauthorizedException("Vui lòng đăng nhập để xem hạng uy tín");
        return ResponseEntity.ok(new BaseResponse<>(true, "Lấy hạng uy tín thành công",
                reputation.getReputation(user.getId())));
    }
}
