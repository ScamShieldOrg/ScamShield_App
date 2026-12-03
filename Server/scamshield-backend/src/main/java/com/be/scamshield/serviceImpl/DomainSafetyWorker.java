package com.be.scamshield.serviceImpl;

import com.be.scamshield.service.PartnerDomainVerificationService;
import lombok.RequiredArgsConstructor;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

@Component @RequiredArgsConstructor
public class DomainSafetyWorker {
    private final PartnerDomainVerificationService service;
    @Scheduled(fixedDelayString = "${DOMAIN_SAFETY_INTERVAL_MS:10000}")
    public void process() { service.processSafeBrowsing(); }
}
