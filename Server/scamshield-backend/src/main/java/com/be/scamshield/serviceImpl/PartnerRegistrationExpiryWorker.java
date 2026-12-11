package com.be.scamshield.serviceImpl;

import com.be.scamshield.service.PartnerRegistrationExpiryService;
import lombok.RequiredArgsConstructor;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

@Component
@RequiredArgsConstructor
@ConditionalOnProperty(name = "PARTNER_EXPIRY_ENABLED", havingValue = "true")
public class PartnerRegistrationExpiryWorker {
    private final PartnerRegistrationExpiryService service;

    @Scheduled(fixedDelayString = "${PARTNER_EXPIRY_INTERVAL_MS:60000}")
    public void expire() {
        service.processExpiredRegistrations();
    }

    @Scheduled(fixedDelayString = "${PARTNER_EXPIRY_STORAGE_INTERVAL_MS:60000}")
    public void cleanupStorage() {
        service.cleanupStorage();
    }
}
