package com.be.scamshield.serviceImpl;

import com.be.scamshield.constant.CommunitySignalBlacklistStatus;
import com.be.scamshield.constant.IndicatorType;
import com.be.scamshield.constant.RagSyncStatus;
import com.be.scamshield.constant.ReportStatus;
import com.be.scamshield.constant.WhitelistVerificationStatus;
import com.be.scamshield.dto.admin.AdminCommunitySignalActionResponse;
import com.be.scamshield.dto.request.AdminCommunitySignalActionRequest;
import com.be.scamshield.entity.AuditLog;
import com.be.scamshield.entity.CommunitySignal;
import com.be.scamshield.entity.Indicator;
import com.be.scamshield.entity.Report;
import com.be.scamshield.entity.ScamCategory;
import com.be.scamshield.entity.User;
import com.be.scamshield.external.CommunityRagIngestClient;
import com.be.scamshield.external.CommunityRagIngestClient.IngestPayload;
import com.be.scamshield.external.CommunityRagIngestClient.IngestResult;
import com.be.scamshield.repository.AuditLogRepository;
import com.be.scamshield.repository.CommunitySignalRepository;
import com.be.scamshield.repository.ConfirmedIndicatorRepository;
import com.be.scamshield.repository.IndicatorRepository;
import com.be.scamshield.repository.ReportRepository;
import com.be.scamshield.repository.ScamCategorieRepository;
import com.be.scamshield.repository.UserRepository;
import com.be.scamshield.repository.WhitelistEntryRepository;
import com.be.scamshield.service.ICommunitySignalService.CleanedSignalInput;
import com.be.scamshield.service.ICommunitySignalService.UpsertSummary;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.time.Clock;
import java.time.Instant;
import java.time.LocalDateTime;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class CommunitySignalServiceImplTest {

    @Mock CommunitySignalRepository communitySignalRepository;
    @Mock IndicatorRepository indicatorRepository;
    @Mock ConfirmedIndicatorRepository confirmedIndicatorRepository;
    @Mock WhitelistEntryRepository whitelistEntryRepository;
    @Mock ReportRepository reportRepository;
    @Mock ScamCategorieRepository scamCategoryRepository;
    @Mock UserRepository userRepository;
    @Mock AuditLogRepository auditLogRepository;
    @Mock CommunityRagIngestClient communityRagIngestClient;

    private CommunitySignalServiceImpl service;
    private Clock fixedClock;
    private User admin;

    @BeforeEach
    void setUp() {
        fixedClock = Clock.fixed(Instant.parse("2026-12-15T10:00:00Z"), ZoneOffset.UTC);
        service = new CommunitySignalServiceImpl(
                communitySignalRepository,
                indicatorRepository,
                confirmedIndicatorRepository,
                whitelistEntryRepository,
                reportRepository,
                scamCategoryRepository,
                userRepository,
                auditLogRepository,
                communityRagIngestClient,
                fixedClock
        );
        admin = User.builder().id(1L).fullName("Admin").email("admin@scamshield.vn").build();
    }

    @Test
    void upsertRejectsOfficialHotlineAndWhitelistedIndicatorWhileSavingValidSignal() {
        Indicator whitelistedInd = Indicator.builder()
                .id(10L).type(IndicatorType.PHONE).normalizedValue("0901112222").build();

        when(indicatorRepository.findFirstByTypeAndNormalizedValueOrderByIdAsc(IndicatorType.PHONE, "0901112222"))
                .thenReturn(Optional.of(whitelistedInd));
        when(whitelistEntryRepository.existsByIndicatorIdAndVerificationStatus(10L, WhitelistVerificationStatus.VERIFIED))
                .thenReturn(true);

        when(indicatorRepository.findFirstByTypeAndNormalizedValueOrderByIdAsc(IndicatorType.PHONE, "0987654321"))
                .thenReturn(Optional.empty());
        when(communitySignalRepository.findByIndicatorTypeAndNormalizedValue(IndicatorType.PHONE, "0987654321"))
                .thenReturn(Optional.empty());
        when(scamCategoryRepository.findByCode("GIA_DANH_NGAN_HANG"))
                .thenReturn(Optional.of(ScamCategory.builder().id(2L).code("GIA_DANH_NGAN_HANG").name("Mạo danh ngân hàng").build()));
        when(communitySignalRepository.save(any(CommunitySignal.class)))
                .thenAnswer(inv -> inv.getArgument(0));

        List<CleanedSignalInput> records = List.of(
                new CleanedSignalInput("PHONE", "1900545413", "1900 545413", "GIA_DANH_NGAN_HANG",
                        "SAFE", "OFFICIAL_HOTLINE", "NEW", "2026-12-10", 0,
                        List.of("facebook"), List.of("post"), List.of("https://fb.com/1"), "Tổng đài VCB"),
                new CleanedSignalInput("PHONE", "0901112222", "0901.112.222", "GIA_DANH_NGAN_HANG",
                        "SCAM", "SCAMMER_CANDIDATE", "NEW", "2026-12-10", 85,
                        List.of("facebook"), List.of("post"), List.of("https://fb.com/2"), "Số nằm trong whitelist"),
                new CleanedSignalInput("PHONE", "0987654321", "0987.654.321", "GIA_DANH_NGAN_HANG",
                        "SCAM", "SCAMMER_CANDIDATE", "NEW", "2026-12-10", 82,
                        List.of("facebook"), List.of("post", "comment"), List.of("https://fb.com/3"), "Giả danh nhân viên ngân hàng đòi OTP")
        );

        UpsertSummary summary = service.upsertFromCleanedRecords(records, true);

        assertThat(summary.insertedCount()).isEqualTo(1);
        assertThat(summary.updatedCount()).isZero();
        assertThat(summary.skippedCount()).isEqualTo(2);

        ArgumentCaptor<CommunitySignal> savedCaptor = ArgumentCaptor.forClass(CommunitySignal.class);
        verify(communitySignalRepository).save(savedCaptor.capture());
        CommunitySignal saved = savedCaptor.getValue();
        assertThat(saved.getNormalizedValue()).isEqualTo("0987654321");
        assertThat(saved.getBlacklistStatus()).isEqualTo(CommunitySignalBlacklistStatus.UNVERIFIED);
        assertThat(saved.getRagSyncStatus()).isEqualTo(RagSyncStatus.NOT_SYNCED);
        assertThat(saved.getSourceName()).isEqualTo("facebook");
    }

    @Test
    void promoteToModerationQueueCreatesPendingReportAndAppendsAuditLog() {
        CommunitySignal signal = CommunitySignal.builder()
                .id(50L)
                .indicatorType(IndicatorType.PHONE)
                .normalizedValue("0987654321")
                .displayValue("0987.654.321")
                .categoryCode("GIA_DANH_NGAN_HANG")
                .sourceName("facebook")
                .sourceUrl("https://facebook.com/groups/scam/posts/123")
                .evidenceSummary("Giả danh ngân hàng gọi yêu cầu đọc mã OTP")
                .riskScore(85)
                .blacklistStatus(CommunitySignalBlacklistStatus.UNVERIFIED)
                .ragSyncStatus(RagSyncStatus.NOT_SYNCED)
                .createdAt(LocalDateTime.now(fixedClock))
                .updatedAt(LocalDateTime.now(fixedClock))
                .build();

        Indicator savedIndicator = Indicator.builder()
                .id(100L).type(IndicatorType.PHONE).normalizedValue("0987654321").build();

        when(userRepository.findById(1L)).thenReturn(Optional.of(admin));
        when(communitySignalRepository.findById(50L)).thenReturn(Optional.of(signal));
        when(indicatorRepository.findFirstByTypeAndNormalizedValueOrderByIdAsc(IndicatorType.PHONE, "0987654321"))
                .thenReturn(Optional.empty());
        when(indicatorRepository.save(any(Indicator.class))).thenReturn(savedIndicator);
        when(whitelistEntryRepository.existsByIndicatorIdAndVerificationStatus(100L, WhitelistVerificationStatus.VERIFIED))
                .thenReturn(false);
        when(confirmedIndicatorRepository.findByIndicatorId(100L)).thenReturn(Optional.empty());
        when(reportRepository.existsByIndicator_IdAndStatusIn(eq(100L), any())).thenReturn(false);
        when(reportRepository.save(any(Report.class))).thenAnswer(inv -> {
            Report r = inv.getArgument(0);
            r.setId(901L);
            return r;
        });
        when(communitySignalRepository.save(any(CommunitySignal.class))).thenAnswer(inv -> inv.getArgument(0));

        AdminCommunitySignalActionResponse response = service.promoteToModerationQueue(
                1L,
                AdminCommunitySignalActionRequest.builder().signalIds(List.of(50L)).build()
        );

        assertThat(response.getSucceeded()).isEqualTo(1);
        assertThat(response.getSkipped()).isZero();
        assertThat(response.getFailed()).isZero();
        assertThat(response.getItems().getFirst().getReportId()).isEqualTo(901L);
        assertThat(signal.getBlacklistStatus()).isEqualTo(CommunitySignalBlacklistStatus.QUEUED_REPORT);
        assertThat(signal.getLinkedReportId()).isEqualTo(901L);

        ArgumentCaptor<AuditLog> auditCaptor = ArgumentCaptor.forClass(AuditLog.class);
        verify(auditLogRepository).append(auditCaptor.capture());
        assertThat(auditCaptor.getValue().getAction()).isEqualTo("COMMUNITY_SIGNAL_PROMOTED");
        assertThat(auditCaptor.getValue().getNewValue()).isEqualTo(ReportStatus.PENDING.name());
    }

    @Test
    void syncToRagMasksPiiBeforeIngestingAndRecordsAuditLog() {
        CommunitySignal signal = CommunitySignal.builder()
                .id(77L)
                .indicatorType(IndicatorType.PHONE)
                .normalizedValue("0987654321")
                .categoryCode("GIA_DANH_NGAN_HANG")
                .sourceName("facebook")
                .sourceUrl("https://facebook.com/groups/scam/posts/777")
                .evidenceSummary("Đối tượng dùng số 0987.654.321 và email fake@scam.vn yêu cầu chuyển vào STK 1903847562819.")
                .riskScore(88)
                .ragSyncStatus(RagSyncStatus.NOT_SYNCED)
                .blacklistStatus(CommunitySignalBlacklistStatus.UNVERIFIED)
                .createdAt(LocalDateTime.now(fixedClock))
                .updatedAt(LocalDateTime.now(fixedClock))
                .build();

        when(userRepository.findById(1L)).thenReturn(Optional.of(admin));
        when(scamCategoryRepository.findAll()).thenReturn(List.of());
        when(communitySignalRepository.findById(77L)).thenReturn(Optional.of(signal));
        when(communityRagIngestClient.ingest(any(IngestPayload.class)))
                .thenReturn(IngestResult.ok("community-signal-77"));
        when(communitySignalRepository.save(any(CommunitySignal.class))).thenAnswer(inv -> inv.getArgument(0));

        AdminCommunitySignalActionResponse response = service.syncToRag(
                1L,
                AdminCommunitySignalActionRequest.builder().signalIds(List.of(77L)).build()
        );

        assertThat(response.getSucceeded()).isEqualTo(1);
        assertThat(response.getFailed()).isZero();
        assertThat(signal.getRagSyncStatus()).isEqualTo(RagSyncStatus.SYNCED);
        assertThat(signal.getRagSyncedAt()).isNotNull();

        ArgumentCaptor<IngestPayload> payloadCaptor = ArgumentCaptor.forClass(IngestPayload.class);
        verify(communityRagIngestClient).ingest(payloadCaptor.capture());
        String maskedText = payloadCaptor.getValue().maskedText();
        assertThat(maskedText)
                .contains("[PHONE]")
                .contains("[EMAIL]")
                .contains("[ACCOUNT]")
                .doesNotContain("0987.654.321")
                .doesNotContain("fake@scam.vn")
                .doesNotContain("1903847562819");
        assertThat(payloadCaptor.getValue().sourceUrl()).isNull();

        verify(auditLogRepository).append(any(AuditLog.class));
    }

    @Test
    void syncToRagMarksFailedWhenAiServiceUnreachable() {
        CommunitySignal signal = CommunitySignal.builder()
                .id(88L)
                .indicatorType(IndicatorType.URL)
                .normalizedValue("fake-bank.cc")
                .categoryCode("GIA_DANH_NGAN_HANG")
                .sourceName("tinnhiemmang")
                .evidenceSummary("Trang giả mạo ngân hàng")
                .riskScore(90)
                .ragSyncStatus(RagSyncStatus.NOT_SYNCED)
                .blacklistStatus(CommunitySignalBlacklistStatus.UNVERIFIED)
                .createdAt(LocalDateTime.now(fixedClock))
                .updatedAt(LocalDateTime.now(fixedClock))
                .build();

        when(userRepository.findById(1L)).thenReturn(Optional.of(admin));
        when(scamCategoryRepository.findAll()).thenReturn(List.of());
        when(communitySignalRepository.findById(88L)).thenReturn(Optional.of(signal));
        when(communityRagIngestClient.ingest(any(IngestPayload.class)))
                .thenReturn(IngestResult.failure("AI_UNREACHABLE", "Không thể kết nối tới AI Service"));
        when(communitySignalRepository.save(any(CommunitySignal.class))).thenAnswer(inv -> inv.getArgument(0));

        AdminCommunitySignalActionResponse response = service.syncToRag(
                1L,
                AdminCommunitySignalActionRequest.builder().signalIds(List.of(88L)).build()
        );

        assertThat(response.getSucceeded()).isZero();
        assertThat(response.getFailed()).isEqualTo(1);
        assertThat(signal.getRagSyncStatus()).isEqualTo(RagSyncStatus.FAILED);
        assertThat(signal.getRagLastError()).contains("AI Service");
    }

    @Test
    void getRecentPreviewsReflectsLiveConfirmedStatusAfterModeratorApproval() {
        CommunitySignal signal = CommunitySignal.builder()
                .id(15L)
                .indicatorType(IndicatorType.URL)
                .normalizedValue("evnspcs.com")
                .displayValue("evnspcs.com")
                .categoryCode("OTHER_SPAM")
                .sourceName("tinnhiemmang")
                .blacklistStatus(CommunitySignalBlacklistStatus.QUEUED_REPORT)
                .ragSyncStatus(RagSyncStatus.NOT_SYNCED)
                .createdAt(LocalDateTime.now(fixedClock))
                .updatedAt(LocalDateTime.now(fixedClock))
                .build();
        Indicator indicator = Indicator.builder()
                .id(300L)
                .type(IndicatorType.URL)
                .normalizedValue("evnspcs.com")
                .build();

        when(scamCategoryRepository.findAll()).thenReturn(List.of());
        when(communitySignalRepository.findTop200ByOrderByUpdatedAtDescIdDesc()).thenReturn(List.of(signal));
        when(indicatorRepository.findByTypeAndNormalizedValueInOrderByIdAsc(eq(IndicatorType.URL), any()))
                .thenReturn(List.of(indicator));
        when(confirmedIndicatorRepository.findActiveIndicatorIds(any()))
                .thenReturn(java.util.Set.of(300L));
        when(reportRepository.findIndicatorIdsWithReportStatusIn(any(), any()))
                .thenReturn(java.util.Set.of());

        var previews = service.getRecentPreviews(200);

        assertThat(previews).hasSize(1);
        assertThat(previews.getFirst().getBlacklistStatus()).isEqualTo("CONFIRMED");
    }

    @Test
    void getRecentPreviewsAppliesPrecedenceAcrossAllDuplicateIndicatorIds() {
        CommunitySignal urlSignal = CommunitySignal.builder()
                .id(21L)
                .indicatorType(IndicatorType.URL)
                .normalizedValue("dup-scam.vn")
                .displayValue("dup-scam.vn")
                .categoryCode("OTHER_SPAM")
                .sourceName("tinnhiemmang")
                .blacklistStatus(CommunitySignalBlacklistStatus.UNVERIFIED)
                .ragSyncStatus(RagSyncStatus.NOT_SYNCED)
                .createdAt(LocalDateTime.now(fixedClock))
                .updatedAt(LocalDateTime.now(fixedClock))
                .build();
        CommunitySignal phoneSignal = CommunitySignal.builder()
                .id(22L)
                .indicatorType(IndicatorType.PHONE)
                .normalizedValue("0912345678")
                .displayValue("0912.345.678")
                .categoryCode("OTHER_SPAM")
                .sourceName("facebook")
                .blacklistStatus(CommunitySignalBlacklistStatus.UNVERIFIED)
                .ragSyncStatus(RagSyncStatus.NOT_SYNCED)
                .createdAt(LocalDateTime.now(fixedClock))
                .updatedAt(LocalDateTime.now(fixedClock))
                .build();

        Indicator urlInd1 = Indicator.builder().id(301L).type(IndicatorType.URL).normalizedValue("dup-scam.vn").build();
        Indicator urlInd2 = Indicator.builder().id(302L).type(IndicatorType.URL).normalizedValue("dup-scam.vn").build();
        Indicator phoneInd1 = Indicator.builder().id(401L).type(IndicatorType.PHONE).normalizedValue("0912345678").build();
        Indicator phoneInd2 = Indicator.builder().id(402L).type(IndicatorType.PHONE).normalizedValue("0912345678").build();

        when(scamCategoryRepository.findAll()).thenReturn(List.of());
        when(communitySignalRepository.findTop200ByOrderByUpdatedAtDescIdDesc()).thenReturn(List.of(urlSignal, phoneSignal));
        when(indicatorRepository.findByTypeAndNormalizedValueInOrderByIdAsc(eq(IndicatorType.URL), any()))
                .thenReturn(List.of(urlInd1, urlInd2));
        when(indicatorRepository.findByTypeAndNormalizedValueInOrderByIdAsc(eq(IndicatorType.PHONE), any()))
                .thenReturn(List.of(phoneInd1, phoneInd2));
        // Only the second indicator in each duplicate group is confirmed / queued
        when(confirmedIndicatorRepository.findActiveIndicatorIds(any()))
                .thenReturn(java.util.Set.of(302L));
        when(reportRepository.findIndicatorIdsWithReportStatusIn(any(), any()))
                .thenReturn(java.util.Set.of(301L, 402L));

        var previews = service.getRecentPreviews(200);

        assertThat(previews).hasSize(2);
        assertThat(previews.get(0).getBlacklistStatus()).isEqualTo("CONFIRMED");
        assertThat(previews.get(1).getBlacklistStatus()).isEqualTo("QUEUED_REPORT");
    }

    @Test
    void upsertInvalidatesRagSyncStatusWhenSyncedSignalContentChanges() {
        CommunitySignal existing = CommunitySignal.builder()
                .id(60L)
                .indicatorType(IndicatorType.PHONE)
                .normalizedValue("0988777666")
                .displayValue("0988.777.666")
                .categoryCode("GIA_DANH_NGAN_HANG")
                .sourceName("facebook")
                .sourceUrl("https://www.facebook.com/groups/scam/posts/1")
                .evidenceSummary("Bằng chứng cũ")
                .riskScore(80)
                .blacklistStatus(CommunitySignalBlacklistStatus.UNVERIFIED)
                .ragSyncStatus(RagSyncStatus.SYNCED)
                .ragSyncedAt(LocalDateTime.now(fixedClock).minusDays(1))
                .createdAt(LocalDateTime.now(fixedClock).minusDays(2))
                .updatedAt(LocalDateTime.now(fixedClock).minusDays(1))
                .build();

        when(indicatorRepository.findFirstByTypeAndNormalizedValueOrderByIdAsc(IndicatorType.PHONE, "0988777666"))
                .thenReturn(Optional.empty());
        when(communitySignalRepository.findByIndicatorTypeAndNormalizedValue(IndicatorType.PHONE, "0988777666"))
                .thenReturn(Optional.of(existing));
        when(communitySignalRepository.save(any(CommunitySignal.class))).thenAnswer(inv -> inv.getArgument(0));

        CleanedSignalInput refreshed = new CleanedSignalInput(
                "PHONE", "0988777666", "0988.777.666", "GIA_DANH_NGAN_HANG",
                "SCAM", "SCAMMER_CANDIDATE", "SEEN_BEFORE", "2026-12-15", 85,
                List.of("facebook"), List.of("post"), List.of("https://www.facebook.com/groups/scam/posts/1"),
                "Kịch bản mới cập nhật: giả danh tổng đài khóa thẻ"
        );

        UpsertSummary summary = service.upsertFromCleanedRecords(List.of(refreshed), false);

        assertThat(summary.updatedCount()).isEqualTo(1);
        assertThat(existing.getRagSyncStatus()).isEqualTo(RagSyncStatus.NOT_SYNCED);
        assertThat(existing.getRagSyncedAt()).isNull();
    }
}
