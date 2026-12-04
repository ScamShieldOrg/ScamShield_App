package com.be.scamshield.serviceImpl;

import com.be.scamshield.config.EvidenceAnalysisProperties;
import com.be.scamshield.config.ReportPrivacyProperties;
import com.be.scamshield.constant.AbuseEscalationDecision;
import com.be.scamshield.constant.AbuseFlagStatus;
import com.be.scamshield.constant.AbuseFlagType;
import com.be.scamshield.constant.ModerationReasonCode;
import com.be.scamshield.dto.admin.AdminAbuseEscalationDetailResponse;
import com.be.scamshield.dto.admin.AdminAbuseEscalationResponse;
import com.be.scamshield.dto.request.CreateAbuseEscalationRequest;
import com.be.scamshield.dto.request.CreateReportRequest;
import com.be.scamshield.dto.request.DecideAbuseEscalationRequest;
import com.be.scamshield.dto.request.ModeratorDecisionRequest;
import com.be.scamshield.dto.response.ModeratorAbuseEscalationResponse;
import com.be.scamshield.dto.response.ModeratorAbuseSuspectResponse;
import com.be.scamshield.dto.response.ReportResponse;
import com.be.scamshield.entity.ReputationRank;
import com.be.scamshield.entity.Role;
import com.be.scamshield.entity.ScamCategory;
import com.be.scamshield.entity.User;
import com.be.scamshield.exception.BadRequestException;
import com.be.scamshield.external.SupabaseStorageService;
import com.be.scamshield.repository.UserRepository;
import com.be.scamshield.security.UserPrincipal;
import com.be.scamshield.service.IConfirmedIndicatorService;
import com.be.scamshield.support.PostgresIntegrationTest;
import jakarta.persistence.EntityManager;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.data.jpa.test.autoconfigure.DataJpaTest;
import org.springframework.context.annotation.Import;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.bean.override.mockito.MockitoBean;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDateTime;
import java.time.ZoneOffset;
import java.util.HexFormat;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.when;

@DataJpaTest(
        showSql = false,
        properties = {
                "spring.test.database.replace=none",
                "app.report.submission-limit.per-five-minutes=10",
                "app.report.submission-limit.per-day=20"
        }
)
@ActiveProfiles("test")
@Import({
        ReportServiceImpl.class,
        ReportPrivacyProperties.class,
        ModeratorReportServiceImpl.class,
        EvidenceComparisonService.class,
        EvidenceAnalysisProperties.class,
        ModeratorAbuseSuspectServiceImpl.class,
        ModeratorAbuseEscalationServiceImpl.class,
        AdminAbuseEscalationServiceImpl.class
})
class AbuseFlowEndToEndIntegrationTest extends PostgresIntegrationTest {

    @Autowired private EntityManager em;
    @Autowired private ReportServiceImpl reportService;
    @Autowired private ModeratorReportServiceImpl moderatorReportService;
    @Autowired private ModeratorAbuseSuspectServiceImpl suspectService;
    @Autowired private ModeratorAbuseEscalationServiceImpl moderatorEscalationService;
    @Autowired private AdminAbuseEscalationServiceImpl adminEscalationService;
    @Autowired private UserRepository userRepository;

    @MockitoBean private SupabaseStorageService storage;
    @MockitoBean private ReportAssignmentService assignments;
    @MockitoBean private EvidenceAnalysisQueueService evidenceAnalysis;
    @MockitoBean private IConfirmedIndicatorService confirmedIndicators;
    @MockitoBean private BlacklistLookupCacheService blacklistCache;
    @MockitoBean private Clock applicationClock;

    @Test
    void fullEndUserToModeratorToAdminAbuseFlow() throws Exception {
        Instant fixedInstant = Instant.now().plusSeconds(5);
        when(applicationClock.instant()).thenReturn(fixedInstant);
        when(applicationClock.getZone()).thenReturn(java.time.ZoneId.systemDefault());

        when(storage.calculateHash(any(byte[].class))).thenAnswer(inv -> {
            byte[] bytes = inv.getArgument(0);
            byte[] digest = MessageDigest.getInstance("SHA-256").digest(bytes);
            return HexFormat.of().formatHex(digest);
        });
        when(storage.uploadFile(any(), anyString())).thenAnswer(inv -> {
            var file = inv.getArgument(0, org.springframework.web.multipart.MultipartFile.class);
            byte[] bytes = file.getBytes();
            String hash = HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(bytes));
            String url = "https://storage.test/evidences/" + file.getOriginalFilename();
            return new SupabaseStorageService.UploadResult(url, hash, "evidences/" + file.getOriginalFilename(), file.getOriginalFilename());
        });
        when(storage.createReportEvidenceReadUrl(anyString())).thenAnswer(inv -> inv.getArgument(0));

        LocalDateTime now = LocalDateTime.now();
        Role userRole = Role.builder().name("REGISTERED_USER").description("User").build();
        Role modRole = Role.builder().name("MODERATOR").description("Mod").build();
        Role adminRole = Role.builder().name("ADMINISTRATOR").description("Admin").build();
        em.persist(userRole);
        em.persist(modRole);
        em.persist(adminRole);

        ReputationRank rank = ReputationRank.builder().name("Tân Binh").minPoints(0).maxPoints(99).description("New").build();
        em.persist(rank);

        ScamCategory category = ScamCategory.builder()
                .code("VIEC_LAM").name("Lừa đảo việc làm").description("Cộng tác viên ảo")
                .version(1).isActive(true).createdAt(now).updatedAt(now).build();
        em.persist(category);

        User endUser = User.builder()
                .fullName("Nguyễn End User").email("enduser.e2e@test.vn").phoneNumber("0900000001")
                .passwordHash("hash").role(userRole).reputationRank(rank)
                .status("ACTIVE").reputationPoints(0).isPhoneVerified(true)
                .createdAt(now).updatedAt(now).build();
        User moderator = User.builder()
                .fullName("Mod E2E").email("mod.e2e@test.vn").phoneNumber("0900000002")
                .passwordHash("hash").role(modRole).reputationRank(rank)
                .status("ACTIVE").reputationPoints(100).isPhoneVerified(true)
                .createdAt(now).updatedAt(now).build();
        User admin = User.builder()
                .fullName("Admin E2E").email("admin.e2e@test.vn").phoneNumber("0900000003")
                .passwordHash("hash").role(adminRole).reputationRank(rank)
                .status("ACTIVE").reputationPoints(999).isPhoneVerified(true)
                .createdAt(now).updatedAt(now).build();
        em.persist(endUser);
        em.persist(moderator);
        em.persist(admin);
        em.flush();

        UserPrincipal endUserPrincipal = UserPrincipal.create(endUser);
        UserPrincipal modPrincipal = UserPrincipal.create(moderator);
        UserPrincipal adminPrincipal = UserPrincipal.create(admin);

        byte[] proof1Bytes = "proof-image-1-content".getBytes(StandardCharsets.UTF_8);
        MockMultipartFile proof1 = new MockMultipartFile("files", "proof1.png", "image/png", proof1Bytes);
        MockMultipartFile proof2 = new MockMultipartFile("files", "proof2.png", "image/png", "proof-image-2".getBytes(StandardCharsets.UTF_8));
        MockMultipartFile proof1New = new MockMultipartFile("files", "proof1-new.png", "image/png", "proof-image-1-new-evidence".getBytes(StandardCharsets.UTF_8));
        MockMultipartFile proof3 = new MockMultipartFile("files", "proof3.png", "image/png", "proof-image-3".getBytes(StandardCharsets.UTF_8));
        MockMultipartFile proof4 = new MockMultipartFile("files", "proof4.png", "image/png", "proof-image-4".getBytes(StandardCharsets.UTF_8));

        // 1. User mới gửi 2 báo cáo bình thường -> KHÔNG bị đưa vào diện nghi ngờ
        ReportResponse r1 = reportService.createReport(
                reportReq("0911111111", "Số này gọi giả danh nhân viên giao hàng yêu cầu chuyển khoản trước."),
                List.of(proof1), endUserPrincipal);
        ReportResponse r2 = reportService.createReport(
                reportReq("0922222222", "Số này nhắn tin trúng thưởng yêu cầu đóng phí."),
                List.of(proof2), endUserPrincipal);
        em.flush();

        assertThat(suspectService.getSuspects("PENDING", null))
                .extracting(ModeratorAbuseSuspectResponse::getUserId)
                .doesNotContain(endUser.getId());

        // 2a. Gửi lại báo cáo giống đối tượng khi đang PENDING (chỉ sửa vài chữ) -> BỊ CHẶN
        assertThatThrownBy(() -> reportService.createReport(
                reportReq("0911111111", "Số này gọi giả danh nhân viên giao hàng yêu cầu chuyển khoản trước nhé!"),
                List.of(proof1New), endUserPrincipal))
                .isInstanceOf(BadRequestException.class)
                .hasMessageContaining("đang được xem xét");

        // 2b. Moderator nhận duyệt (startReview -> IN_REVIEW) và từ chối r1 vì thiếu bằng chứng
        moderatorReportService.startReview(r1.getId(), modPrincipal);
        moderatorReportService.makeDecision(r1.getId(), modPrincipal, rejectReq("Ảnh chụp không rõ nội dung giao dịch và thiếu bằng chứng xác thực"));
        em.flush();

        // 2c. User gửi lại r1 với mô tả sửa vài chữ NHƯNG dùng lại đúng ảnh proof1 đã bị REJECT -> BỊ CHẶN
        assertThatThrownBy(() -> reportService.createReport(
                reportReq("0911111111", "Số này gọi giả danh nhân viên giao hàng yêu cầu chuyển khoản trước (gửi lại)"),
                List.of(proof1), endUserPrincipal))
                .isInstanceOf(BadRequestException.class)
                .hasMessageContaining("cùng tệp bằng chứng đã bị từ chối");

        // 2d. User đổi ảnh mới proof1New NHƯNG giữ nguyên mô tả giống hệt báo cáo đã bị REJECT -> BỊ CHẶN
        assertThatThrownBy(() -> reportService.createReport(
                reportReq("0911111111", "   số này gọi giả danh nhân viên giao hàng yêu cầu chuyển khoản trước.  "),
                List.of(proof1New), endUserPrincipal))
                .isInstanceOf(BadRequestException.class)
                .hasMessageContaining("giống hệt báo cáo đã bị từ chối");

        // 2e. User đổi ảnh mới proof1New VÀ cập nhật mô tả mới cho đối tượng cũ -> ĐƯỢC PHÉP gửi lại (r3)
        ReportResponse r3 = reportService.createReport(
                reportReq("0911111111", "Gửi lại kèm ảnh mới chụp màn hình cuộc gọi."),
                List.of(proof1New), endUserPrincipal);

        // 3. User tiếp tục spam thêm báo cáo khác nhau hoàn toàn & vô căn cứ (r4, r5)
        ReportResponse r4 = reportService.createReport(
                reportReq("0933333333", "Báo cáo spam vô căn cứ đối tượng 3."),
                List.of(proof3), endUserPrincipal);
        ReportResponse r5 = reportService.createReport(
                reportReq("0944444444", "Báo cáo spam vô căn cứ đối tượng 4."),
                List.of(proof4), endUserPrincipal);
        em.flush();

        // Moderator nhận duyệt và từ chối thêm r2 và r4 (tổng 3/3 báo cáo đã duyệt bị từ chối = 100%, 5 báo cáo trong 24h)
        moderatorReportService.startReview(r2.getId(), modPrincipal);
        moderatorReportService.makeDecision(r2.getId(), modPrincipal, rejectReq("Không đủ bằng chứng xác thực đối tượng lừa đảo"));
        moderatorReportService.startReview(r4.getId(), modPrincipal);
        moderatorReportService.makeDecision(r4.getId(), modPrincipal, rejectReq("Nội dung báo cáo vô căn cứ, không có dấu hiệu lừa đảo"));
        em.flush();

        List<ModeratorAbuseSuspectResponse> pendingSuspects = suspectService.getSuspects("PENDING", null);
        assertThat(pendingSuspects).hasSize(1);
        ModeratorAbuseSuspectResponse suspect = pendingSuspects.getFirst();
        assertThat(suspect.getUserId()).isEqualTo(endUser.getId());
        assertThat(suspect.getReports24h()).isEqualTo(5L);
        assertThat(suspect.getReviewedReports()).isEqualTo(3L);
        assertThat(suspect.getRejectedReports()).isEqualTo(3L);
        assertThat(suspect.getRejectedRate()).isEqualTo(100);
        assertThat(suspect.getDetectionReason()).contains("5 báo cáo trong 24h qua", "3/3 báo cáo đã duyệt trong 7 ngày bị từ chối (100%)");

        // 4. Moderator escalate lên Admin
        CreateAbuseEscalationRequest escalateReq = CreateAbuseEscalationRequest.builder()
                .flagType(AbuseFlagType.BULK_REPORTING)
                .reason("Tài khoản gửi 5 báo cáo trong 24h và 3/3 báo cáo đã duyệt đều bị từ chối do thiếu căn cứ.")
                .evidence("Đối chiếu các báo cáo RPT-" + r1.getId() + ", RPT-" + r2.getId() + ", RPT-" + r4.getId())
                .reportIds(List.of(r1.getId(), r2.getId(), r4.getId()))
                .build();
        ModeratorAbuseEscalationResponse escalation = moderatorEscalationService.createEscalation(endUser.getId(), escalateReq, modPrincipal);
        em.flush();

        assertThat(escalation.getStatus()).isEqualTo(AbuseFlagStatus.PENDING);
        assertThat(suspectService.getSuspects("PENDING", null)).isEmpty();
        assertThat(suspectService.getSuspects("ESCALATED", null))
                .extracting(ModeratorAbuseSuspectResponse::getUserId)
                .containsExactly(endUser.getId());

        // 5. Admin kiểm tra chi tiết bằng chứng để audit & xem đề xuất chế tài theo rule
        AdminAbuseEscalationDetailResponse detail = adminEscalationService.getEscalationById(escalation.getId());
        assertThat(detail.getActivity().getTotalReports()).isEqualTo(5L);
        assertThat(detail.getActivity().getRejectedReports()).isEqualTo(3L);
        assertThat(detail.getRecommendation()).isNotNull();
        assertThat(detail.getRecommendation().getRecommendedDecision()).isEqualTo("SUSPEND");
        assertThat(detail.getReports()).hasSize(3);
        assertThat(detail.getReports())
                .allSatisfy(rep -> {
                    assertThat(rep.getDescription()).isNotBlank();
                    assertThat(rep.getLatestModeration()).isNotNull();
                    assertThat(rep.getLatestModeration().getAction()).isEqualTo("REJECT");
                    assertThat(rep.getEvidences()).isNotEmpty();
                    assertThat(rep.getEvidences().getFirst().getFileUrl()).startsWith("https://storage.test/evidences/");
                });
        assertThat(detail.getEscalation().getEvidence()).contains("Đối chiếu các báo cáo");
        assertThat(detail.getAuditTrail()).hasSize(1);

        // 6. Admin ra quyết định SUSPEND tài khoản
        AdminAbuseEscalationResponse decided = adminEscalationService.decideEscalation(
                escalation.getId(),
                DecideAbuseEscalationRequest.builder()
                        .decision(AbuseEscalationDecision.SUSPEND)
                        .reason("Đã kiểm tra ảnh bằng chứng và lịch sử từ chối 100%, tiến hành tạm khóa tài khoản.")
                        .build(),
                adminPrincipal
        );
        em.flush();
        em.clear();

        assertThat(decided.getStatus()).isEqualTo(AbuseFlagStatus.OPEN);
        assertThat(decided.getUserStatus()).isEqualTo("SUSPENDED");
        assertThat(userRepository.findById(endUser.getId()).orElseThrow().getStatus()).isEqualTo("SUSPENDED");

        AdminAbuseEscalationDetailResponse afterDecision = adminEscalationService.getEscalationById(escalation.getId());
        assertThat(afterDecision.getAuditTrail())
                .extracting(AdminAbuseEscalationDetailResponse.AuditEntry::getAction)
                .containsExactly("DECIDE_ABUSE_ESCALATION_SUSPEND", "CREATE_ABUSE_ESCALATION");
        assertThat(afterDecision.getActivity().getReviewedRejectedPercentage())
                .isEqualByComparingTo("100.00");

        // 7. User đã bị SUSPEND không thể tiếp tục gửi báo cáo dù vẫn giữ principal/JWT cũ
        MockMultipartFile proof5 = new MockMultipartFile("files", "proof5.png", "image/png", "proof-image-5".getBytes(StandardCharsets.UTF_8));
        assertThatThrownBy(() -> reportService.createReport(
                reportReq("0955555555", "Thử gửi báo cáo khi tài khoản đã bị tạm khóa."),
                List.of(proof5), endUserPrincipal))
                .isInstanceOf(org.springframework.web.server.ResponseStatusException.class);
    }

    private CreateReportRequest reportReq(String target, String description) {
        CreateReportRequest req = new CreateReportRequest();
        req.setThreatType("PHONE");
        req.setTargetIdentifier(target);
        req.setCategory("VIEC_LAM");
        req.setRegionCode("79");
        req.setDescription(description);
        req.setReportedMessage("Tin nhắn mẫu đính kèm báo cáo.");
        return req;
    }

    private ModeratorDecisionRequest rejectReq(String note) {
        ModeratorDecisionRequest req = new ModeratorDecisionRequest();
        req.setDecision(ModeratorDecisionRequest.DecisionType.REJECT);
        req.setReasonCode(ModerationReasonCode.INSUFFICIENT_EVIDENCE);
        req.setReason(note);
        return req;
    }
}
