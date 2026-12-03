package com.be.scamshield.repository;

import com.be.scamshield.entity.PartnerDomainVerification;
import org.springframework.data.jpa.repository.*;
import org.springframework.data.repository.query.Param;
import org.springframework.data.domain.Pageable;
import java.time.LocalDateTime;
import java.util.*;

public interface PartnerDomainVerificationRepository extends JpaRepository<PartnerDomainVerification, Long>, PartnerDomainVerificationLocks {
    @Query("select v.profileId from PartnerDomainVerification v where v.sessionHash = :hash")
    Optional<Long> findProfileIdBySessionHash(@Param("hash") String hash);

    @Query("""
        select v.profileId from PartnerDomainVerification v where v.verifiedAt is not null
        and ((v.safeBrowsingStatus = 'QUEUED' and v.nextAttemptAt <= :now)
        or (v.safeBrowsingStatus = 'RUNNING' and v.workerStartedAt < :stale)) order by v.profileId
        """)
    List<Long> findWork(@Param("now") LocalDateTime now, @Param("stale") LocalDateTime stale, Pageable pageable);
}
