package com.be.scamshield.serviceImpl;

import com.be.scamshield.constant.AbuseFlagStatus;
import com.be.scamshield.constant.AbuseFlagType;
import com.be.scamshield.constant.IndicatorType;
import com.be.scamshield.constant.ReportStatus;
import com.be.scamshield.dto.response.ModeratorAbuseSuspectResponse;
import com.be.scamshield.entity.AbuseFlag;
import com.be.scamshield.entity.Indicator;
import com.be.scamshield.entity.ModerationAction;
import com.be.scamshield.entity.Report;
import com.be.scamshield.entity.User;
import com.be.scamshield.repository.AbuseFlagRepository;
import com.be.scamshield.repository.ModerationActionRepository;
import com.be.scamshield.repository.ReportRepository;
import com.be.scamshield.repository.ReportRepository.AbuseSuspectAggregate;
import com.be.scamshield.repository.WhitelistEntryRepository;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.time.Clock;
import java.time.Instant;
import java.time.LocalDateTime;
import java.time.ZoneOffset;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class ModeratorAbuseSuspectServiceImplTest {

    @Mock
    private ReportRepository reportRepository;
    @Mock
    private AbuseFlagRepository abuseFlagRepository;
    @Mock
    private ModerationActionRepository moderationActionRepository;
    @Mock
    private WhitelistEntryRepository whitelistEntryRepository;

    private final Clock clock = Clock.fixed(Instant.parse("2026-12-04T04:00:00Z"), ZoneOffset.UTC);

    @Test
    void getSuspectsFiltersByTabAndComputesRejectionRateAndSuggestedFlag() {
        ModeratorAbuseSuspectServiceImpl service = new ModeratorAbuseSuspectServiceImpl(
                reportRepository, abuseFlagRepository, moderationActionRepository, whitelistEntryRepository, clock
        );

        AbuseSuspectAggregate user1 = mockAggregate(10L, "Nguyễn Văn A", "a@test.com", 1L, 3L, 3L, 2L, 3L);
        AbuseSuspectAggregate user2 = mockAggregate(20L, "Trần Văn B", "b@test.com", 4L, 4L, 0L, 0L, 4L);

        when(reportRepository.findAbuseSuspectAggregates(any(), any(), eq(3L), eq(5L), eq(2L), eq(50.0d)))
                .thenReturn(List.of(user1, user2));

        User u1 = User.builder().id(10L).fullName("Nguyễn Văn A").build();
        User u2 = User.builder().id(20L).fullName("Trần Văn B").build();

        AbuseFlag pendingFlag = AbuseFlag.builder()
                .id(7L)
                .user(u2)
                .status(AbuseFlagStatus.PENDING.name())
                .build();
        when(abuseFlagRepository.findByUserIdInOrderByCreatedAtDescIdDesc(List.of(10L, 20L)))
                .thenReturn(List.of(pendingFlag));

        Indicator ind = Indicator.builder().id(99L).type(IndicatorType.PHONE).displayValue("0912345678").build();
        Report r1 = Report.builder().id(101L).reporterUser(u1).indicator(ind).status(ReportStatus.REJECTED).createdAt(LocalDateTime.now(clock)).build();
        when(reportRepository.findByReporterUserIdInOrderByCreatedAtDescIdDesc(List.of(10L, 20L)))
                .thenReturn(List.of(r1));
        when(moderationActionRepository.findByReportIdInOrderByCreatedAtDescIdDesc(List.of(101L)))
                .thenReturn(List.of(ModerationAction.builder().id(1L).report(r1).action("REJECT").reason("Thiếu bằng chứng").build()));
        when(whitelistEntryRepository.findVerifiedForCheck(any(), any(), any())).thenReturn(List.of());

        List<ModeratorAbuseSuspectResponse> pending = service.getSuspects("PENDING", null);
        assertThat(pending).hasSize(1);
        ModeratorAbuseSuspectResponse suspect = pending.getFirst();
        assertThat(suspect.getUserId()).isEqualTo(10L);
        assertThat(suspect.getRejectedRate()).isEqualTo(67);
        assertThat(suspect.getSuggestedFlagType()).isEqualTo(AbuseFlagType.REPEATED_UNFOUNDED_REPORTING.name());
        assertThat(suspect.isEscalated()).isFalse();
        assertThat(suspect.getRelatedReports()).hasSize(1);
        assertThat(suspect.getRelatedReports().getFirst().getModerationReason()).isEqualTo("Thiếu bằng chứng");

        List<ModeratorAbuseSuspectResponse> escalated = service.getSuspects("ESCALATED", null);
        assertThat(escalated).hasSize(1);
        assertThat(escalated.getFirst().getUserId()).isEqualTo(20L);
        assertThat(escalated.getFirst().isEscalated()).isTrue();
        assertThat(escalated.getFirst().getLatestEscalationCode()).isEqualTo("ESC-0007");
    }

    private AbuseSuspectAggregate mockAggregate(
            Long userId, String fullName, String email,
            long reports24h, long total, long reviewed, long rejected, long distinctTargets) {
        LocalDateTime now = LocalDateTime.now(clock);
        return new AbuseSuspectAggregate() {
            @Override public Long getUserId() { return userId; }
            @Override public String getFullName() { return fullName; }
            @Override public String getEmail() { return email; }
            @Override public String getUserStatus() { return "ACTIVE"; }
            @Override public Integer getReputationPoints() { return 10; }
            @Override public LocalDateTime getJoinedAt() { return now.minusDays(10); }
            @Override public long getReports24h() { return reports24h; }
            @Override public long getReports7d() { return total; }
            @Override public long getTotalReports() { return total; }
            @Override public long getReviewedReports() { return reviewed; }
            @Override public long getRejectedReports() { return rejected; }
            @Override public long getDistinctTargets() { return distinctTargets; }
            @Override public LocalDateTime getLatestReportAt() { return now; }
        };
    }
}
