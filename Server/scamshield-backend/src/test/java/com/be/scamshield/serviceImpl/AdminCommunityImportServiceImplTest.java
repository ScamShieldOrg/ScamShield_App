package com.be.scamshield.serviceImpl;

import com.be.scamshield.constant.ConfirmedIndicatorStatus;
import com.be.scamshield.constant.IndicatorType;
import com.be.scamshield.constant.ReportStatus;
import com.be.scamshield.constant.WhitelistVerificationStatus;
import com.be.scamshield.dto.admin.AdminCommunityImportResponse;
import com.be.scamshield.dto.admin.AdminCommunityImportResponse.ImportItemResult;
import com.be.scamshield.dto.admin.AdminCommunityImportResponse.ItemOutcome;
import com.be.scamshield.dto.request.AdminCommunityImportRequest;
import com.be.scamshield.dto.request.AdminCommunityImportRequest.CommunityImportRecord;
import com.be.scamshield.dto.request.AdminCommunityImportRequest.ImportMode;
import com.be.scamshield.entity.AuditLog;
import com.be.scamshield.entity.ConfirmedIndicator;
import com.be.scamshield.entity.Indicator;
import com.be.scamshield.entity.Report;
import com.be.scamshield.entity.ScamCategory;
import com.be.scamshield.entity.User;
import com.be.scamshield.exception.BadRequestException;
import com.be.scamshield.repository.AuditLogRepository;
import com.be.scamshield.repository.ConfirmedIndicatorRepository;
import com.be.scamshield.repository.IndicatorRepository;
import com.be.scamshield.repository.ReportRepository;
import com.be.scamshield.repository.ScamCategorieRepository;
import com.be.scamshield.repository.UserRepository;
import com.be.scamshield.repository.WhitelistEntryRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneId;
import java.util.List;
import java.util.Optional;
import java.util.concurrent.atomic.AtomicLong;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class AdminCommunityImportServiceImplTest {

    @Mock IndicatorRepository indicatorRepository;
    @Mock ConfirmedIndicatorRepository confirmedIndicatorRepository;
    @Mock WhitelistEntryRepository whitelistEntryRepository;
    @Mock ReportRepository reportRepository;
    @Mock ScamCategorieRepository scamCategoryRepository;
    @Mock UserRepository userRepository;
    @Mock AuditLogRepository auditLogRepository;
    @Mock BlacklistLookupCacheService blacklistLookupCacheService;

    private AdminCommunityImportServiceImpl service;
    private User admin;
    private ScamCategory bankCategory;

    @BeforeEach
    void setUp() {
        Clock fixedClock = Clock.fixed(Instant.parse("2026-12-14T03:00:00Z"), ZoneId.of("Asia/Ho_Chi_Minh"));
        service = new AdminCommunityImportServiceImpl(
                indicatorRepository,
                confirmedIndicatorRepository,
                whitelistEntryRepository,
                reportRepository,
                scamCategoryRepository,
                userRepository,
                auditLogRepository,
                blacklistLookupCacheService,
                fixedClock
        );

        admin = User.builder().id(1L).fullName("Admin").email("admin@scamshield.vn").build();
        bankCategory = ScamCategory.builder().id(10L).code("GIA_DANH_NGAN_HANG").name("Mạo danh ngân hàng").build();
    }

    @Test
    void stagingQueueCreatesPendingReportSkipsWhitelistAndRejectsSafeRoles() {
        when(userRepository.findById(1L)).thenReturn(Optional.of(admin));
        when(scamCategoryRepository.findByCode("GIA_DANH_NGAN_HANG")).thenReturn(Optional.of(bankCategory));

        Indicator scamIndicator = Indicator.builder().id(100L).type(IndicatorType.PHONE).normalizedValue("0987654321").build();
        Indicator whitelistedIndicator = Indicator.builder().id(200L).type(IndicatorType.PHONE).normalizedValue("1900545413").build();

        when(indicatorRepository.findFirstByTypeAndNormalizedValueOrderByIdAsc(IndicatorType.PHONE, "0987654321"))
                .thenReturn(Optional.empty());
        when(indicatorRepository.findFirstByTypeAndNormalizedValueOrderByIdAsc(IndicatorType.PHONE, "1900545413"))
                .thenReturn(Optional.of(whitelistedIndicator));
        when(indicatorRepository.save(any(Indicator.class))).thenAnswer(inv -> {
            Indicator ind = inv.getArgument(0);
            if (ind.getId() == null) ind.setId(100L);
            return ind;
        });

        when(whitelistEntryRepository.existsByIndicatorIdAndVerificationStatus(100L, WhitelistVerificationStatus.VERIFIED))
                .thenReturn(false);
        when(whitelistEntryRepository.existsByIndicatorIdAndVerificationStatus(200L, WhitelistVerificationStatus.VERIFIED))
                .thenReturn(true);

        when(confirmedIndicatorRepository.findByIndicatorId(100L)).thenReturn(Optional.empty());
        when(reportRepository.existsByIndicator_IdAndStatusIn(eq(100L), any())).thenReturn(false);
        when(reportRepository.save(any(Report.class))).thenAnswer(inv -> {
            Report r = inv.getArgument(0);
            r.setId(501L);
            return r;
        });

        AdminCommunityImportRequest request = AdminCommunityImportRequest.builder()
                .mode(ImportMode.STAGING_QUEUE)
                .records(List.of(
                        CommunityImportRecord.builder()
                                .indicatorType("PHONE")
                                .normalizedPhone("+84 987 654 321")
                                .displayPhone("0987 654 321")
                                .phoneRole("SCAMMER_CANDIDATE")
                                .primaryCategory("GIA_DANH_NGAN_HANG")
                                .riskScore(75)
                                .verdict("SCAM")
                                .totalReports(3)
                                .sources(List.of("facebook_group", "tinnhiemmang.vn"))
                                .extractedFrom(List.of("post_text", "comment"))
                                .evidenceSummary("Giả danh Vietcombank đòi OTP")
                                .build(),
                        CommunityImportRecord.builder()
                                .indicatorType("PHONE")
                                .normalizedPhone("1900545413")
                                .isHotline(true)
                                .phoneRole("SCAMMER_CANDIDATE")
                                .primaryCategory("GIA_DANH_NGAN_HANG")
                                .riskScore(70)
                                .verdict("NEEDS_MANUAL_VERIFY")
                                .build(),
                        CommunityImportRecord.builder()
                                .indicatorType("PHONE")
                                .normalizedPhone("0911222333")
                                .phoneRole("VICTIM")
                                .riskScore(50)
                                .build()
                ))
                .build();

        AdminCommunityImportResponse response = service.importBatch(1L, request);

        assertThat(response.getMode()).isEqualTo(ImportMode.STAGING_QUEUE);
        assertThat(response.getTotalReceived()).isEqualTo(3);
        assertThat(response.getQueuedForReview()).isEqualTo(1);
        assertThat(response.getConfirmedDirectly()).isZero();
        assertThat(response.getSkippedWhitelisted()).isEqualTo(1);
        assertThat(response.getSkippedInvalidOrRejectedRole()).isEqualTo(1);

        assertThat(response.getItems()).extracting(ImportItemResult::getOutcome).containsExactly(
                ItemOutcome.QUEUED_PENDING,
                ItemOutcome.SKIPPED_WHITELISTED,
                ItemOutcome.SKIPPED_INVALID_OR_REJECTED_ROLE
        );
        assertThat(response.getItems().getFirst().getReportId()).isEqualTo(501L);

        verify(confirmedIndicatorRepository, never()).save(any());
        verify(blacklistLookupCacheService, never()).evict(any());

        ArgumentCaptor<AuditLog> auditCaptor = ArgumentCaptor.forClass(AuditLog.class);
        verify(auditLogRepository, times(2)).append(auditCaptor.capture());
        assertThat(auditCaptor.getAllValues()).extracting(AuditLog::getAction)
                .containsExactly("COMMUNITY_IMPORT_QUEUED", "COMMUNITY_IMPORT_BATCH");
    }

    @Test
    void directConfirmActivatesEligibleScammerEvictsCacheAndDowngradesHotlinesAndRetractedToStaging() {
        when(userRepository.findById(1L)).thenReturn(Optional.of(admin));
        when(scamCategoryRepository.findByCode("GIA_DANH_NGAN_HANG")).thenReturn(Optional.of(bankCategory));

        AtomicLong indSeq = new AtomicLong(300L);
        when(indicatorRepository.findFirstByTypeAndNormalizedValueOrderByIdAsc(any(), any())).thenReturn(Optional.empty());
        when(indicatorRepository.save(any(Indicator.class))).thenAnswer(inv -> {
            Indicator ind = inv.getArgument(0);
            if (ind.getId() == null) ind.setId(indSeq.incrementAndGet());
            return ind;
        });
        when(whitelistEntryRepository.existsByIndicatorIdAndVerificationStatus(any(), eq(WhitelistVerificationStatus.VERIFIED)))
                .thenReturn(false);

        // 301 -> new scammer (confirm directly), 302 -> 1900 hotline (downgrade to pending), 303 -> previously retracted (downgrade to pending)
        when(confirmedIndicatorRepository.findByIndicatorId(301L)).thenReturn(Optional.empty());
        when(confirmedIndicatorRepository.findByIndicatorId(302L)).thenReturn(Optional.empty());
        when(confirmedIndicatorRepository.findByIndicatorId(303L)).thenReturn(Optional.of(
                ConfirmedIndicator.builder().id(88L).status(ConfirmedIndicatorStatus.RETRACTED).build()
        ));

        when(confirmedIndicatorRepository.save(any(ConfirmedIndicator.class))).thenAnswer(inv -> {
            ConfirmedIndicator ci = inv.getArgument(0);
            ci.setId(901L);
            return ci;
        });

        AtomicLong reportSeq = new AtomicLong(600L);
        when(reportRepository.existsByIndicator_IdAndStatusIn(any(), any())).thenReturn(false);
        when(reportRepository.save(any(Report.class))).thenAnswer(inv -> {
            Report r = inv.getArgument(0);
            r.setId(reportSeq.incrementAndGet());
            return r;
        });

        AdminCommunityImportRequest request = AdminCommunityImportRequest.builder()
                .mode(ImportMode.DIRECT_CONFIRM)
                .importReason("Batch đối chiếu đa nguồn đã rà soát thủ công trên CSV")
                .records(List.of(
                        CommunityImportRecord.builder()
                                .indicatorType("PHONE")
                                .normalizedPhone("0988777666")
                                .phoneRole("SCAMMER_CANDIDATE")
                                .primaryCategory("GIA_DANH_NGAN_HANG")
                                .riskScore(85)
                                .verdict("SCAM")
                                .totalReports(4)
                                .sources(List.of("facebook_group", "truecaller"))
                                .evidenceSummary("Mạo danh ngân hàng đòi mã OTP")
                                .build(),
                        CommunityImportRecord.builder()
                                .indicatorType("PHONE")
                                .normalizedPhone("19009998")
                                .isHotline(true)
                                .phoneRole("SCAMMER_CANDIDATE")
                                .primaryCategory("GIA_DANH_NGAN_HANG")
                                .riskScore(80)
                                .verdict("NEEDS_MANUAL_VERIFY")
                                .build(),
                        CommunityImportRecord.builder()
                                .indicatorType("PHONE")
                                .normalizedPhone("0977111222")
                                .phoneRole("SCAMMER_CANDIDATE")
                                .primaryCategory("GIA_DANH_NGAN_HANG")
                                .riskScore(90)
                                .verdict("SCAM")
                                .build()
                ))
                .build();

        AdminCommunityImportResponse response = service.importBatch(1L, request);

        assertThat(response.getConfirmedDirectly()).isEqualTo(1);
        assertThat(response.getQueuedForReview()).isEqualTo(2);
        assertThat(response.getItems()).extracting(ImportItemResult::getOutcome).containsExactly(
                ItemOutcome.CONFIRMED_ACTIVE,
                ItemOutcome.QUEUED_PENDING,
                ItemOutcome.QUEUED_PENDING
        );

        // Cache eviction must fire for the newly confirmed indicator (301)
        verify(blacklistLookupCacheService).evict(301L);
        verify(blacklistLookupCacheService, never()).evict(302L);
        verify(blacklistLookupCacheService, never()).evict(303L);

        ArgumentCaptor<AuditLog> auditCaptor = ArgumentCaptor.forClass(AuditLog.class);
        verify(auditLogRepository, times(4)).append(auditCaptor.capture());
        assertThat(auditCaptor.getAllValues()).extracting(AuditLog::getAction).containsExactly(
                "COMMUNITY_IMPORT_CONFIRMED",
                "COMMUNITY_IMPORT_QUEUED",
                "COMMUNITY_IMPORT_QUEUED",
                "COMMUNITY_IMPORT_BATCH"
        );
    }

    @Test
    void directConfirmRequiresReasonAtLeast10Characters() {
        when(userRepository.findById(1L)).thenReturn(Optional.of(admin));
        AdminCommunityImportRequest request = AdminCommunityImportRequest.builder()
                .mode(ImportMode.DIRECT_CONFIRM)
                .importReason("ngắn")
                .records(List.of(CommunityImportRecord.builder().normalizedPhone("0987654321").build()))
                .build();

        assertThatThrownBy(() -> service.importBatch(1L, request))
                .isInstanceOf(BadRequestException.class)
                .hasMessageContaining("tối thiểu 10 ký tự");
    }
}
