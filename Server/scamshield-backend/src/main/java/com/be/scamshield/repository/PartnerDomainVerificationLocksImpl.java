package com.be.scamshield.repository;

import com.be.scamshield.entity.PartnerDomainVerification;
import com.be.scamshield.entity.PartnerProfile;
import jakarta.persistence.EntityManager;
import jakarta.persistence.LockModeType;
import lombok.RequiredArgsConstructor;
import java.util.Optional;

/** Refresh also defeats a stale first-level cache when OpenEntityManagerInView spans DNS I/O. */
@RequiredArgsConstructor
public class PartnerDomainVerificationLocksImpl implements PartnerDomainVerificationLocks {
    private final EntityManager entityManager;

    @Override
    public Optional<PartnerDomainVerification> findLocked(Long id) {
        return lockFresh(PartnerDomainVerification.class, id);
    }

    @Override
    public Optional<PartnerProfile> findProfileLocked(Long id) {
        return lockFresh(PartnerProfile.class, id);
    }

    private <T> Optional<T> lockFresh(Class<T> type, Long id) {
        T entity = entityManager.find(type, id, LockModeType.PESSIMISTIC_WRITE);
        if (entity != null) entityManager.refresh(entity, LockModeType.PESSIMISTIC_WRITE);
        return Optional.ofNullable(entity);
    }
}
