package com.be.scamshield.serviceImpl;

import com.be.scamshield.dto.admin.AdminAuditLogResponse;
import com.be.scamshield.dto.request.AdminAuditLogFilterRequest;
import com.be.scamshield.entity.AuditLog;
import com.be.scamshield.repository.AuditLogRepository;
import com.be.scamshield.support.PostgresIntegrationTest;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.data.jpa.test.autoconfigure.DataJpaTest;
import org.springframework.context.annotation.Import;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.ZoneOffset;

import static org.assertj.core.api.Assertions.assertThat;

@DataJpaTest(showSql = false)
@Import(AdminAuditLogService.class)
class AdminAuditLogServiceTest extends PostgresIntegrationTest {

    private static final LocalDateTime WHEN = LocalDateTime.of(2026, 12, 2, 23, 59);

    @Autowired AuditLogRepository repository;
    @Autowired AdminAuditLogService service;

    @Test
    void combinesFiltersAndPaginatesByTimeThenId() {
        Long first = append("DISPUTE", 41L, "DISPUTE_RETRACT", "OWNERSHIP_VERIFIED", "Hồ sơ 100%_A", WHEN);
        Long newest = append("DISPUTE", 41L, "DISPUTE_RETRACT", "OWNERSHIP_VERIFIED", "Hồ sơ 100%_A lần hai", WHEN);
        append("DISPUTE", 42L, "DISPUTE_RETRACT", "OWNERSHIP_VERIFIED", "Hồ sơ 100%_A", WHEN);
        append("CONFIRMED_INDICATOR", 41L, "DISPUTE_RETRACT", "OWNERSHIP_VERIFIED", "Hồ sơ 100%_A", WHEN);
        append("DISPUTE", 41L, "DISPUTE_UPHOLD", "OWNERSHIP_VERIFIED", "Hồ sơ 100%_A", WHEN);
        append("DISPUTE", 41L, "DISPUTE_RETRACT", null, "Hồ sơ 100%_A", WHEN);
        append("DISPUTE", 41L, "DISPUTE_RETRACT", "OWNERSHIP_VERIFIED", "Hồ sơ 100xxA", WHEN);
        append("DISPUTE", 41L, "DISPUTE_RETRACT", "OWNERSHIP_VERIFIED", "Hồ sơ 100%_A",
                WHEN.toLocalDate().plusDays(1).atStartOfDay());

        var filter = new AdminAuditLogFilterRequest();
        filter.setEntityType(" dispute ");
        filter.setEntityId(41L);
        filter.setAction("dispute_retract");
        filter.setReasonCode("ownership_verified");
        filter.setKeyword("100%_a");
        filter.setStartDate(WHEN.toLocalDate());
        filter.setEndDate(WHEN.toLocalDate());
        filter.setSize(1);

        var page = service.list(filter);
        assertThat(page.getTotalItems()).isEqualTo(2);
        assertThat(page.getTotalPages()).isEqualTo(2);
        assertThat(page.isHasNext()).isTrue();
        assertThat(page.getData()).extracting(AdminAuditLogResponse::id).containsExactly(newest);
        assertThat(page.getData().getFirst().actorUserId()).isNull();
        assertThat(page.getData().getFirst().createdAt().getOffset()).isEqualTo(ZoneOffset.ofHours(7));

        filter.setPage(1);
        assertThat(service.list(filter).getData()).extracting(AdminAuditLogResponse::id).containsExactly(first);
    }

    @Test
    void includesLegacyEntriesAndReturnsEmptyPageForNoMatch() {
        Long id = append("ABUSE_FLAG", 77L, "CREATE_ABUSE_ESCALATION", null, "Chuyển hồ sơ xem xét", WHEN);
        var filter = new AdminAuditLogFilterRequest();
        assertThat(service.list(filter).getData()).singleElement().satisfies(entry -> {
            assertThat(entry.id()).isEqualTo(id);
            assertThat(entry.reasonCode()).isNull();
        });

        filter.setStartDate(LocalDate.of(2026, 12, 3));
        assertThat(service.list(filter).getTotalItems()).isZero();
    }

    private Long append(String entity, Long id, String action, String code, String reason, LocalDateTime when) {
        var entry = AuditLog.builder().entityType(entity).entityId(id).action(action)
                .reasonCode(code).reason(reason).createdAt(when).build();
        repository.append(entry);
        return entry.getId();
    }
}
