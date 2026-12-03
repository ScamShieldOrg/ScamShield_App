package com.be.scamshield.service;

public interface PartnerRegistrationExpiryService {
    void processExpiredRegistrations();
    void cleanupStorage();
}
