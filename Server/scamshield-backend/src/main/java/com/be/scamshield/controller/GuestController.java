package com.be.scamshield.controller;

import com.be.scamshield.dto.BaseResponse;
import com.be.scamshield.dto.request.CreateGuestSessionRequest;
import com.be.scamshield.dto.response.GuestQuotaResponse;
import com.be.scamshield.dto.response.GuestSessionResponse;
import com.be.scamshield.service.IGuestSessionService;
import com.be.scamshield.service.IQuotaService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpHeaders;
import org.springframework.http.ResponseCookie;
import org.springframework.http.ResponseEntity;
import org.springframework.util.StringUtils;
import org.springframework.web.bind.annotation.CookieValue;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.time.Duration;

@RestController
@RequestMapping("/api/guest")
@RequiredArgsConstructor
@Tag(name = "Guest", description = "Quản lý phiên và hạn mức kiểm tra AI cho khách vãng lai")
public class GuestController {

    public static final String GUEST_SESSION_COOKIE = "scamshield_guest_session";
    private static final Duration GUEST_COOKIE_MAX_AGE = Duration.ofDays(30);

    private final IGuestSessionService guestSessionService;
    private final IQuotaService quotaService;

    @PostMapping("/sessions")
    @Operation(summary = "Khởi tạo hoặc khôi phục phiên khách vãng lai",
            description = "Tạo phiên làm việc mới cho khách vãng lai hoặc khôi phục phiên hiện tại. Idempotent theo thiết bị, cookie và session token.")
    public ResponseEntity<BaseResponse<GuestSessionResponse>> createSession(
            @Valid @RequestBody(required = false) CreateGuestSessionRequest request,
            @CookieValue(value = GUEST_SESSION_COOKIE, required = false) String cookieToken,
            HttpServletRequest httpRequest) {
        CreateGuestSessionRequest effectiveRequest = request;
        if ((effectiveRequest == null || !StringUtils.hasText(effectiveRequest.getSessionToken()))
                && StringUtils.hasText(cookieToken)) {
            effectiveRequest = CreateGuestSessionRequest.builder()
                    .sessionToken(cookieToken.trim())
                    .deviceFingerprint(effectiveRequest == null ? null : effectiveRequest.getDeviceFingerprint())
                    .build();
        }
        GuestSessionResponse response = guestSessionService.createOrGetSession(effectiveRequest, httpRequest);
        ResponseCookie cookie = ResponseCookie.from(GUEST_SESSION_COOKIE, response.getSessionToken())
                .httpOnly(true)
                .secure(httpRequest.isSecure())
                .sameSite("Lax")
                .path("/")
                .maxAge(GUEST_COOKIE_MAX_AGE)
                .build();
        return ResponseEntity.ok()
                .header(HttpHeaders.SET_COOKIE, cookie.toString())
                .body(new BaseResponse<>(true, "Khởi tạo phiên khách vãng lai thành công", response));
    }

    @GetMapping("/quota")
    @Operation(summary = "Xem hạn mức kiểm tra AI trong ngày",
            description = "Trả về hạn mức kiểm tra AI trong ngày cho khách vãng lai bao gồm: số lượt tối đa, số lượt đã dùng, số lượt còn lại và thời gian đặt lại (nửa đêm hôm nay theo giờ Việt Nam).")
    public ResponseEntity<BaseResponse<GuestQuotaResponse>> getQuota(
            @Parameter(description = "Token phiên khách vãng lai gửi qua header (tùy chọn)")
            @RequestHeader(value = "X-Guest-Session", required = false) String headerToken,
            @Parameter(description = "Token phiên khách vãng lai gửi qua query param (tùy chọn)")
            @RequestParam(value = "sessionToken", required = false) String paramToken,
            @CookieValue(value = GUEST_SESSION_COOKIE, required = false) String cookieToken,
            HttpServletRequest httpRequest) {
        String token = StringUtils.hasText(headerToken)
                ? headerToken.trim()
                : (StringUtils.hasText(paramToken)
                        ? paramToken.trim()
                        : (StringUtils.hasText(cookieToken) ? cookieToken.trim() : null));

        GuestQuotaResponse response = quotaService.getGuestQuota(token, httpRequest);
        return ResponseEntity.ok(new BaseResponse<>(true, "Lấy thông tin hạn mức kiểm tra AI thành công", response));
    }
}
