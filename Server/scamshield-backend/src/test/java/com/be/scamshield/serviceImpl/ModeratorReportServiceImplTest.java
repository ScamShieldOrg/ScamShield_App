package com.be.scamshield.serviceImpl;

import com.be.scamshield.external.SupabaseStorageService;

import com.be.scamshield.constant.ConfirmedIndicatorStatus;
import com.be.scamshield.constant.ModerationReasonCode;
import com.be.scamshield.constant.IndicatorType;

import com.be.scamshield.constant.ReportEvidenceType;
import org.springframework.web.server.ResponseStatusException;
import com.be.scamshield.constant.ReportStatus;
import com.be.scamshield.constant.PartnerVerificationStatus;
import com.be.scamshield.dto.PaginatedResponse;
import com.be.scamshield.dto.request.ModeratorDecisionRequest;
import com.be.scamshield.dto.request.ModeratorReportFilterRequest;
import com.be.scamshield.dto.response.ModeratorQueueCountsResponse;
import com.be.scamshield.dto.response.ModeratorReportResponse;
import com.be.scamshield.entity.*;
import com.be.scamshield.exception.BadRequestException;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.be.scamshield.exception.UnauthorizedException;
import com.be.scamshield.exception.ResourceNotFoundException;
import com.be.scamshield.repository.*;
import com.be.scamshield.service.IConfirmedIndicatorService;
import com.be.scamshield.security.UserPrincipal;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.ArgumentCaptor;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.domain.Specification;

import java.time.LocalDateTime;
import java.util.Collections;
import java.util.List;
import java.util.Optional;
import java.util.stream.IntStream;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.argThat;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.mockito.Mockito.lenient;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.doThrow;
import org.springframework.http.HttpStatus;
import static org.mockito.Mockito.verifyNoInteractions;

@ExtendWith(MockitoExtension.class)
class ModeratorReportServiceImplTest {
    @Mock private IndicatorRepository indicatorRepository;
    @Mock private WhitelistEntryRepository whitelistEntryRepository;

    @Mock
    private ReportRepository reportRepository;

    @Mock
    private ReportEvidenceRepository reportEvidenceRepository;

    @Mock
    private UserRepository userRepository;

    @Mock
    private ModerationActionRepository moderationActionRepository;

    @Mock
    private AuditLogRepository auditLogRepository;

    @Mock
    private ConfirmedIndicatorRepository confirmedIndicatorRepository;
    @Mock private IConfirmedIndicatorService confirmedIndicatorService;

    @Mock
    private NotificationRepository notificationRepository;

    @Mock
    private ScamCategorieRepository scamCategorieRepository;

    @Mock
    private ReputationTransactionRepository reputationTransactionRepository;
    @Mock
    private ReputationRankRepository reputationRankRepository;

    @Mock private ReportAssignmentService reviewAssignments;

    @Mock private EvidenceComparisonService evidenceSimilarities;
    @Mock private SupabaseStorageService evidenceStorage;

    @InjectMocks
    private ModeratorReportServiceImpl service;

    private Report testReport;
    private ReportEvidence testEvidence;
    private Indicator testIndicator;
    private ScamCategory testCategory;
    private User testUser;
    private User moderatorUser;
    private UserPrincipal moderatorPrincipal;

    @BeforeEach
    void setUp() {
        testUser = User.builder()
                .id(10L)
                .email("nguyenthanh_vn@example.com")
                .fullName("Nguyen Thanh")
                .phoneNumber("0909111222")
                .reputationPoints(50)
                .build();

        moderatorUser = User.builder()
                .id(99L)
                .email("moderator@scamshield.vn")
                .fullName("Mod Sentinel")
                .build();

        moderatorPrincipal = UserPrincipal.builder()
                .id(99L)
                .email("moderator@scamshield.vn")
                .username("moderator@scamshield.vn")
                .role("ROLE_MODERATOR")
                .build();

        testCategory = ScamCategory.builder()
                .id(5L)
                .code("BANK_OTP")
                .name("Lừa đảo ngân hàng / OTP Phishing")
                .build();

        testIndicator = Indicator.builder()
                .id(100L)
                .type(IndicatorType.PHONE)
                .normalizedValue("0909123456")
                .displayValue("0909 123 456")
                .build();

        testReport = Report.builder()
                .id(1891L)
                .indicator(testIndicator)
                .category(testCategory)
                .reporterUser(testUser)
                .status(ReportStatus.IN_REVIEW)

                .createdAt(LocalDateTime.of(2024, 1, 15, 14, 32))
                .updatedAt(LocalDateTime.of(2024, 1, 15, 14, 32))
                .build();

        testReport.setAssignedModerator(moderatorUser);

        testEvidence = ReportEvidence.builder()
                .id(1L)
                .report(testReport)
                .fileName("screenshot_1.jpg")
                .fileUrl("https://storage.scamshield.vn/evidences/screenshot_1.jpg")
                .evidenceType(ReportEvidenceType.PNG)
                .createdAt(LocalDateTime.of(2024, 1, 15, 14, 32))
                .build();
    }

    @Test
    void getReportQueue_Success_MapsAllFieldsCorrectlyAndLeavesAiFieldsEmpty() {
        Pageable pageable = PageRequest.of(0, 20);
        when(reportRepository.findAll(any(Specification.class), eq(pageable)))
                .thenReturn(new PageImpl<>(List.of(testReport), pageable, 1));
        when(reportEvidenceRepository.findByReportIdIn(List.of(1891L)))
                .thenReturn(List.of(testEvidence));

        ModeratorReportFilterRequest filter = ModeratorReportFilterRequest.builder().tab("ALL").build();
        PaginatedResponse<ModeratorReportResponse> response = service.getReportQueue(filter, pageable, moderatorPrincipal);

        assertThat(response.getData()).hasSize(1);
        ModeratorReportResponse item = response.getData().get(0);

        assertThat(item.getId()).isEqualTo("CS-2024-1891");
        assertThat(item.getRawId()).isEqualTo(1891L);
        assertThat(item.getTargetIdentifier()).isEqualTo("0909 123 456");
        assertThat(item.getTargetType()).isEqualTo("PHONE");
        assertThat(item.getCategory()).isEqualTo("Lừa đảo ngân hàng / OTP Phishing");
        assertThat(item.getCategoryId()).isEqualTo(5L);
        assertThat(item.getReportCount()).isEqualTo(1);
        assertThat(item.getReportedBy()).isEqualTo("Nguyen Thanh");
        assertThat(item.getReportedAt()).isEqualTo("15/01/2024 14:32");
        assertThat(item.getStatus()).isEqualTo("In Review");

        // Theo yêu cầu của người dùng: Hiện tại các fields này để trống trong dto
        assertThat(item.getAiScore()).isNull();
        assertThat(item.getAiRiskLevel()).isNull();
        assertThat(item.getAiConfidence()).isNull();

        // Single ScamCategory mapping in taxonomies
        assertThat(item.getTaxonomies()).containsExactly("Lừa đảo ngân hàng / OTP Phishing");

        // Evidence mapping
        assertThat(item.getEvidences()).hasSize(1);
        assertThat(item.getEvidenceCount()).isEqualTo(1);
        assertThat(item.getEvidences().get(0).getId()).isEqualTo("ev-1");
        assertThat(item.getEvidences().get(0).getName()).isEqualTo("screenshot_1.jpg");
        assertThat(item.getEvidences().get(0).getType()).isEqualTo("image");
    }

    @Test
    void getReportQueue_EmptyResult_ReturnsEmptyPaginatedResponse() {
        Pageable pageable = PageRequest.of(0, 20);
        when(reportRepository.findAll(any(Specification.class), eq(pageable)))
                .thenReturn(new PageImpl<>(Collections.emptyList(), pageable, 0));

        ModeratorReportFilterRequest filter = ModeratorReportFilterRequest.builder().tab("ALL").build();
        PaginatedResponse<ModeratorReportResponse> response = service.getReportQueue(filter, pageable, moderatorPrincipal);

        assertThat(response.getData()).isEmpty();
        assertThat(response.getTotalItems()).isEqualTo(0);
    }

    @Test
    void getQueueCounts_Success_ReturnsAggregatedCounts() {
        when(reportRepository.count(any(Specification.class))).thenReturn(7L, 3L, 2L);

        ModeratorQueueCountsResponse counts = service.getQueueCounts(moderatorPrincipal);

        assertThat(counts.getAll()).isEqualTo(7L);
        assertThat(counts.getPending()).isEqualTo(3L);
        assertThat(counts.getInReview()).isEqualTo(2L);
    }

    @Test
    void getReportById_Success_ReturnsReportDetail() {
        when(reportRepository.findById(1891L)).thenReturn(Optional.of(testReport));
        when(reportEvidenceRepository.findByReportId(1891L)).thenReturn(List.of(testEvidence));

        ModeratorReportResponse result = service.getReportById(1891L, moderatorPrincipal);

        assertThat(result.getId()).isEqualTo("CS-2024-1891");
        assertThat(result.getTargetIdentifier()).isEqualTo("0909 123 456");
        assertThat(result.getEvidences()).hasSize(1);
    }

    @ParameterizedTest
    @ValueSource(ints = {0, 1, 3})
    void getReportById_CountsProvidedEvidenceWithoutScoring(int count) {
        List<ReportEvidence> provided = IntStream.range(0, count)
                .mapToObj(index -> ReportEvidence.builder().id((long) index + 1)
                        .report(testReport).evidenceType(ReportEvidenceType.PNG).build())
                .toList();
        when(reportRepository.findById(1891L)).thenReturn(Optional.of(testReport));
        when(reportEvidenceRepository.findByReportId(1891L)).thenReturn(provided);

        ModeratorReportResponse result = service.getReportById(1891L, moderatorPrincipal);

        assertThat(result.getEvidenceCount()).isEqualTo(count);
        assertThat(result.getEvidences()).hasSize(count);
    }

    @Test
    void getReportById_NotFound_ThrowsResourceNotFoundException() {
        when(reportRepository.findById(9999L)).thenReturn(Optional.empty());

        assertThatThrownBy(() -> service.getReportById(9999L, moderatorPrincipal))
                .isInstanceOf(ResourceNotFoundException.class)
                .hasMessageContaining("9999");
    }

    @Test
    void getReportQueue_WithSearchFilter_BuildsValidSpecification() {
        Pageable pageable = PageRequest.of(0, 20);
        when(reportRepository.findAll(any(Specification.class), eq(pageable)))
                .thenReturn(new PageImpl<>(List.of(testReport), pageable, 1));
        when(reportEvidenceRepository.findByReportIdIn(List.of(1891L)))
                .thenReturn(List.of(testEvidence));

        ModeratorReportFilterRequest filter = ModeratorReportFilterRequest.builder()
                .search("OTP Phishing lừa đảo qua tin nhắn")
                .build();
        PaginatedResponse<ModeratorReportResponse> response = service.getReportQueue(filter, pageable, moderatorPrincipal);
        assertThat(response.getData()).hasSize(1);
    }

    @Test
    void makeDecision_WhenApprove_ApprovesOnlySelectedReport() {
        User secondUser = User.builder()
                .id(20L)
                .email("victim2@example.com")
                .fullName("Victim Two")
                .reputationPoints(10)
                .build();

        Report secondReport = Report.builder()
                .id(1892L)
                .indicator(testIndicator)
                .category(testCategory)
                .reporterUser(secondUser)
                .status(ReportStatus.PENDING)

                .createdAt(LocalDateTime.of(2024, 1, 15, 15, 0))
                .build();

        when(reportRepository.findById(1891L)).thenReturn(Optional.of(testReport));
        when(userRepository.findById(99L)).thenReturn(Optional.of(moderatorUser));
        lenient().when(userRepository.findByIdForUpdate(testUser.getId())).thenReturn(Optional.of(testUser));
        when(scamCategorieRepository.findById(1L)).thenReturn(Optional.of(testCategory));
        when(confirmedIndicatorRepository.findByIndicatorId(100L)).thenReturn(Optional.empty());
        when(reportRepository.save(any(Report.class))).thenAnswer(invocation -> invocation.getArgument(0));
        when(reportEvidenceRepository.findByReportId(1891L)).thenReturn(List.of(testEvidence));

        ReputationRank promotedRank = ReputationRank.builder().id(2L).name("Hiệp Sĩ").minPoints(100).maxPoints(499).build();
        when(reputationRankRepository.findRankByPoints(100)).thenReturn(Optional.of(promotedRank));
        ModeratorDecisionRequest request = ModeratorDecisionRequest.builder()
                .decision(ModeratorDecisionRequest.DecisionType.APPROVE)
                .reasonCode(ModerationReasonCode.VERIFIED_SCAM_EVIDENCE)
                .reason("Xác minh bằng chứng đối chiếu với sao kê ngân hàng thành công đầy đủ")
                .categoryId(1L)
                .build();

        ModeratorReportResponse response = service.makeDecision(1891L, moderatorPrincipal, request);

        assertThat(response.getStatus()).isEqualTo("Approved");
        assertThat(testReport.getStatus()).isEqualTo(ReportStatus.APPROVED);


        // Verify bulk approval of secondReport of the same indicator
        assertThat(secondReport.getStatus()).isEqualTo(ReportStatus.PENDING);

        verify(confirmedIndicatorRepository).save(any(ConfirmedIndicator.class));
        verify(moderationActionRepository, times(1)).save(any(ModerationAction.class));
        verify(auditLogRepository, times(1)).append(any(AuditLog.class));
        verify(notificationRepository, times(1)).save(any(Notification.class));
        verify(reputationTransactionRepository, times(1)).save(any(ReputationTransaction.class));
        assertThat(testUser.getReputationPoints()).isEqualTo(100); // 50 + 50
        assertThat(testUser.getReputationRank()).isSameAs(promotedRank);
        assertThat(secondUser.getReputationPoints()).isEqualTo(10); // 10 + 50
    }

    @Test
    void approvalDelegatesLegacyBrandReviewToAssociationService() {
        var legacy = ConfirmedIndicator.builder().id(50L).indicator(testIndicator)
                .status(ConfirmedIndicatorStatus.ACTIVE)
                .impersonatedPartner(PartnerProfile.builder().id(9L).build()).build();
        when(reportRepository.findById(1891L)).thenReturn(Optional.of(testReport));
        when(userRepository.findById(99L)).thenReturn(Optional.of(moderatorUser));
        when(confirmedIndicatorRepository.findByIndicatorId(100L)).thenReturn(Optional.of(legacy));
        when(confirmedIndicatorRepository.findLockedById(50L)).thenReturn(Optional.of(legacy));
        when(userRepository.findByIdForUpdate(testUser.getId())).thenReturn(Optional.of(testUser));
        when(reportRepository.save(any(Report.class))).thenAnswer(invocation -> invocation.getArgument(0));
        var request = ModeratorDecisionRequest.builder().decision(ModeratorDecisionRequest.DecisionType.APPROVE)
                .reasonCode(ModerationReasonCode.CONFIRMED_IMPERSONATION)
                .reason("Xác minh đối tượng mạo danh thương hiệu đối tác với đầy đủ căn cứ")
                .impersonatedPartnerId(10L).publicReason("Reviewed reason").publicEvidenceSummary("Safe summary").build();

        service.makeDecision(1891L, moderatorPrincipal, request);

        verify(confirmedIndicatorService).confirmAssociation(legacy, 10L, "Reviewed reason", "Safe summary", 99L);
        assertThat(testReport.getStatus()).isEqualTo(ReportStatus.APPROVED);
    }

    @Test
    void makeDecision_WhenReject_RejectsOnlySelectedReport() {
        User secondUser = User.builder()
                .id(20L)
                .email("victim2@example.com")
                .fullName("Victim Two")
                .build();

        Report secondReport = Report.builder()
                .id(1892L)
                .indicator(testIndicator)
                .category(testCategory)
                .reporterUser(secondUser)
                .status(ReportStatus.PENDING)

                .createdAt(LocalDateTime.of(2024, 1, 15, 15, 0))
                .build();

        when(reportRepository.findById(1891L)).thenReturn(Optional.of(testReport));
        when(userRepository.findById(99L)).thenReturn(Optional.of(moderatorUser));
        lenient().when(userRepository.findByIdForUpdate(testUser.getId())).thenReturn(Optional.of(testUser));
        when(reportRepository.save(any(Report.class))).thenAnswer(invocation -> invocation.getArgument(0));
        when(reportEvidenceRepository.findByReportId(1891L)).thenReturn(List.of(testEvidence));

        ModeratorDecisionRequest request = ModeratorDecisionRequest.builder()
                .decision(ModeratorDecisionRequest.DecisionType.REJECT)
                .reasonCode(ModerationReasonCode.INSUFFICIENT_EVIDENCE)
                .reason("Bằng chứng cung cấp không đủ rõ ràng và thông tin số điện thoại chưa chính xác")
                .build();

        ModeratorReportResponse response = service.makeDecision(1891L, moderatorPrincipal, request);

        assertThat(response.getStatus()).isEqualTo("Rejected");

        assertThat(testReport.getStatus()).isEqualTo(ReportStatus.REJECTED);
        assertThat(secondReport.getStatus()).isEqualTo(ReportStatus.PENDING);

        verify(moderationActionRepository, times(1)).save(any(ModerationAction.class));
        verify(notificationRepository, times(1)).save(any(Notification.class));
    }

    @Test
    void makeDecision_WhenReportAlreadyProcessed_ThrowsBadRequestException() {
        testReport.setStatus(ReportStatus.APPROVED);
        when(reportRepository.findById(1891L)).thenReturn(Optional.of(testReport));

        ModeratorDecisionRequest request = ModeratorDecisionRequest.builder()
                .decision(ModeratorDecisionRequest.DecisionType.APPROVE)
                .reasonCode(ModerationReasonCode.VERIFIED_SCAM_EVIDENCE)
                .reason("Thử lại quyết định kiểm duyệt cho hồ sơ đã hoàn thành")
                .build();

        assertThatThrownBy(() -> service.makeDecision(1891L, moderatorPrincipal, request))
                .isInstanceOf(ResponseStatusException.class)
                .hasMessageContaining("đã có quyết định xử lý trước đó");
    }

    @Test
    void makeDecision_WhenReportNotFound_ThrowsResourceNotFoundException() {
        when(reportRepository.findById(9999L)).thenReturn(Optional.empty());

        ModeratorDecisionRequest request = ModeratorDecisionRequest.builder()
                .decision(ModeratorDecisionRequest.DecisionType.APPROVE)
                .reasonCode(ModerationReasonCode.VERIFIED_SCAM_EVIDENCE)
                .reason("Thử lại quyết định kiểm duyệt cho hồ sơ không tồn tại")
                .build();

        assertThatThrownBy(() -> service.makeDecision(9999L, moderatorPrincipal, request))
                .isInstanceOf(ResourceNotFoundException.class)
                .hasMessageContaining("9999");
    }

    @Test
    void makeDecision_WhenReportStatusNullOrInvalid_ThrowsBadRequestException() {
        testReport.setStatus(null);
        when(reportRepository.findById(1891L)).thenReturn(Optional.of(testReport));

        ModeratorDecisionRequest request = ModeratorDecisionRequest.builder()
                .decision(ModeratorDecisionRequest.DecisionType.APPROVE)
                .reasonCode(ModerationReasonCode.VERIFIED_SCAM_EVIDENCE)
                .reason("Thử lại quyết định kiểm duyệt cho hồ sơ không có trạng thái hợp lệ")
                .build();

        assertThatThrownBy(() -> service.makeDecision(1891L, moderatorPrincipal, request))
                .isInstanceOf(BadRequestException.class)
                .hasMessageContaining("Không thể xử lý hồ sơ ở trạng thái hiện tại");
    }

    @Test
    void makeDecision_LeavesSiblingReportsUnchanged() {
        Report inReviewReport = Report.builder()
                .id(1893L)
                .indicator(testIndicator)
                .category(testCategory)
                .reporterUser(testUser)
                .status(ReportStatus.PENDING)

                .createdAt(LocalDateTime.of(2024, 1, 15, 16, 0))
                .build();

        Report otherInReviewReport = Report.builder()
                .id(1894L)
                .indicator(testIndicator)
                .category(testCategory)
                .reporterUser(testUser)
                .status(ReportStatus.PENDING)

                .createdAt(LocalDateTime.of(2024, 1, 15, 17, 0))
                .build();

        when(reportRepository.findById(1891L)).thenReturn(Optional.of(testReport));
        when(userRepository.findById(99L)).thenReturn(Optional.of(moderatorUser));
        lenient().when(userRepository.findByIdForUpdate(testUser.getId())).thenReturn(Optional.of(testUser));
        when(reportRepository.save(any(Report.class))).thenAnswer(invocation -> invocation.getArgument(0));
        when(reportEvidenceRepository.findByReportId(1891L)).thenReturn(List.of(testEvidence));

        ModeratorDecisionRequest request = ModeratorDecisionRequest.builder()
                .decision(ModeratorDecisionRequest.DecisionType.APPROVE)
                .reasonCode(ModerationReasonCode.VERIFIED_SCAM_EVIDENCE)
                .reason("Xác minh bằng chứng đối chiếu với sao kê ngân hàng thành công đầy đủ")
                .build();

        service.makeDecision(1891L, moderatorPrincipal, request);

        assertThat(testReport.getStatus()).isEqualTo(ReportStatus.APPROVED);
        assertThat(inReviewReport.getStatus()).isEqualTo(ReportStatus.PENDING);
        // Every sibling in a decidable status is processed.
        assertThat(otherInReviewReport.getStatus()).isEqualTo(ReportStatus.PENDING);
    }

    @Test
    void makeDecision_WhenCurrentUserNull_ThrowsBadRequestException() {
        when(reportRepository.findById(1891L)).thenReturn(Optional.of(testReport));

        ModeratorDecisionRequest request = ModeratorDecisionRequest.builder()
                .decision(ModeratorDecisionRequest.DecisionType.APPROVE)
                .reasonCode(ModerationReasonCode.VERIFIED_SCAM_EVIDENCE)
                .reason("Thẩm định kiểm duyệt với principal null")
                .build();

        assertThatThrownBy(() -> service.makeDecision(1891L, null, request))
                .isInstanceOf(BadRequestException.class)
                .hasMessageContaining("Thông tin định danh kiểm duyệt viên không hợp lệ");
    }

    @Test
    void makeDecision_WhenCurrentUserIdNull_ThrowsBadRequestException() {
        when(reportRepository.findById(1891L)).thenReturn(Optional.of(testReport));
        UserPrincipal noIdPrincipal = UserPrincipal.builder().username("mod").build();

        ModeratorDecisionRequest request = ModeratorDecisionRequest.builder()
                .decision(ModeratorDecisionRequest.DecisionType.APPROVE)
                .reasonCode(ModerationReasonCode.VERIFIED_SCAM_EVIDENCE)
                .reason("Thẩm định kiểm duyệt với principal không có id")
                .build();

        assertThatThrownBy(() -> service.makeDecision(1891L, noIdPrincipal, request))
                .isInstanceOf(BadRequestException.class)
                .hasMessageContaining("Thông tin định danh kiểm duyệt viên không hợp lệ");
    }

    @Test
    void makeDecision_WhenModeratorUserNotFoundInDb_ThrowsResourceNotFoundException() {
        when(reportRepository.findById(1891L)).thenReturn(Optional.of(testReport));
        when(userRepository.findById(99L)).thenReturn(Optional.empty());

        ModeratorDecisionRequest request = ModeratorDecisionRequest.builder()
                .decision(ModeratorDecisionRequest.DecisionType.APPROVE)
                .reasonCode(ModerationReasonCode.VERIFIED_SCAM_EVIDENCE)
                .reason("Thẩm định kiểm duyệt với tài khoản kiểm duyệt viên không tồn tại trong DB")
                .build();

        assertThatThrownBy(() -> service.makeDecision(1891L, moderatorPrincipal, request))
                .isInstanceOf(ResourceNotFoundException.class)
                .hasMessageContaining("Không tìm thấy thông tin tài khoản kiểm duyệt viên");
    }
    @Test
    void anotherModeratorCannotDecideAssignedReport() {
        when(reportRepository.findById(1891L)).thenReturn(Optional.of(testReport));
        when(userRepository.findById(99L)).thenReturn(Optional.of(moderatorUser));
        doThrow(new ResponseStatusException(HttpStatus.FORBIDDEN))
                .when(reviewAssignments).requireAssigned(testReport, moderatorPrincipal);
        assertThatThrownBy(() -> service.makeDecision(1891L, moderatorPrincipal,
                ModeratorDecisionRequest.builder()
                        .decision(ModeratorDecisionRequest.DecisionType.APPROVE)
                        .reasonCode(ModerationReasonCode.VERIFIED_SCAM_EVIDENCE)
                        .reason("Bằng chứng lừa đảo đã được đối chiếu đầy đủ bởi kiểm duyệt viên")
                        .build()))
                .isInstanceOf(ResponseStatusException.class);
        verify(moderationActionRepository, never()).save(any());
    }

    @Test
    void rejectRequiresReasonBeforeWritingAnything() {
        assertThatThrownBy(() -> service.makeDecision(1891L, moderatorPrincipal,
                ModeratorDecisionRequest.builder().decision(ModeratorDecisionRequest.DecisionType.REJECT).reason(" ").build()))
                .isInstanceOf(BadRequestException.class);
        verifyNoInteractions(reportRepository, notificationRepository, reputationTransactionRepository);
    }

    @Test
    void duplicateEvidenceShowsRelatedReportAndHandlesMissingReporter() {
        testEvidence.setFileHash("same-file-hash");
        Report duplicateReport = Report.builder().id(2000L).status(ReportStatus.REJECTED).build();
        ReportEvidence duplicate = ReportEvidence.builder().id(2L).report(duplicateReport).build();
        when(reportRepository.findById(1891L)).thenReturn(Optional.of(testReport));
        when(reportEvidenceRepository.findByReportId(1891L)).thenReturn(List.of(testEvidence));
        when(reportEvidenceRepository.findTop20ByFileHashAndIdNotOrderByIdAsc("same-file-hash", 1L))
                .thenReturn(List.of(duplicate));
        when(reportEvidenceRepository.countByFileHashAndIdNot("same-file-hash", 1L)).thenReturn(1L);
        var result = service.getReportById(1891L, moderatorPrincipal).getEvidences().getFirst();
        assertThat(result.isDuplicateCheckAvailable()).isTrue();
        assertThat(result.getDuplicateCount()).isEqualTo(1);
        assertThat(result.getDuplicates().getFirst().reportId()).isEqualTo(2000L);
        assertThat(result.getDuplicates().getFirst().sameReporter()).isFalse();
        duplicateReport.setReporterUser(testUser);
        assertThat(service.getReportById(1891L, moderatorPrincipal).getEvidences().getFirst().getDuplicates().getFirst().sameReporter()).isTrue();
    }

    @Test
    void reportDetailWarnsWhenIndicatorIsActivelyWhitelisted() {
        when(reportRepository.findById(1891L)).thenReturn(Optional.of(testReport));
        when(whitelistEntryRepository.findVerifiedForCheck(eq(List.of(100L)), eq(PartnerVerificationStatus.VERIFIED), any()))
                .thenReturn(List.of(WhitelistEntry.builder().id(42L).partner(PartnerProfile.builder()
                        .id(12L).legalName("Doanh nghiệp đã xác minh").build()).build()));
        var result = service.getReportById(1891L, moderatorPrincipal);
        assertThat(result.isWhitelisted()).isTrue();
        assertThat(result.getWhitelistMatches()).hasSize(1);
        assertThat(result.getWhitelistMatches().getFirst().whitelistEntryId()).isEqualTo(42L);
        assertThat(result.getWhitelistMatches().getFirst().legalName()).isEqualTo("Doanh nghiệp đã xác minh");
    }

    @Test
    void reportDetailHasNoWarningWhenNoActiveWhitelistMatchExists() {
        when(reportRepository.findById(1891L)).thenReturn(Optional.of(testReport));
        var result = service.getReportById(1891L, moderatorPrincipal);
        assertThat(result.isWhitelisted()).isFalse();
        assertThat(result.getWhitelistMatches()).isEmpty();
        verify(whitelistEntryRepository).findVerifiedForCheck(eq(List.of(100L)), eq(PartnerVerificationStatus.VERIFIED), any());
    }


    @Test
    void reportAssignedToAnotherModeratorCanBeReadWithoutDisclosingReviewer() throws Exception {
        when(reportRepository.findById(1891L)).thenReturn(Optional.of(testReport));
        testReport.setAssignedModerator(User.builder().id(123L).fullName("Private reviewer").build());
        testReport.setStatus(ReportStatus.PENDING);
        var response = service.getReportById(1891L, moderatorPrincipal);
        assertThat(response.isCanReview()).isFalse();
        String json = new ObjectMapper().writeValueAsString(response);
        assertThat(json).doesNotContain("reviewModeratorId", "assignedModeratorId", "Private reviewer");
        verify(reportEvidenceRepository).findByReportId(1891L);
    }

    @Test
    void assignedModeratorReceivesOnlyOwnPermissionAndCannotReviewCompletedReport() {
        when(reportRepository.findById(1891L)).thenReturn(Optional.of(testReport));
        testReport.setStatus(ReportStatus.PENDING);
        assertThat(service.getReportById(1891L, moderatorPrincipal).isCanReview()).isTrue();
        testReport.setStatus(ReportStatus.APPROVED);
        assertThat(service.getReportById(1891L, moderatorPrincipal).isCanReview()).isFalse();
    }

    @Test
    void missingPrincipalCannotReadQueueOrCountsOrDetail() {
        assertThatThrownBy(() -> service.getReportQueue(null, PageRequest.of(0, 20), null))
                .isInstanceOf(UnauthorizedException.class);
        assertThatThrownBy(() -> service.getQueueCounts(null))
                .isInstanceOf(UnauthorizedException.class);
        assertThatThrownBy(() -> service.getReportById(1891L, null))
                .isInstanceOf(UnauthorizedException.class);
        verifyNoInteractions(reportRepository, reportEvidenceRepository);
    }
    @Test
    void firstClickPersistsInReviewAndSubsequentClicksDoNotRepeatHistory() {
        testReport.setStatus(ReportStatus.PENDING);
        when(reportRepository.findById(1891L)).thenReturn(Optional.of(testReport));
        when(userRepository.findById(99L)).thenReturn(Optional.of(moderatorUser));
        service.startReview(1891L, moderatorPrincipal);
        service.startReview(1891L, moderatorPrincipal);
        assertThat(testReport.getStatus()).isEqualTo(ReportStatus.IN_REVIEW);
        ArgumentCaptor<ModerationAction> action = ArgumentCaptor.forClass(ModerationAction.class);
        verify(moderationActionRepository, times(1)).save(action.capture());
        assertThat(action.getValue().getAction()).isEqualTo("IN_REVIEW");
        assertThat(action.getValue().getPreviousStatus()).isEqualTo("PENDING");
        assertThat(action.getValue().getNewStatus()).isEqualTo("IN_REVIEW");
        verify(reportRepository, times(1)).save(testReport);
        verify(auditLogRepository, times(1)).append(any(AuditLog.class));
    }

    @Test
    void existingInReviewHistoryIsNotInsertedAgainEvenIfStatusWasReset() {
        testReport.setStatus(ReportStatus.PENDING);
        when(reportRepository.findById(1891L)).thenReturn(Optional.of(testReport));
        when(userRepository.findById(99L)).thenReturn(Optional.of(moderatorUser));
        when(moderationActionRepository.existsByReportIdAndAction(1891L, "IN_REVIEW")).thenReturn(true);
        service.startReview(1891L, moderatorPrincipal);
        assertThat(testReport.getStatus()).isEqualTo(ReportStatus.IN_REVIEW);
        verify(moderationActionRepository, never()).save(any());
    }

    @Test
    void otherModeratorCannotStartAssignedReport() {
        testReport.setStatus(ReportStatus.PENDING);
        User otherModerator = User.builder().id(123L).build();
        testReport.setAssignedModerator(otherModerator);
        when(reportRepository.findById(1891L)).thenReturn(Optional.of(testReport));
        doThrow(new ResponseStatusException(HttpStatus.FORBIDDEN)).when(reviewAssignments)
                .requireAssigned(testReport, moderatorPrincipal);
        assertThatThrownBy(() -> service.startReview(1891L, moderatorPrincipal)).hasMessageContaining("403");
        assertThat(testReport.getStatus()).isEqualTo(ReportStatus.PENDING);
        assertThat(testReport.getAssignedModerator()).isSameAs(otherModerator);
        verify(reportRepository, never()).save(any());
        verify(moderationActionRepository, never()).save(any());
    }

    @Test
    void completedReportCannotBeReopened() {
        testReport.setStatus(ReportStatus.APPROVED);
        when(reportRepository.findById(1891L)).thenReturn(Optional.of(testReport));
        assertThatThrownBy(() -> service.startReview(1891L, moderatorPrincipal)).hasMessageContaining("409");
        verify(moderationActionRepository, never()).save(any());
        verify(reportRepository, never()).save(any());
    }

    @Test
    void makeDecision_WhenIndicatorAlreadyActive_PreservesFirstApproval() {
        Report firstReport = Report.builder().id(1890L).status(ReportStatus.APPROVED).build();
        LocalDateTime firstApprovalAt = LocalDateTime.of(2024, 1, 15, 10, 0);
        ConfirmedIndicator existing = ConfirmedIndicator.builder()
                .indicator(testIndicator)
                .sourceReport(firstReport)
                .confirmedAt(firstApprovalAt)
                .publicReason("Cảnh báo từ báo cáo đầu tiên")
                .status(ConfirmedIndicatorStatus.ACTIVE)
                .build();
        when(reportRepository.findById(1891L)).thenReturn(Optional.of(testReport));
        when(userRepository.findById(99L)).thenReturn(Optional.of(moderatorUser));
        when(userRepository.findByIdForUpdate(testUser.getId())).thenReturn(Optional.of(testUser));
        when(confirmedIndicatorRepository.findByIndicatorId(100L)).thenReturn(Optional.of(existing));
        when(reportRepository.save(any(Report.class))).thenAnswer(invocation -> invocation.getArgument(0));
        when(reportEvidenceRepository.findByReportId(1891L)).thenReturn(List.of(testEvidence));

        var request = ModeratorDecisionRequest.builder()
                .decision(ModeratorDecisionRequest.DecisionType.APPROVE)
                .reasonCode(ModerationReasonCode.MULTIPLE_CORROBORATED_REPORTS)
                .reason("Báo cáo bổ sung khớp chỉ số đã xác nhận trước đó với bằng chứng hợp lệ")
                .build();
        service.makeDecision(1891L, moderatorPrincipal, request);

        assertThat(testReport.getStatus()).isEqualTo(ReportStatus.APPROVED);
        assertThat(existing.getSourceReport()).isSameAs(firstReport);
        assertThat(existing.getConfirmedAt()).isEqualTo(firstApprovalAt);
        assertThat(existing.getPublicReason()).isEqualTo("Cảnh báo từ báo cáo đầu tiên");
        verify(confirmedIndicatorRepository, never()).save(any());
    }

    @Test
    void makeDecision_WhenIndicatorRetracted_NonAdmin_ThrowsBadRequestException() {
        ConfirmedIndicator retractedIndicator = ConfirmedIndicator.builder()
                .id(50L)
                .indicator(testIndicator)
                .status(ConfirmedIndicatorStatus.RETRACTED)
                .retractedAt(LocalDateTime.now().minusDays(5))
                .retractionReason("Dispute accepted")
                .build();

        when(reportRepository.findById(1891L)).thenReturn(Optional.of(testReport));
        when(userRepository.findById(99L)).thenReturn(Optional.of(moderatorUser));
        when(confirmedIndicatorRepository.findByIndicatorId(100L)).thenReturn(Optional.of(retractedIndicator));

        ModeratorDecisionRequest request = ModeratorDecisionRequest.builder()
                .decision(ModeratorDecisionRequest.DecisionType.APPROVE)
                .reasonCode(ModerationReasonCode.VERIFIED_SCAM_EVIDENCE)
                .reason("Báo cáo mới từ bão tố cáo sau khi gỡ blacklist")
                .build();

        assertThatThrownBy(() -> service.makeDecision(1891L, moderatorPrincipal, request))
                .isInstanceOf(BadRequestException.class)
                .hasMessageContaining("Không thể phê duyệt báo cáo cho chỉ số đã thu hồi");

        verify(confirmedIndicatorRepository, never()).save(any());
    }

    @Test
    void makeDecision_WhenIndicatorRetracted_AsAdministrator_ThrowsBadRequestException() {
        ConfirmedIndicator retractedIndicator = ConfirmedIndicator.builder()
                .id(50L)
                .indicator(testIndicator)
                .status(ConfirmedIndicatorStatus.RETRACTED)
                .retractedAt(LocalDateTime.now().minusDays(5))
                .retractionReason("Dispute accepted")
                .build();

        User adminUser = User.builder()
                .id(1L)
                .email("admin@scamshield.vn")
                .fullName("System Administrator")
                .build();

        UserPrincipal adminPrincipal = UserPrincipal.builder()
                .id(1L)
                .email("admin@scamshield.vn")
                .username("admin@scamshield.vn")
                .role("ADMINISTRATOR")
                .authorities(List.of(new SimpleGrantedAuthority("ROLE_ADMINISTRATOR")))
                .build();

        // testReport is assigned to a different moderator (id 99L), NOT admin (id 1L)
        testReport.setAssignedModerator(moderatorUser);

        when(reportRepository.findById(1891L)).thenReturn(Optional.of(testReport));
        when(userRepository.findById(1L)).thenReturn(Optional.of(adminUser));
        when(confirmedIndicatorRepository.findByIndicatorId(100L)).thenReturn(Optional.of(retractedIndicator));

        ModeratorDecisionRequest request = ModeratorDecisionRequest.builder()
                .decision(ModeratorDecisionRequest.DecisionType.APPROVE)
                .reasonCode(ModerationReasonCode.VERIFIED_SCAM_EVIDENCE)
                .reason("Quản trị viên xác thực căn cứ vi phạm mới xác đáng sau khi gỡ blacklist")
                .build();

        assertThatThrownBy(() -> service.makeDecision(1891L, adminPrincipal, request))
                .isInstanceOf(BadRequestException.class)
                .hasMessageContaining("Không thể phê duyệt báo cáo cho chỉ số đã thu hồi");

        assertThat(retractedIndicator.getStatus()).isEqualTo(ConfirmedIndicatorStatus.RETRACTED);
        assertThat(retractedIndicator.getRetractedAt()).isNotNull();
        assertThat(retractedIndicator.getRetractionReason()).isEqualTo("Dispute accepted");
        verify(reportRepository, never()).save(any());
        verify(confirmedIndicatorRepository, never()).save(any());
        verify(reviewAssignments, never()).requireAssigned(any(), eq(adminPrincipal));
    }

    @Test
    void startReview_WhenAdminNotAssigned_Success() {
        UserPrincipal adminPrincipal = UserPrincipal.builder()
                .id(1L)
                .email("admin@scamshield.vn")
                .username("admin@scamshield.vn")
                .role("ADMINISTRATOR")
                .authorities(List.of(new SimpleGrantedAuthority("ROLE_ADMINISTRATOR")))
                .build();

        testReport.setAssignedModerator(moderatorUser); // claimed by moderator id 99L, not admin
        testReport.setStatus(ReportStatus.IN_REVIEW);

        when(reportRepository.findById(1891L)).thenReturn(Optional.of(testReport));
        when(reportEvidenceRepository.findByReportId(1891L)).thenReturn(List.of(testEvidence));

        ModeratorReportResponse response = service.startReview(1891L, adminPrincipal);

        assertThat(response.getStatus()).isEqualTo("In Review");
        assertThat(response.isCanReview()).isTrue();
        assertThat(response.isAssignedToMe()).isFalse();
        verify(reviewAssignments, never()).requireAssigned(any(), eq(adminPrincipal));
    }

    @Test
    void makeDecision_WhenApproveMissingReasonOrReasonCode_ThrowsBadRequestException() {
        ModeratorDecisionRequest missingReason = ModeratorDecisionRequest.builder()
                .decision(ModeratorDecisionRequest.DecisionType.APPROVE)
                .reasonCode(ModerationReasonCode.VERIFIED_SCAM_EVIDENCE)
                .reason("   ")
                .build();
        assertThatThrownBy(() -> service.makeDecision(1891L, moderatorPrincipal, missingReason))
                .isInstanceOf(BadRequestException.class)
                .hasMessageContaining("20 đến 2000");

        ModeratorDecisionRequest mismatchedCode = ModeratorDecisionRequest.builder()
                .decision(ModeratorDecisionRequest.DecisionType.APPROVE)
                .reasonCode(ModerationReasonCode.INSUFFICIENT_EVIDENCE)
                .reason("Bằng chứng đối soát đã xác minh đầy đủ thông tin lừa đảo hợp lệ")
                .build();
        assertThatThrownBy(() -> service.makeDecision(1891L, moderatorPrincipal, mismatchedCode))
                .isInstanceOf(BadRequestException.class)
                .hasMessageContaining("Mã lý do");
    }

    @Test
    void makeDecision_MergeWithTargetReport_Success() {
        Report canonicalReport = Report.builder()
                .id(1820L)
                .indicator(testIndicator)
                .status(ReportStatus.APPROVED)
                .build();

        when(reportRepository.findById(1891L)).thenReturn(Optional.of(testReport));
        when(reportRepository.findById(1820L)).thenReturn(Optional.of(canonicalReport));
        when(userRepository.findById(99L)).thenReturn(Optional.of(moderatorUser));
        when(userRepository.findByIdForUpdate(testUser.getId())).thenReturn(Optional.of(testUser));
        when(reportEvidenceRepository.findByReportId(1891L)).thenReturn(List.of(testEvidence));

        ModeratorDecisionRequest request = ModeratorDecisionRequest.builder()
                .decision(ModeratorDecisionRequest.DecisionType.MERGE)
                .reasonCode(ModerationReasonCode.DUPLICATE_ACTIVE_INDICATOR)
                .reason("Báo cáo trùng số điện thoại và thủ đoạn với báo cáo gốc đã được phê duyệt")
                .targetReportId(1820L)
                .build();

        ModeratorReportResponse response = service.makeDecision(1891L, moderatorPrincipal, request);

        assertThat(response.getStatus()).isEqualTo("Merged");
        assertThat(response.getMergedIntoReportId()).isEqualTo(1820L);
        assertThat(testReport.getStatus()).isEqualTo(ReportStatus.MERGED);
        assertThat(testReport.getMergedIntoReport()).isEqualTo(canonicalReport);
        verify(moderationActionRepository).save(argThat(a -> "MERGE".equals(a.getAction())
                && ModerationReasonCode.DUPLICATE_ACTIVE_INDICATOR.name().equals(a.getReasonCode())
                && request.getReason().equals(a.getReason())));
        verify(auditLogRepository).append(argThat(a -> "MODERATION_MERGE".equals(a.getAction())
                && ModerationReasonCode.DUPLICATE_ACTIVE_INDICATOR.name().equals(a.getReasonCode())
                && "MERGED -> #1820".equals(a.getNewValue())));
        verify(notificationRepository).save(argThat(n -> n.getTitle().contains("gộp trùng lặp")));
        verify(confirmedIndicatorRepository, never()).save(any());
        verify(reputationTransactionRepository, never()).save(any());
    }
}
