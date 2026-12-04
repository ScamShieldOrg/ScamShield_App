package com.be.scamshield.serviceImpl;

import com.be.scamshield.constant.AuditLogActionGroup;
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
    void groupsIndicatorRetractionWithReportAndDisputeApprovalsBeforePagination() {
        Long reportApproval = append("REPORT", "MODERATION_APPROVE", "APPROVED");
        Long disputeApproval = append("DISPUTE", "DISPUTE_RETRACT", "APPROVED");
        Long legacyRejection = append("DISPUTE", "DISPUTE_VERDICT", "REJECTED");
        Long reportRejection = append("REPORT", "MODERATION_REJECT", "REJECTED");
        Long reportMerge = append("REPORT", "MODERATION_MERGE", "MERGED");
        Long indicatorRetraction = append("CONFIRMED_INDICATOR", "MODERATION_RETRACT", "RETRACTED");
        Long legacyWithoutVerdict = append("DISPUTE", "DISPUTE_VERDICT", null);

        var filter = new AdminAuditLogFilterRequest();
        filter.setActionGroup(AuditLogActionGroup.APPROVED);
        filter.setSize(1);
        var firstPage = service.list(filter);
        assertThat(firstPage.getTotalItems()).isEqualTo(3);
        assertThat(firstPage.getData()).singleElement().satisfies(entry -> {
            assertThat(entry.id()).isEqualTo(indicatorRetraction);
            assertThat(entry.actionGroup()).isEqualTo(AuditLogActionGroup.APPROVED);
        });
        filter.setPage(1);
        assertThat(service.list(filter).getData()).extracting(AdminAuditLogResponse::id).containsExactly(disputeApproval);
        filter.setPage(2);
        assertThat(service.list(filter).getData()).extracting(AdminAuditLogResponse::id).containsExactly(reportApproval);

        filter.setPage(0);
        filter.setSize(10);
        filter.setActionGroup(AuditLogActionGroup.REJECTED);
        assertThat(service.list(filter).getData()).extracting(AdminAuditLogResponse::id)
                .containsExactly(reportRejection, legacyRejection);

        filter.setActionGroup(AuditLogActionGroup.OTHER);
        assertThat(service.list(filter).getData()).extracting(AdminAuditLogResponse::id)
                .containsExactly(legacyWithoutVerdict, reportMerge);
    }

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

    private Long append(String entity, String action, String newValue) {
        var entry = AuditLog.builder().entityType(entity).entityId(41L).action(action)
                .newValue(newValue).reason("Lý do kiểm duyệt").createdAt(WHEN).build();
        repository.append(entry);
        return entry.getId();
    }
}
