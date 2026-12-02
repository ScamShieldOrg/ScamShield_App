package com.be.scamshield.repository;

import com.be.scamshield.entity.AuditLog;
import jakarta.persistence.EntityManager;
import lombok.RequiredArgsConstructor;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

@RequiredArgsConstructor
class AuditLogAppenderImpl implements AuditLogAppender {

    private final EntityManager entityManager;

    @Override
    @Transactional(propagation = Propagation.MANDATORY)
    public void append(AuditLog entry) {
        if (entry.getId() != null) {
            throw new IllegalArgumentException("Only new audit log entries can be appended");
        }
        entityManager.persist(entry);
    }
}
