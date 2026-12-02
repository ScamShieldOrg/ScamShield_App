package com.be.scamshield.controller;

import com.be.scamshield.dto.BaseResponse;
import com.be.scamshield.dto.request.DomainRecoveryRequest;
import com.be.scamshield.dto.response.DomainVerificationResponse;
import com.be.scamshield.service.PartnerDomainVerificationService;
import com.be.scamshield.security.DomainVerificationCookies;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.*;
import org.springframework.web.bind.annotation.*;

@RestController @RequiredArgsConstructor
@RequestMapping("/api/partners/domain-verification")
@Tag(name = "Partner domain verification", description = "Xác minh DNS TXT bằng phiên giới hạn cho hồ sơ chờ duyệt")
public class PartnerDomainVerificationController {
    private final PartnerDomainVerificationService service;
    private final DomainVerificationCookies cookies;

    @GetMapping
    @Operation(summary = "Đọc challenge hiện tại; không tạo lại token")
    public ResponseEntity<BaseResponse<DomainVerificationResponse>> current(
            @CookieValue(name = DomainVerificationCookies.NAME, required = false) String session) {
        return result(service.current(session));
    }

    @PostMapping("/challenge")
    @Operation(summary = "Cấp lại challenge chưa xác minh đã hết hạn; gọi lặp giữ mã còn hạn")
    public ResponseEntity<BaseResponse<DomainVerificationResponse>> challenge(
            @CookieValue(name = DomainVerificationCookies.NAME, required = false) String session,
            @RequestHeader(name = "X-Domain-CSRF", required = false) String csrf, HttpServletRequest request) {
        cookies.requireOrigin(request);
        return result(service.challenge(session, csrf));
    }

    @PostMapping("/check")
    @Operation(summary = "Kiểm tra DNS TXT; lần thành công đầu tiên bắt đầu mốc xét duyệt 48 giờ")
    public ResponseEntity<BaseResponse<DomainVerificationResponse>> check(
            @CookieValue(name = DomainVerificationCookies.NAME, required = false) String session,
            @RequestHeader(name = "X-Domain-CSRF", required = false) String csrf, HttpServletRequest request) {
        cookies.requireOrigin(request);
        return result(service.check(session, csrf));
    }

    @PostMapping("/recovery/request-otp")
    @Operation(summary = "Gửi OTP khôi phục riêng cho tên miền của hồ sơ PENDING")
    public ResponseEntity<BaseResponse<Void>> requestOtp(@Valid @RequestBody DomainRecoveryRequest body, HttpServletRequest request) {
        cookies.requireOrigin(request); service.requestRecovery(body);
        return ResponseEntity.ok().cacheControl(CacheControl.noStore())
                .body(new BaseResponse<>(true, "Nếu thông tin khớp hồ sơ chờ duyệt, OTP sẽ được gửi đến số điện thoại đã đăng ký", null));
    }

    @PostMapping("/recovery/verify-otp")
    @Operation(summary = "Xác minh OTP một lần và cấp cookie truy cập trong 7 ngày")
    public ResponseEntity<BaseResponse<DomainVerificationResponse>> recover(@Valid @RequestBody DomainRecoveryRequest body, HttpServletRequest request) {
        cookies.requireOrigin(request);
        String session = service.recover(body);
        return ResponseEntity.ok().header(HttpHeaders.SET_COOKIE, cookies.issue(session))
                .cacheControl(CacheControl.noStore())
                .body(new BaseResponse<>(true, "Đã khôi phục quyền truy cập hồ sơ", service.current(session)));
    }

    private ResponseEntity<BaseResponse<DomainVerificationResponse>> result(DomainVerificationResponse data) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(new BaseResponse<>(true, "Thông tin xác minh tên miền", data));
    }
}
