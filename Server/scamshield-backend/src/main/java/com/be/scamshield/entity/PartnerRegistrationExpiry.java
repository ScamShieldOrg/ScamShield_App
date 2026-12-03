package com.be.scamshield.entity;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;
import java.time.LocalDateTime;
import java.util.LinkedHashSet;
import java.util.Set;

/** Durable delivery receipt and storage cleanup; deliberately survives deletion of the profile. */
@Entity
@Table(name = "partner_registration_expiries", indexes = @Index(name = "idx_partner_expiry_retry", columnList = "retry_at,lease_until"))
@Getter @Setter @NoArgsConstructor
public class PartnerRegistrationExpiry {
    @Id
    private Long profileId;
    @Version
    private Long version;
    private LocalDateTime deadline;
    private String email;
    private String partnerName;
    private String claim;
    private LocalDateTime leaseUntil;
    private LocalDateTime retryAt;
    private int attempts;
    private LocalDateTime emailAcceptedAt;
    private LocalDateTime deletedAt;
    @Column(length = 100)
    private String lastError;
    @ElementCollection
    @CollectionTable(name = "partner_expiry_storage_keys", joinColumns = @JoinColumn(name = "expiry_id"))
    @Column(name = "object_key", length = 1024)
    private Set<String> storageKeys = new LinkedHashSet<>();
}
