package com.be.scamshield.entity;

import jakarta.persistence.*;
import lombok.*;
import org.hibernate.annotations.ColumnDefault;

@Entity
@Table(name = "users")
@Data
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class User {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "id")
    private Long id;

    @Column(name = "full_name", nullable = false)
    private String fullName;

    @Column(name = "phone_number", unique = true, nullable = false)
    private String phoneNumber;

    @Column(name = "email", unique = true, nullable = false)
    private String email;

    public String getUsername() {
        return email != null ? email : (phoneNumber != null ? phoneNumber : fullName);
    }

    @Column(name = "password_hash", nullable = false)
    private String passwordHash;

    @Builder.Default
    @Column(name = "is_phone_verified", nullable = false)
    @ColumnDefault("false")
    private Boolean isPhoneVerified = false;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "role_id")
    private Role role;

    @Column(name = "status", nullable = false)
    private String status;

    @Column(name = "reputation_points", nullable = false)
    private Integer reputationPoints;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "reputation_rank_id")
    private ReputationRank reputationRank;

    @Column(name = "created_at", nullable = false)
    private java.time.LocalDateTime createdAt;

    @Column(name = "updated_at", nullable = false)
    private java.time.LocalDateTime updatedAt;

    @Column(name = "last_login_at")
    private java.time.LocalDateTime lastLoginAt;

    @PrePersist
    protected void onCreate() {
        if (createdAt == null) {
            createdAt = java.time.LocalDateTime.now();
        }
        if (updatedAt == null) {
            updatedAt = java.time.LocalDateTime.now();
        }
        if (status == null) {
            status = "PENDING_VERIFICATION";
        }
        if (reputationPoints == null) {
            reputationPoints = 0;
        }
        if (isPhoneVerified == null) {
            isPhoneVerified = false;
        }
    }

    @PreUpdate
    protected void onUpdate() {
        updatedAt = java.time.LocalDateTime.now();
    }
}
