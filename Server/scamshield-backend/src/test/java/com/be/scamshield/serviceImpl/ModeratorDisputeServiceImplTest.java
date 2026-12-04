package com.be.scamshield.serviceImpl;

import com.be.scamshield.constant.IndicatorType;

import com.be.scamshield.constant.ConfirmedIndicatorStatus;
import com.be.scamshield.constant.ModerationReasonCode;
import com.be.scamshield.constant.NotificationType;

import com.be.scamshield.external.SupabaseStorageService;

import com.be.scamshield.constant.DisputeStatus;
import com.be.scamshield.dto.request.DisputeVerdictRequest;
import com.be.scamshield.dto.request.ModeratorDisputeFilterRequest;
import com.be.scamshield.dto.response.ModeratorDisputeQueueResponse;
import com.be.scamshield.dto.response.ModeratorDisputeResponse;
import com.be.scamshield.entity.*;
import com.be.scamshield.exception.BadRequestException;
import com.be.scamshield.exception.ResourceNotFoundException;
import com.be.scamshield.repository.*;
import com.be.scamshield.service.IDisputeEmailService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.junit.jupiter.params.provider.NullAndEmptySource;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.ArgumentCaptor;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.domain.Specification;

import java.time.LocalDateTime;
import java.util.Collections;
import java.util.List;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class ModeratorDisputeServiceImplTest {

    @Mock
    private DisputeRepository disputeRepository;

    @Mock
    private DisputeEvidenceRepository evidenceRepository;

    @Mock
    private ConfirmedIndicatorRepository confirmedIndicatorRepository;

    @Mock
    private UserRepository userRepository;

    @Mock
    private AuditLogRepository auditLogRepository;

    @Mock
    private SupabaseStorageService storageService;

    @Mock
    private PartnerProfileRepository partnerProfileRepository;

    @Mock
    private NotificationRepository notificationRepository;

    @Mock
    private IDisputeEmailService disputeEmailService;

    @Mock
    private BlacklistLookupCacheService blacklistLookupCacheService;


    @InjectMocks
    private ModeratorDisputeServiceImpl service;

    private Dispute sampleDispute;
    private ConfirmedIndicator confirmedIndicator;
    private Indicator indicator;
    private ScamCategory category;
    private User submitter;
    private User moderator;
    private Report sourceReport;

    @BeforeEach
    void setUp() {
        submitter = User.builder()
                .id(10L)
                .fullName("Lê Hoàng Tùng")
                .email("lehoangtung_biz@gmail.com")
                .build();

        moderator = User.builder()
                .id(2L)
                .fullName("VCB Security Sentinel")
                .email("moderator@scamshield.vn")
                .build();

        indicator = Indicator.builder()
                .id(100L)
                .type(IndicatorType.PHONE)
                .normalizedValue("0383456789")
                .displayValue("0383 456 789")
                .build();

        category = ScamCategory.builder()
                .id(1L)
                .code("VIEC_LAM")
                .name("Lừa đảo việc làm lương cao")
                .build();

        sourceReport = Report.builder()
                .id(1820L)
                .createdAt(LocalDateTime.of(2024, 1, 10, 10, 0))
                .build();

        confirmedIndicator = ConfirmedIndicator.builder()
                .id(50L)
                .indicator(indicator)
                .category(category)
                .status(ConfirmedIndicatorStatus.ACTIVE)
                .sourceReport(sourceReport)
                .confirmedByUser(moderator)
                .confirmedAt(LocalDateTime.of(2024, 1, 10, 12, 0))
                .build();

        sampleDispute = Dispute.builder()
                .id(41L)
                .confirmedIndicator(confirmedIndicator)
                .submittedByUser(submitter)
                .submitterName("lehoangtung_biz")
                .submitterContact("contact@tungbiz.vn")
                .reason("Đây là số điện thoại của công ty tuyển dụng hợp pháp tại Hà Nội.")
                .status(DisputeStatus.PENDING)
                .createdAt(LocalDateTime.of(2024, 1, 14, 16, 45))
                .build();
    }

    @Test
    @DisplayName("getDisputeQueue returns expected items and pending count matching UI")
    void getDisputeQueue_ReturnsValidResponse() {
        Pageable pageable = PageRequest.of(0, 10);
        when(disputeRepository.findAll(any(Specification.class), eq(pageable)))
                .thenReturn(new PageImpl<>(List.of(sampleDispute), pageable, 1));
        when(disputeRepository.countByStatusIn(any())).thenReturn(2L);

        DisputeEvidence ev1 = DisputeEvidence.builder()
                .id(1L)
                .dispute(sampleDispute)
                .fileName("business_registration.pdf")
                .evidenceType("DOCUMENT")
                .fileUrl("https://storage.example/doc1.pdf")
                .build();
        when(evidenceRepository.findByDisputeIdOrderByCreatedAtAscIdAsc(41L)).thenReturn(List.of(ev1));

        ModeratorDisputeFilterRequest filter = new ModeratorDisputeFilterRequest();
        ModeratorDisputeQueueResponse response = service.getDisputeQueue(filter, pageable);

        assertThat(response).isNotNull();
        assertThat(response.getPendingCount()).isEqualTo(2L);
        assertThat(response.getItems()).hasSize(1);

        ModeratorDisputeResponse item = response.getItems().get(0);
        assertThat(item.getId()).isEqualTo("AP-2024-0041");
        assertThat(item.getOriginalReportId()).isEqualTo("CS-2024-1820");
        assertThat(item.getTargetIdentifier()).isEqualTo("0383 456 789");
        assertThat(item.getCategory()).isEqualTo("Lừa đảo việc làm lương cao");
        assertThat(item.getDisputedBy()).isEqualTo("lehoangtung_biz");
        assertThat(item.getDisputedAt()).isEqualTo("14/01 16:45");
        assertThat(item.getStatus()).isEqualTo("Đang xét");
        assertThat(item.getOriginalDecision()).isEqualTo("Approved");
        assertThat(item.getEvidences()).hasSize(1);
        assertThat(item.getEvidences().get(0).getType()).isEqualTo("pdf");
        assertThat(item.getEvidences().get(0).getUrl()).isEqualTo("https://storage.example/doc1.pdf");
        assertThat(item.getEvidences().get(0).getDownloadUrl())
                .isEqualTo("/api/moderator/disputes/41/evidence/1/download");
    }

    @Test
    @DisplayName("getDisputeById uses the authenticated backend endpoint for evidence downloads")
    void getDisputeById_StoredEvidence_PreservesUtf8DownloadFilename() {
        when(disputeRepository.findById(41L)).thenReturn(Optional.of(sampleDispute));
        DisputeEvidence evidence = DisputeEvidence.builder()
                .id(7L)
                .dispute(sampleDispute)
                .fileName("Tài liệu xác minh.pdf")
                .fileUrl("s3://private/evidence.pdf")
                .storageObjectKey("disputes/41/evidence.pdf")
                .build();
        when(evidenceRepository.findByDisputeIdOrderByCreatedAtAscIdAsc(41L)).thenReturn(List.of(evidence));
        when(storageService.createDisputeDownloadUrl(eq("disputes/41/evidence.pdf"), eq("inline")))
                .thenReturn("https://storage.example/signed");

        ModeratorDisputeResponse response = service.getDisputeById("AP-2024-0041");

        assertThat(response.getEvidences()).hasSize(1);
        assertThat(response.getEvidences().get(0).getUrl()).isEqualTo("https://storage.example/signed");
        assertThat(response.getEvidences().get(0).getDownloadUrl())
                .isEqualTo("/api/moderator/disputes/41/evidence/7/download");
        verify(storageService).createDisputeDownloadUrl("disputes/41/evidence.pdf", "inline");
    }

    @Test
    @DisplayName("getEvidenceDownloadUrl returns signed URL with attachment disposition when storage key is present")
    void getEvidenceDownloadUrl_StorageKey_ReturnsSignedUrlWithAttachmentDisposition() {
        DisputeEvidence evidence = DisputeEvidence.builder()
                .id(7L)
                .dispute(sampleDispute)
                .fileName("ChungTuHopLe.pdf")
                .storageObjectKey("disputes/41/evidence.pdf")
                .build();
        when(evidenceRepository.findById(7L)).thenReturn(Optional.of(evidence));
        when(storageService.createDisputeDownloadUrl(eq("disputes/41/evidence.pdf"), anyString()))
                .thenReturn("https://storage.example/signed-download");

        String downloadUrl = service.getEvidenceDownloadUrl("AP-2024-0041", 7L);

        assertThat(downloadUrl).isEqualTo("https://storage.example/signed-download");
        ArgumentCaptor<String> dispositionCaptor = ArgumentCaptor.forClass(String.class);
        verify(storageService).createDisputeDownloadUrl(eq("disputes/41/evidence.pdf"), dispositionCaptor.capture());
        assertThat(dispositionCaptor.getValue())
                .startsWith("attachment; filename=\"ChungTuHopLe.pdf\"; filename*=UTF-8''ChungTuHopLe.pdf");
    }

    @Test
    @DisplayName("getEvidenceDownloadUrl falls back to stored fileUrl when storageObjectKey is null or blank")
    void getEvidenceDownloadUrl_FallbackToFileUrl_Success() {
        DisputeEvidence evidence = DisputeEvidence.builder()
                .id(8L)
                .dispute(sampleDispute)
                .fileName("legacy_proof.pdf")
                .storageObjectKey(null)
                .fileUrl("https://legacy-storage.example/proof.pdf")
                .build();
        when(evidenceRepository.findById(8L)).thenReturn(Optional.of(evidence));

        String downloadUrl = service.getEvidenceDownloadUrl("41", 8L);

        assertThat(downloadUrl).isEqualTo("https://legacy-storage.example/proof.pdf");
        verify(storageService, never()).createDisputeDownloadUrl(any(), any());
    }

    @Test
    @DisplayName("getEvidenceDownloadUrl throws ResourceNotFoundException when evidence is not found")
    void getEvidenceDownloadUrl_EvidenceNotFound_ThrowsResourceNotFoundException() {
        when(evidenceRepository.findById(999L)).thenReturn(Optional.empty());

        assertThatThrownBy(() -> service.getEvidenceDownloadUrl("41", 999L))
                .isInstanceOf(ResourceNotFoundException.class)
                .hasMessageContaining("Không tìm thấy tài liệu bằng chứng");
    }

    @Test
    @DisplayName("getEvidenceDownloadUrl throws ResourceNotFoundException when evidence belongs to a different dispute")
    void getEvidenceDownloadUrl_EvidenceOwnedByDifferentDispute_ThrowsResourceNotFoundException() {
        Dispute otherDispute = Dispute.builder().id(99L).build();
        DisputeEvidence evidence = DisputeEvidence.builder()
                .id(7L)
                .dispute(otherDispute)
                .fileName("other_evidence.pdf")
                .build();
        when(evidenceRepository.findById(7L)).thenReturn(Optional.of(evidence));

        assertThatThrownBy(() -> service.getEvidenceDownloadUrl("41", 7L))
                .isInstanceOf(ResourceNotFoundException.class)
                .hasMessageContaining("Tài liệu không thuộc hồ sơ khiếu nại này");
    }

    @Test
    @DisplayName("getEvidenceDownloadUrl throws ResourceNotFoundException when evidence dispute reference is null")
    void getEvidenceDownloadUrl_EvidenceNullDispute_ThrowsResourceNotFoundException() {
        DisputeEvidence orphanEvidence = DisputeEvidence.builder()
                .id(7L)
                .dispute(null)
                .fileName("orphan_evidence.pdf")
                .build();
        when(evidenceRepository.findById(7L)).thenReturn(Optional.of(orphanEvidence));

        assertThatThrownBy(() -> service.getEvidenceDownloadUrl("41", 7L))
                .isInstanceOf(ResourceNotFoundException.class)
                .hasMessageContaining("Tài liệu không thuộc hồ sơ khiếu nại này");
    }

    @Test
    @DisplayName("getEvidenceDownloadUrl throws ResourceNotFoundException when both storageKey and fileUrl are blank")
    void getEvidenceDownloadUrl_BlankUrls_ThrowsResourceNotFoundException() {
        DisputeEvidence emptyEvidence = DisputeEvidence.builder()
                .id(7L)
                .dispute(sampleDispute)
                .fileName("no_url.pdf")
                .storageObjectKey("")
                .fileUrl("")
                .build();
        when(evidenceRepository.findById(7L)).thenReturn(Optional.of(emptyEvidence));

        assertThatThrownBy(() -> service.getEvidenceDownloadUrl("41", 7L))
                .isInstanceOf(ResourceNotFoundException.class)
                .hasMessageContaining("Tài liệu chưa có đường dẫn tải xuống");
    }

    @Test
    @DisplayName("getDisputeById accepts formatted dispute code e.g. AP-2024-0041")
    void getDisputeById_FormattedCode_Success() {
        when(disputeRepository.findById(41L)).thenReturn(Optional.of(sampleDispute));
        when(evidenceRepository.findByDisputeIdOrderByCreatedAtAscIdAsc(41L)).thenReturn(Collections.emptyList());

        ModeratorDisputeResponse response = service.getDisputeById("AP-2024-0041");

        assertThat(response).isNotNull();
        assertThat(response.getId()).isEqualTo("AP-2024-0041");
        assertThat(response.getRawId()).isEqualTo(41L);
        assertThat(response.getTargetIdentifier()).isEqualTo("0383 456 789");
    }

    @ParameterizedTest
    @ValueSource(strings = {"41", " 41 ", "AP-0041", "ap-2024-0041", "00041"})
    void getDisputeById_AcceptedIdentifiers(String identifier) {
        when(disputeRepository.findById(41L)).thenReturn(Optional.of(sampleDispute));
        when(evidenceRepository.findByDisputeIdOrderByCreatedAtAscIdAsc(41L)).thenReturn(Collections.emptyList());
        assertThat(service.getDisputeById(identifier).getRawId()).isEqualTo(41L);
    }

    @ParameterizedTest
    @NullAndEmptySource
    @ValueSource(strings = {" ", "-1", "AP-2024-X", "1.5"})
    void getDisputeById_InvalidIdentifiers(String identifier) {
        assertThatThrownBy(() -> service.getDisputeById(identifier)).isInstanceOf(BadRequestException.class);
        verifyNoInteractions(disputeRepository, evidenceRepository);
    }

    @Test
    @DisplayName("getDisputeById accepts raw numeric string e.g. 41")
    void getDisputeById_NumericId_Success() {
        when(disputeRepository.findById(41L)).thenReturn(Optional.of(sampleDispute));
        when(evidenceRepository.findByDisputeIdOrderByCreatedAtAscIdAsc(41L)).thenReturn(Collections.emptyList());

        ModeratorDisputeResponse response = service.getDisputeById("41");

        assertThat(response).isNotNull();
        assertThat(response.getRawId()).isEqualTo(41L);
    }

    @Test
    @DisplayName("getDisputeById throws ResourceNotFoundException if dispute does not exist")
    void getDisputeById_NotFound_ThrowsException() {
        when(disputeRepository.findById(999L)).thenReturn(Optional.empty());

        assertThatThrownBy(() -> service.getDisputeById("999"))
                .isInstanceOf(ResourceNotFoundException.class)
                .hasMessageContaining("999");
    }

    @Test
    @DisplayName("getDisputeById throws BadRequestException when code format is malformed")
    void getDisputeById_InvalidCodeFormat_ThrowsBadRequestException() {
        assertThatThrownBy(() -> service.getDisputeById("INVALID-CODE-XYZ"))
                .isInstanceOf(BadRequestException.class)
                .hasMessageContaining("Định dạng mã khiếu nại không hợp lệ");

        assertThatThrownBy(() -> service.getDisputeById(""))
                .isInstanceOf(BadRequestException.class)
                .hasMessageContaining("Mã hoặc ID hồ sơ khiếu nại không hợp lệ");
    }

    @Test
    @DisplayName("getDisputeQueue returns empty items and preserves pagination when no disputes match")
    void getDisputeQueue_EmptyResult_ReturnsValidPagination() {
        Pageable pageable = PageRequest.of(0, 10);
        when(disputeRepository.findAll(any(Specification.class), eq(pageable)))
                .thenReturn(new PageImpl<>(Collections.emptyList(), pageable, 0));
        when(disputeRepository.countByStatusIn(any())).thenReturn(0L);

        ModeratorDisputeFilterRequest filter = new ModeratorDisputeFilterRequest();
        ModeratorDisputeQueueResponse response = service.getDisputeQueue(filter, pageable);

        assertThat(response).isNotNull();
        assertThat(response.getItems()).isEmpty();
        assertThat(response.getPendingCount()).isZero();
        assertThat(response.getTotalItems()).isZero();
        assertThat(response.getTotalPages()).isZero();
    }

    @Test
    @DisplayName("makeDecision with RETRACT verdict approves dispute and retracts confirmed indicator")
    void makeDecision_Retract_Success() {
        when(disputeRepository.findLockedById(41L)).thenReturn(Optional.of(sampleDispute));
        when(userRepository.findByEmailOrPhoneNumber("moderator@scamshield.vn")).thenReturn(Optional.of(moderator));
        when(confirmedIndicatorRepository.findLockedById(confirmedIndicator.getId())).thenReturn(Optional.of(confirmedIndicator));
        when(disputeRepository.save(any(Dispute.class))).thenAnswer(invocation -> invocation.getArgument(0));

        DisputeVerdictRequest request = DisputeVerdictRequest.builder()
                .verdict("RETRACT")
                .reasonCode(ModerationReasonCode.OWNERSHIP_VERIFIED_FALSE_POSITIVE)
                .reason("Bằng chứng giấy phép kinh doanh và chứng từ thuế hợp lệ, xác minh số tổng đài chính thức.")
                .build();

        ModeratorDisputeResponse response = service.makeDecision("AP-2024-0041", request, "moderator@scamshield.vn");

        assertThat(response).isNotNull();
        assertThat(response.getStatus()).isEqualTo("Chấp nhận");
        assertThat(response.getResolutionReasonCode()).isEqualTo(ModerationReasonCode.OWNERSHIP_VERIFIED_FALSE_POSITIVE.name());
        assertThat(sampleDispute.getStatus()).isEqualTo(DisputeStatus.APPROVED);
        assertThat(sampleDispute.getResolutionReasonCode()).isEqualTo(ModerationReasonCode.OWNERSHIP_VERIFIED_FALSE_POSITIVE.name());
        assertThat(sampleDispute.getProgressMessage()).contains("gỡ bỏ khỏi danh sách cảnh báo công khai");
        assertThat(confirmedIndicator.getStatus()).isEqualTo(ConfirmedIndicatorStatus.RETRACTED);
        assertThat(confirmedIndicator.getRetractedAt()).isNotNull();
        assertThat(confirmedIndicator.getRetractionReason()).isEqualTo(request.getReason());

        verify(confirmedIndicatorRepository).save(confirmedIndicator);
        verify(blacklistLookupCacheService).evict(indicator.getId());
        verify(disputeRepository).save(sampleDispute);
        verify(auditLogRepository).append(argThat(a -> "DISPUTE".equals(a.getEntityType())
                && "DISPUTE_RETRACT".equals(a.getAction())
                && ModerationReasonCode.OWNERSHIP_VERIFIED_FALSE_POSITIVE.name().equals(a.getReasonCode())
                && a.getReason().contains(request.getReason())));
        verify(auditLogRepository).append(argThat(a -> "CONFIRMED_INDICATOR".equals(a.getEntityType())
                && "MODERATION_RETRACT".equals(a.getAction())
                && "ACTIVE".equals(a.getPreviousValue())
                && "RETRACTED".equals(a.getNewValue())
                && ModerationReasonCode.OWNERSHIP_VERIFIED_FALSE_POSITIVE.name().equals(a.getReasonCode())));

        ArgumentCaptor<Notification> notificationCaptor = ArgumentCaptor.forClass(Notification.class);
        verify(notificationRepository).save(notificationCaptor.capture());
        assertThat(notificationCaptor.getValue().getType()).isEqualTo(NotificationType.DISPUTE);
        assertThat(notificationCaptor.getValue().getUser()).isEqualTo(submitter);
        assertThat(notificationCaptor.getValue().getReferenceId()).isEqualTo(41L);
        assertThat(notificationCaptor.getValue().getTitle()).contains("chấp thuận");

        verify(disputeEmailService).sendDisputeResolution(
                eq(41L),
                eq("contact@tungbiz.vn"),
                eq("lehoangtung_biz"),
                eq("0383 456 789"),
                eq(true),
                eq(request.getReason())
        );
    }

    @Test
    void acceptsAnotherDisputeWithoutOverwritingExistingRetraction() {
        LocalDateTime retractedAt = LocalDateTime.of(2026, 11, 20, 10, 0);
        confirmedIndicator.setStatus(ConfirmedIndicatorStatus.RETRACTED);
        confirmedIndicator.setRetractedAt(retractedAt);
        confirmedIndicator.setRetractionReason("First accepted dispute reason");
        when(disputeRepository.findLockedById(41L)).thenReturn(Optional.of(sampleDispute));
        when(userRepository.findByEmailOrPhoneNumber(moderator.getEmail())).thenReturn(Optional.of(moderator));
        when(confirmedIndicatorRepository.findLockedById(50L)).thenReturn(Optional.of(confirmedIndicator));
        when(disputeRepository.save(any(Dispute.class))).thenAnswer(invocation -> invocation.getArgument(0));
        var request = DisputeVerdictRequest.builder()
                .verdict("ACCEPT")
                .reasonCode(ModerationReasonCode.EVIDENCE_NO_LONGER_VALID)
                .reason("Second valid dispute reason with enough detail")
                .build();

        var response = service.makeDecision("41", request, moderator.getEmail());

        assertThat(response.getStatus()).isEqualTo("Chấp nhận");
        assertThat(sampleDispute.getStatus()).isEqualTo(DisputeStatus.APPROVED);
        assertThat(sampleDispute.getResolutionAction()).isEqualTo("RETRACT");
        assertThat(sampleDispute.getResolutionReasonCode()).isEqualTo(ModerationReasonCode.EVIDENCE_NO_LONGER_VALID.name());
        assertThat(sampleDispute.getResolutionReason()).isEqualTo(request.getReason());
        assertThat(sampleDispute.getResolvedByUser()).isEqualTo(moderator);
        assertThat(sampleDispute.getResolvedAt()).isNotNull();
        assertThat(confirmedIndicator.getStatus()).isEqualTo(ConfirmedIndicatorStatus.RETRACTED);
        assertThat(confirmedIndicator.getRetractedAt()).isEqualTo(retractedAt);
        assertThat(confirmedIndicator.getRetractionReason()).isEqualTo("First accepted dispute reason");
        verify(confirmedIndicatorRepository, never()).save(any());
        verify(disputeRepository).save(sampleDispute);
        verify(auditLogRepository).append(argThat(a -> "DISPUTE_RETRACT".equals(a.getAction())
                && a.getEntityId().equals(41L) && "PENDING".equals(a.getPreviousValue())
                && "APPROVED".equals(a.getNewValue())
                && ModerationReasonCode.EVIDENCE_NO_LONGER_VALID.name().equals(a.getReasonCode())
                && a.getReason().contains(request.getReason())));
    }

    @Test
    @DisplayName("makeDecision with UPHOLD verdict rejects dispute and preserves confirmed indicator")
    void makeDecision_Uphold_Success() {
        when(disputeRepository.findLockedById(41L)).thenReturn(Optional.of(sampleDispute));
        when(userRepository.findByEmailOrPhoneNumber("moderator@scamshield.vn")).thenReturn(Optional.of(moderator));
        when(disputeRepository.save(any(Dispute.class))).thenAnswer(invocation -> invocation.getArgument(0));

        DisputeVerdictRequest request = DisputeVerdictRequest.builder()
                .verdict("UPHOLD")
                .reasonCode(ModerationReasonCode.COUNTER_EVIDENCE_INSUFFICIENT)
                .reason("Bằng chứng cung cấp chưa đủ cơ sở chứng minh quyền sở hữu hợp pháp; giữ nguyên quyết định.")
                .build();

        ModeratorDisputeResponse response = service.makeDecision("41", request, "moderator@scamshield.vn");

        assertThat(response).isNotNull();
        assertThat(response.getStatus()).isEqualTo("Từ chối");
        assertThat(sampleDispute.getStatus()).isEqualTo(DisputeStatus.REJECTED);
        assertThat(confirmedIndicator.getStatus()).isEqualTo(ConfirmedIndicatorStatus.ACTIVE);

        verify(confirmedIndicatorRepository, never()).save(any());
        verify(blacklistLookupCacheService, never()).evict(any());
        verify(disputeRepository).save(sampleDispute);
        verify(auditLogRepository).append(any(AuditLog.class));

        ArgumentCaptor<Notification> notificationCaptor = ArgumentCaptor.forClass(Notification.class);
        verify(notificationRepository).save(notificationCaptor.capture());
        assertThat(notificationCaptor.getValue().getType()).isEqualTo(NotificationType.DISPUTE);
        assertThat(notificationCaptor.getValue().getTitle()).contains("từ chối");
        verify(disputeEmailService).sendDisputeResolution(
                eq(41L),
                eq("contact@tungbiz.vn"),
                eq("lehoangtung_biz"),
                eq("0383 456 789"),
                eq(false),
                eq(request.getReason())
        );
    }

    @Test
    @DisplayName("makeDecision sends email to anonymous submitterContact without creating in-app notification")
    void makeDecision_AnonymousSubmitter_SendsEmailOnly() {
        sampleDispute.setSubmittedByUser(null);
        sampleDispute.setSubmitterName("Công ty TNHH ABC");
        sampleDispute.setSubmitterContact("legal@abc.vn");

        when(disputeRepository.findLockedById(41L)).thenReturn(Optional.of(sampleDispute));
        when(userRepository.findByEmailOrPhoneNumber("moderator@scamshield.vn")).thenReturn(Optional.of(moderator));
        when(confirmedIndicatorRepository.findLockedById(confirmedIndicator.getId())).thenReturn(Optional.of(confirmedIndicator));
        when(disputeRepository.save(any(Dispute.class))).thenAnswer(invocation -> invocation.getArgument(0));

        DisputeVerdictRequest request = DisputeVerdictRequest.builder()
                .verdict("RETRACT")
                .reasonCode(ModerationReasonCode.OWNERSHIP_VERIFIED_FALSE_POSITIVE)
                .reason("Đã xác minh hồ sơ sở hữu tên miền và thông tin doanh nghiệp hợp lệ.")
                .build();

        ModeratorDisputeResponse response = service.makeDecision("41", request, "moderator@scamshield.vn");

        assertThat(response.isPublicDispute()).isTrue();

        verify(notificationRepository, never()).save(any());
        verify(blacklistLookupCacheService).evict(indicator.getId());
        verify(disputeEmailService).sendDisputeResolution(
                eq(41L),
                eq("legal@abc.vn"),
                eq("Công ty TNHH ABC"),
                eq("0383 456 789"),
                eq(true),
                eq(request.getReason())
        );
    }

    @Test
    @DisplayName("makeDecision throws BadRequestException for unsupported verdict value")
    void makeDecision_InvalidVerdict_ThrowsBadRequestException() {
        when(disputeRepository.findLockedById(41L)).thenReturn(Optional.of(sampleDispute));

        DisputeVerdictRequest request = DisputeVerdictRequest.builder()
                .verdict("MAYBE_PENDING")
                .reason("Không rõ lý do gì cả nhưng phải viết đủ 20 ký tự...")
                .build();

        assertThatThrownBy(() -> service.makeDecision("41", request, "moderator@scamshield.vn"))
                .isInstanceOf(BadRequestException.class)
                .hasMessageContaining("Phán quyết không hợp lệ");
    }

    @Test
    @DisplayName("makeDecision throws BadRequestException when dispute is already APPROVED")
    void makeDecision_DisputeAlreadyApproved_ThrowsBadRequestException() {
        sampleDispute.setStatus(DisputeStatus.APPROVED);
        when(disputeRepository.findLockedById(41L)).thenReturn(Optional.of(sampleDispute));

        DisputeVerdictRequest request = DisputeVerdictRequest.builder()
                .verdict("RETRACT")
                .reason("Bằng chứng đã xử lý xong trước đó và đầy đủ 20 ký tự...")
                .build();

        assertThatThrownBy(() -> service.makeDecision("41", request, "moderator@scamshield.vn"))
                .isInstanceOf(BadRequestException.class)
                .hasMessageContaining("Không thể ra phán quyết cho hồ sơ khiếu nại có trạng thái: APPROVED");

        verify(disputeRepository, never()).save(any());
        verify(auditLogRepository, never()).append(any());
    }

    @Test
    @DisplayName("makeDecision throws BadRequestException when dispute is already REJECTED")
    void makeDecision_DisputeAlreadyRejected_ThrowsBadRequestException() {
        sampleDispute.setStatus(DisputeStatus.REJECTED);
        when(disputeRepository.findLockedById(41L)).thenReturn(Optional.of(sampleDispute));

        DisputeVerdictRequest request = DisputeVerdictRequest.builder()
                .verdict("UPHOLD")
                .reason("Bằng chứng đã xử lý xong trước đó và đầy đủ 20 ký tự...")
                .build();

        assertThatThrownBy(() -> service.makeDecision("41", request, "moderator@scamshield.vn"))
                .isInstanceOf(BadRequestException.class)
                .hasMessageContaining("Không thể ra phán quyết cho hồ sơ khiếu nại có trạng thái: REJECTED");

        verify(disputeRepository, never()).save(any());
        verify(auditLogRepository, never()).append(any());
    }

    @Test
    @DisplayName("makeDecision throws BadRequestException when dispute is in DRAFT status")
    void makeDecision_DisputeDraft_ThrowsBadRequestException() {
        sampleDispute.setStatus(DisputeStatus.DRAFT);
        when(disputeRepository.findLockedById(41L)).thenReturn(Optional.of(sampleDispute));

        DisputeVerdictRequest request = DisputeVerdictRequest.builder()
                .verdict("RETRACT")
                .reason("Bằng chứng cho bản nháp chưa gửi đi đủ 20 ký tự...")
                .build();

        assertThatThrownBy(() -> service.makeDecision("41", request, "moderator@scamshield.vn"))
                .isInstanceOf(BadRequestException.class)
                .hasMessageContaining("Không thể ra phán quyết cho hồ sơ khiếu nại có trạng thái: DRAFT");

        verify(disputeRepository, never()).save(any());
        verify(auditLogRepository, never()).append(any());
    }

    @Test
    @DisplayName("makeDecision throws ResourceNotFoundException when specified moderator user is not found")
    void makeDecision_ModeratorNotFound_ThrowsResourceNotFoundException() {
        when(disputeRepository.findLockedById(41L)).thenReturn(Optional.of(sampleDispute));
        when(userRepository.findByEmailOrPhoneNumber("nonexistent@scamshield.vn")).thenReturn(Optional.empty());

        DisputeVerdictRequest request = DisputeVerdictRequest.builder()
                .verdict("RETRACT")
                .reasonCode(ModerationReasonCode.OWNERSHIP_VERIFIED_FALSE_POSITIVE)
                .reason("Bằng chứng hợp lệ đủ 20 ký tự cần xử lý thẩm định...")
                .build();

        assertThatThrownBy(() -> service.makeDecision("41", request, "nonexistent@scamshield.vn"))
                .isInstanceOf(ResourceNotFoundException.class)
                .hasMessageContaining("Không tìm thấy thông tin tài khoản kiểm duyệt viên: nonexistent@scamshield.vn");

        verify(disputeRepository, never()).save(any());
        verify(auditLogRepository, never()).append(any());
    }

    @Test
    @DisplayName("makeDecision preserves existing behavior when moderator username is blank")
    void makeDecision_BlankModeratorUsername_PreservesExistingBehavior() {
        when(disputeRepository.findLockedById(41L)).thenReturn(Optional.of(sampleDispute));
        when(disputeRepository.save(any(Dispute.class))).thenAnswer(invocation -> invocation.getArgument(0));

        DisputeVerdictRequest request = DisputeVerdictRequest.builder()
                .verdict("UPHOLD")
                .reasonCode(ModerationReasonCode.COUNTER_EVIDENCE_INSUFFICIENT)
                .reason("Bằng chứng không hợp lệ đầy đủ tối thiểu 20 ký tự...")
                .build();

        ModeratorDisputeResponse response = service.makeDecision("41", request, null);

        assertThat(response).isNotNull();
        assertThat(response.getStatus()).isEqualTo("Từ chối");
        assertThat(sampleDispute.getResolvedByUser()).isNull();
        verify(userRepository, never()).findByEmailOrPhoneNumber(any());
        verify(disputeRepository).save(sampleDispute);
    }

    @Test
    @DisplayName("makeDecision accepts alias verdict APPROVED as RETRACT")
    void makeDecision_AliasApproved_TreatedAsRetract() {
        when(disputeRepository.findLockedById(41L)).thenReturn(Optional.of(sampleDispute));
        when(userRepository.findByEmailOrPhoneNumber("moderator@scamshield.vn")).thenReturn(Optional.of(moderator));
        when(confirmedIndicatorRepository.findLockedById(confirmedIndicator.getId())).thenReturn(Optional.of(confirmedIndicator));
        when(disputeRepository.save(any(Dispute.class))).thenAnswer(invocation -> invocation.getArgument(0));

        DisputeVerdictRequest request = DisputeVerdictRequest.builder()
                .verdict("APPROVED")
                .reasonCode(ModerationReasonCode.LEGAL_OR_PARTNER_CONFIRMATION)
                .reason("Bằng chứng đầy đủ tính pháp lý và thông tin đã được thẩm tra chuẩn xác.")
                .build();

        ModeratorDisputeResponse response = service.makeDecision("41", request, "moderator@scamshield.vn");

        assertThat(response).isNotNull();
        assertThat(response.getStatus()).isEqualTo("Chấp nhận");
        assertThat(sampleDispute.getStatus()).isEqualTo(DisputeStatus.APPROVED);
        assertThat(confirmedIndicator.getStatus()).isEqualTo(ConfirmedIndicatorStatus.RETRACTED);
    }

    @Test
    @DisplayName("makeDecision accepts alias verdict REJECTED as UPHOLD")
    void makeDecision_AliasRejected_TreatedAsUphold() {
        when(disputeRepository.findLockedById(41L)).thenReturn(Optional.of(sampleDispute));
        when(userRepository.findByEmailOrPhoneNumber("moderator@scamshield.vn")).thenReturn(Optional.of(moderator));
        when(disputeRepository.save(any(Dispute.class))).thenAnswer(invocation -> invocation.getArgument(0));

        DisputeVerdictRequest request = DisputeVerdictRequest.builder()
                .verdict("REJECTED")
                .reasonCode(ModerationReasonCode.OWNERSHIP_NOT_PROVEN)
                .reason("Bằng chứng không chứng minh được quyền sử dụng hợp pháp của người yêu cầu.")
                .build();

        ModeratorDisputeResponse response = service.makeDecision("41", request, "moderator@scamshield.vn");

        assertThat(response).isNotNull();
        assertThat(response.getStatus()).isEqualTo("Từ chối");
        assertThat(sampleDispute.getStatus()).isEqualTo(DisputeStatus.REJECTED);
        assertThat(confirmedIndicator.getStatus()).isEqualTo(ConfirmedIndicatorStatus.ACTIVE);
    }

    @Test
    @DisplayName("makeDecision throws ResourceNotFoundException when dispute is not found")
    void makeDecision_DisputeNotFound_ThrowsResourceNotFoundException() {
        when(disputeRepository.findLockedById(999L)).thenReturn(Optional.empty());

        DisputeVerdictRequest request = DisputeVerdictRequest.builder()
                .verdict("RETRACT")
                .reason("Bằng chứng hợp lệ đủ 20 ký tự giải trình thẩm định...")
                .build();

        assertThatThrownBy(() -> service.makeDecision("999", request, "moderator@scamshield.vn"))
                .isInstanceOf(ResourceNotFoundException.class)
                .hasMessageContaining("999");
    }
    @Test
    void makeDecision_CorrectPartner_IsRejectedWithoutChanges() {
        when(disputeRepository.findLockedById(41L)).thenReturn(Optional.of(sampleDispute));
        var request = DisputeVerdictRequest.builder().verdict("CORRECT_PARTNER")
                .reason("Brand correction is unavailable in dispute review").build();
        assertThatThrownBy(() -> service.makeDecision("41", request, "moderator@scamshield.vn"))
                .isInstanceOf(BadRequestException.class).hasMessageContaining("Phán quyết không hợp lệ");
        assertThat(confirmedIndicator.getStatus()).isEqualTo(ConfirmedIndicatorStatus.ACTIVE);
        verify(disputeRepository, never()).save(any());
        verify(confirmedIndicatorRepository, never()).save(any());
        verifyNoInteractions(auditLogRepository);
    }

    @Test
    @DisplayName("makeDecision rejects missing or mismatched reasonCode for RETRACT and UPHOLD")
    void makeDecision_MissingOrMismatchedReasonCode_ThrowsBadRequestException() {
        when(disputeRepository.findLockedById(41L)).thenReturn(Optional.of(sampleDispute));

        DisputeVerdictRequest missingCode = DisputeVerdictRequest.builder()
                .verdict("RETRACT")
                .reason("Bằng chứng giấy phép kinh doanh và chứng từ thuế hợp lệ, xác minh số tổng đài chính thức.")
                .build();
        assertThatThrownBy(() -> service.makeDecision("41", missingCode, "moderator@scamshield.vn"))
                .isInstanceOf(BadRequestException.class)
                .hasMessageContaining("Mã lý do");

        DisputeVerdictRequest mismatched = DisputeVerdictRequest.builder()
                .verdict("RETRACT")
                .reasonCode(ModerationReasonCode.COUNTER_EVIDENCE_INSUFFICIENT)
                .reason("Bằng chứng giấy phép kinh doanh và chứng từ thuế hợp lệ, xác minh số tổng đài chính thức.")
                .build();
        assertThatThrownBy(() -> service.makeDecision("41", mismatched, "moderator@scamshield.vn"))
                .isInstanceOf(BadRequestException.class)
                .hasMessageContaining("Mã lý do");
    }
}
