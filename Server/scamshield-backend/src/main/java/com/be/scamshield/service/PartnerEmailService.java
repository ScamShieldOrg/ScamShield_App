package com.be.scamshield.service;

public interface PartnerEmailService {
    void sendPassword(Long partnerId, String email, String link, String tokenHash);
    void sendDomainExpiryRejection(Long partnerId, String email, String partnerName, String idempotencyKey);
    void sendRejection(Long partnerId, String email, String partnerName, String reason);
}
