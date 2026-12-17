package com.be.scamshield.serviceImpl;

import lombok.extern.slf4j.Slf4j;
import com.be.scamshield.repository.ProtectionRepository;
import com.be.scamshield.service.IProtectionService;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.PageRequest;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

@Slf4j
@Component
@RequiredArgsConstructor
public class ProtectionCleanup {
    private final ProtectionRepository entries;
    private final IProtectionService service;

    @Scheduled(fixedDelay = 60000)
    public void clean() {
        for (Long owner : entries.expiredOwners(System.currentTimeMillis(), PageRequest.of(0,100))) {
            try {
                service.expire(owner);
            } catch (RuntimeException ex) {
                log.warn("Protection cleanup failed: {}", ex.getClass().getSimpleName());
            }
        }
    }
}
