package com.be.scamshield.repository;

import com.be.scamshield.entity.AuditLog;
import com.be.scamshield.support.PostgresIntegrationTest;
import jakarta.persistence.EntityManager;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.data.jpa.test.autoconfigure.DataJpaTest;
import org.springframework.dao.InvalidDataAccessApiUsageException;
import org.springframework.test.util.ReflectionTestUtils;

import java.time.LocalDateTime;
import java.util.Arrays;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

@DataJpaTest(showSql = false)
class AuditLogImmutabilityTest extends PostgresIntegrationTest {

    @Autowired AuditLogRepository repository;
    @Autowired EntityManager entityManager;

    @Test
    void updatingManagedEntryDoesNotChangePersistedReason() {
        AuditLog entry = appendEntry();
        ReflectionTestUtils.setField(entry, "reason", "Lý do bị sửa");
        entityManager.flush();
        entityManager.clear();

        assertThat(entityManager.find(AuditLog.class, entry.getId()).getReason()).isEqualTo("Lý do gốc");
    }

    @Test
    void removingManagedEntryIsRejected() {
        AuditLog entry = appendEntry();
        assertThatThrownBy(() -> entityManager.remove(entry))
                .isInstanceOf(IllegalStateException.class)
                .hasMessageContaining("append-only");
    }

    @Test
    void appendRejectsExistingEntriesAndRepositoryExposesNoMutationMethods() {
        AuditLog entry = appendEntry();
        assertThatThrownBy(() -> repository.append(entry))
                .isInstanceOf(InvalidDataAccessApiUsageException.class)
                .hasRootCauseInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining("Only new audit log entries can be appended");
        assertThat(Arrays.stream(AuditLogRepository.class.getMethods()))
                .noneMatch(method -> method.getName().matches("^(save|delete|update|remove).*"));
    }

    private AuditLog appendEntry() {
        AuditLog entry = AuditLog.builder().action("DISPUTE_RETRACT").entityType("DISPUTE")
                .entityId(41L).reason("Lý do gốc").createdAt(LocalDateTime.of(2026, 12, 2, 9, 0)).build();
        repository.append(entry);
        entityManager.flush();
        assertThat(entry.getId()).isNotNull();
        return entry;
    }
}
