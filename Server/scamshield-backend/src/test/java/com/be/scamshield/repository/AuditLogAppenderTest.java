package com.be.scamshield.repository;

import com.be.scamshield.entity.AuditLog;
import jakarta.persistence.EntityManager;
import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;

class AuditLogAppenderTest {

    private final EntityManager entityManager = mock(EntityManager.class);
    private final AuditLogAppender appender = new AuditLogAppenderImpl(entityManager);

    @Test
    void appendOnlyPersistsNewEntries() {
        var entry = AuditLog.builder().action("DISPUTE_RETRACT").build();
        appender.append(entry);
        verify(entityManager).persist(entry);
    }

    @Test
    void appendRejectsAnyEntryWithAnExistingIdentity() {
        var existing = AuditLog.builder().id(7L).action("DISPUTE_RETRACT").build();
        assertThatThrownBy(() -> appender.append(existing))
                .isInstanceOf(IllegalArgumentException.class);
        verifyNoInteractions(entityManager);
    }
}
