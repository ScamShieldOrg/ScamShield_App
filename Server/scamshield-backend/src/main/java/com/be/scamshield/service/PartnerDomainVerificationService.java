package com.be.scamshield.service;

import com.be.scamshield.dto.request.DomainRecoveryRequest;
import com.be.scamshield.dto.response.DomainVerificationResponse;

public interface PartnerDomainVerificationService {
    /** Called only inside the transaction creating a new registration. Never reissue from a draft/status lookup. */
    String createForRegistration(Long profileId);
    DomainVerificationResponse current(String session);
    DomainVerificationResponse challenge(String session, String csrf);
    DomainVerificationResponse check(String session, String csrf);
    void requestRecovery(DomainRecoveryRequest request);
    String recover(DomainRecoveryRequest request);
    DomainVerificationResponse evidence(Long profileId);
    void processSafeBrowsing();
    void requireReviewable(Long profileId);
}
