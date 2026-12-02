package com.be.scamshield.serviceImpl;

import com.be.scamshield.dto.request.AdminAuditLogFilterRequest;
import com.be.scamshield.entity.AuditLog;
import com.be.scamshield.entity.User;
import com.be.scamshield.repository.AuditLogRepository;
import org.junit.jupiter.api.Test;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;

import java.time.LocalDateTime;
import java.time.ZoneOffset;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

class AdminAuditLogProjectionTest {

    @Test
    void projectsActorAndReasonWithoutChangingPageMetadata() {
        var repository = mock(AuditLogRepository.class);
        var service = new AdminAuditLogService(repository);
        var filter = new AdminAuditLogFilterRequest();
        filter.setPage(1);
        filter.setSize(5);
        var pageable = PageRequest.of(1, 5, Sort.by(Sort.Direction.DESC, "createdAt", "id"));
        var audit = AuditLog.builder().id(7L).actorUser(User.builder().id(2L).fullName("Kiểm duyệt viên").build())
                .action("DISPUTE_RETRACT").entityType("DISPUTE").entityId(41L)
                .previousValue("PENDING").newValue("APPROVED").reasonCode("OWNERSHIP_VERIFIED")
                .reason("Bằng chứng xác thực").createdAt(LocalDateTime.of(2026, 12, 2, 13, 0)).build();
        when(repository.findAll(any(), eq(pageable))).thenReturn(new PageImpl<>(List.of(audit), pageable, 6));

        var result = service.list(filter);
        assertThat(result.getCurrentPage()).isEqualTo(1);
        assertThat(result.getPageSize()).isEqualTo(5);
        assertThat(result.getTotalItems()).isEqualTo(6);
        assertThat(result.isHasPrevious()).isTrue();
        assertThat(result.getData()).singleElement().satisfies(entry -> {
            assertThat(entry.actorUserId()).isEqualTo(2L);
            assertThat(entry.actorName()).isEqualTo("Kiểm duyệt viên");
            assertThat(entry.reasonCode()).isEqualTo("OWNERSHIP_VERIFIED");
            assertThat(entry.createdAt().getOffset()).isEqualTo(ZoneOffset.ofHours(7));
        });
    }
}
