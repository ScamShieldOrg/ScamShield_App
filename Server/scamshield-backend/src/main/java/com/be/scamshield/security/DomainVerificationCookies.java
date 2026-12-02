package com.be.scamshield.security;

import com.be.scamshield.config.DomainVerificationProperties;
import jakarta.servlet.http.HttpServletRequest;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.ResponseCookie;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Component;
import java.time.Duration;

@Component @RequiredArgsConstructor
public class DomainVerificationCookies {
    public static final String NAME = "scamshield_domain_session";
    private final DomainVerificationProperties properties;
    @Value("${app.cors.allowed-origin:http://localhost:3001}")
    private String allowedOrigin;

    public String issue(String raw) {
        return cookie(raw).maxAge(Duration.ofDays(7)).build().toString();
    }

    public String clear() { return cookie("").maxAge(0).build().toString(); }

    private ResponseCookie.ResponseCookieBuilder cookie(String raw) {
        return ResponseCookie.from(NAME, raw).httpOnly(true).secure(properties.isCookieSecure())
                .sameSite(properties.getCookieSameSite()).path("/api/partners");
    }

    public void requireOrigin(HttpServletRequest request) {
        if (!allowedOrigin.equals(request.getHeader("Origin"))
                || !"ScamShield".equals(request.getHeader("X-Requested-With"))) {
            throw new AccessDeniedException("Nguồn yêu cầu xác minh không hợp lệ");
        }
    }
}
