package com.be.scamshield.config;

import lombok.Data;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.stereotype.Component;
import jakarta.annotation.PostConstruct;
import java.util.Set;

@Component @ConfigurationProperties(prefix = "app.domain-verification") @Data
public class DomainVerificationProperties {
    private boolean cookieSecure = false;
    private String cookieSameSite = "Lax";
    private String safeBrowsingApiKey = "";
    private boolean safeBrowsingEnabled = true;
    private String chongluadaoApiKey = "";
    private boolean chongluadaoEnabled = true;
    private String chongluadaoApiUrl = "https://feeds.chongluadao.vn/external/checkurl";

    @PostConstruct
    void validateCookiePolicy() {
        if (!Set.of("Lax", "Strict", "None").contains(cookieSameSite)) {
            throw new IllegalArgumentException("AUTH_COOKIE_SAME_SITE phải là Lax, Strict hoặc None");
        }
        if ("None".equals(cookieSameSite) && !cookieSecure) {
            throw new IllegalArgumentException("Cookie SameSite=None cần AUTH_COOKIE_SECURE=true và HTTPS");
        }
    }
}
