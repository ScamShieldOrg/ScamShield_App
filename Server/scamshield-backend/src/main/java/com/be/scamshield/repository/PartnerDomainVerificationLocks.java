package com.be.scamshield.repository;

import com.be.scamshield.entity.PartnerDomainVerification;
import com.be.scamshield.entity.PartnerProfile;
import java.util.Optional;

public interface PartnerDomainVerificationLocks {
    Optional<PartnerDomainVerification> findLocked(Long id);
    Optional<PartnerProfile> findProfileLocked(Long id);
}
