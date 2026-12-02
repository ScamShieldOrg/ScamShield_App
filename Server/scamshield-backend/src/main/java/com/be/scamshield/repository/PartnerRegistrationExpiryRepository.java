package com.be.scamshield.repository;

import com.be.scamshield.entity.PartnerRegistrationExpiry;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.*;
import org.springframework.data.repository.query.Param;
import org.springframework.data.domain.Pageable;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;

public interface PartnerRegistrationExpiryRepository extends JpaRepository<PartnerRegistrationExpiry, Long> {
    @Query("""
        select v.profileId from PartnerDomainVerification v
        join PartnerProfile p on p.id = v.profileId
        left join PartnerRegistrationExpiry e on e.profileId = v.profileId
        where p.verificationStatus = com.be.scamshield.constant.PartnerVerificationStatus.PENDING
        and v.verifiedAt is null and v.expiresAt <= :now
        and e.deletedAt is null and (e.retryAt is null or e.retryAt <= :now)
        and (e.leaseUntil is null or e.leaseUntil <= :now)
        order by coalesce(e.retryAt, v.expiresAt), v.profileId
        """)
    List<Long> findCandidates(@Param("now") LocalDateTime now, Pageable pageable);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select e from PartnerRegistrationExpiry e where e.profileId = :id")
    Optional<PartnerRegistrationExpiry> findLocked(@Param("id") Long id);

    @Query("""
        select e.profileId from PartnerRegistrationExpiry e where e.deletedAt is not null
        and e.storageKeys is not empty and (e.retryAt is null or e.retryAt <= :now)
        and (e.leaseUntil is null or e.leaseUntil <= :now)
        order by e.retryAt, e.profileId
        """)
    List<Long> findStorageWork(@Param("now") LocalDateTime now, Pageable pageable);

    // Pending registration accounts must have no business data. Never cascade-delete these references.
    @Query(value = """
        SELECT EXISTS (
            SELECT 1 FROM abuse_flags WHERE user_id = :userId
            UNION ALL
            SELECT 1 FROM abuse_flags WHERE created_by_user_id = :userId
            UNION ALL
            SELECT 1 FROM audit_logs WHERE actor_user_id = :userId
            UNION ALL
            SELECT 1 FROM check_requests WHERE user_id = :userId
            UNION ALL
            SELECT 1 FROM confirmed_indicators WHERE impersonated_partner_id = :profileId
            UNION ALL
            SELECT 1 FROM confirmed_indicators WHERE confirmed_by = :userId
            UNION ALL
            SELECT 1 FROM confirmed_indicators WHERE partner_reviewed_by = :userId
            UNION ALL
            SELECT 1 FROM disputes WHERE submitted_by_user_id = :userId
            UNION ALL
            SELECT 1 FROM disputes WHERE assigned_to = :userId
            UNION ALL
            SELECT 1 FROM disputes WHERE resolved_by = :userId
            UNION ALL
            SELECT 1 FROM education_articles WHERE created_by = :userId
            UNION ALL
            SELECT 1 FROM moderation_actions WHERE moderator_user_id = :userId
            UNION ALL
            SELECT 1 FROM monthly_rewards WHERE user_id = :userId
            UNION ALL
            SELECT 1 FROM notifications WHERE user_id = :userId
            UNION ALL
            SELECT 1 FROM official_scam_warnings WHERE published_by = :userId
            UNION ALL
            SELECT 1 FROM partner_official_alerts WHERE partner_id = :profileId
            UNION ALL
            SELECT 1 FROM partner_official_alerts WHERE reviewed_by = :userId
            UNION ALL
            SELECT 1 FROM partner_profiles WHERE verified_by = :userId
            UNION ALL
            SELECT 1 FROM refresh_tokens WHERE user_id = :userId
            UNION ALL
            SELECT 1 FROM reports WHERE reporter_user_id = :userId
            UNION ALL
            SELECT 1 FROM reports WHERE assigned_moderator_id = :userId
            UNION ALL
            SELECT 1 FROM reputation_transactions WHERE user_id = :userId
            UNION ALL
            SELECT 1 FROM rule_definitions WHERE created_by = :userId
            UNION ALL
            SELECT 1 FROM user_alert_subscriptions WHERE user_id = :userId
            UNION ALL
            SELECT 1 FROM whitelist_entries WHERE partner_id = :profileId
            UNION ALL
            SELECT 1 FROM whitelist_entries WHERE verified_by = :userId
        )
        """, nativeQuery = true)
    boolean hasBusinessReferences(@Param("profileId") Long profileId, @Param("userId") Long userId);
}
