package com.be.scamshield.entity;

import jakarta.persistence.*;
import lombok.*;
import java.time.LocalDateTime;

@Entity
@Table(name = "partner_domain_verifications", indexes = {
        @Index(name = "idx_domain_session", columnList = "session_hash", unique = true),
        @Index(name = "idx_domain_expiry", columnList = "verified_at,expires_at")
})
@Getter @Setter @NoArgsConstructor
public class PartnerDomainVerification {
    @Id
    private Long profileId;
    @Version
    private Long version;
    @Column(nullable = false, length = 253)
    private String domain;
    @Column(nullable = false, length = 43)
    private String token;
    private LocalDateTime expiresAt;
    private LocalDateTime verifiedAt;
    private LocalDateTime reviewDueAt;
    private LocalDateTime lastCheckedAt;
    @Column(length = 32)
    private String lastCheckResult;
    @Column(name = "session_hash", length = 64)
    private String sessionHash;
    private LocalDateTime sessionExpiresAt;
    @Column(length = 43)
    private String csrfToken;
    @Column(length = 24)
    private String safeBrowsingStatus;
    private LocalDateTime safeBrowsingCheckedAt;
    private LocalDateTime nextAttemptAt;
    private LocalDateTime workerStartedAt;
    private String workerClaim;
    private int safeBrowsingAttempts;
    @Column(length = 2000)
    private String threatTypes;
}
