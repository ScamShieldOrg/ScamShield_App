package com.be.scamshield.dto.response;

import java.time.LocalDateTime;
import java.util.List;

public record DomainVerificationResponse(String domain, String status, String recordName, String recordHost,
        String recordValue, LocalDateTime expiresAt, LocalDateTime verifiedAt, LocalDateTime reviewDueAt,
        LocalDateTime lastCheckedAt, String lastCheckResult, String csrfToken, SafeBrowsing safeBrowsing) {
    public record SafeBrowsing(String status, String source, List<String> checkedUrls,
            List<String> threatTypes, LocalDateTime checkedAt) { }
}
