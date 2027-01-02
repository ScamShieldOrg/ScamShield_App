package com.be.scamshield.serviceImpl;

import com.be.scamshield.dto.admin.AdminAiThresholdPreviewResponse;
import com.be.scamshield.dto.admin.AdminAiThresholdStateResponse;
import com.be.scamshield.dto.request.AiThresholdReasonRequest;
import com.be.scamshield.dto.request.PreviewAiThresholdRequest;
import com.be.scamshield.dto.request.UpdateAiThresholdRequest;
import com.be.scamshield.entity.AuditLog;
import com.be.scamshield.entity.User;
import com.be.scamshield.exception.BadRequestException;
import com.be.scamshield.exception.ResourceNotFoundException;
import com.be.scamshield.external.AiThresholdConfigClient;
import com.be.scamshield.repository.AuditLogRepository;
import com.be.scamshield.repository.UserRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.InOrder;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.http.HttpStatus;
import org.springframework.transaction.support.TransactionOperations;
import org.springframework.web.server.ResponseStatusException;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.inOrder;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class AdminAiThresholdServiceImplTest {
    @Mock
    private AiThresholdConfigClient client;
    @Mock
    private AuditLogRepository auditLogRepository;
    @Mock
    private UserRepository userRepository;

    private final ObjectMapper objectMapper = new ObjectMapper();
    private AdminAiThresholdServiceImpl service;

    @BeforeEach
    void setUp() {
        service = new AdminAiThresholdServiceImpl(
                client,
                auditLogRepository,
                userRepository,
                objectMapper,
                TransactionOperations.withoutTransaction());
    }

    @Test
    void rejectsNullThresholdsInvalidReasonAndOversizedPreviewAtJavaBoundary() {
        UpdateAiThresholdRequest missingTier1 = updateRequest(null, "0.70", "0.40", "0.60", "Lý do hợp lệ");
        assertThatThrownBy(() -> service.update(missingTier1, 7L))
                .isInstanceOf(BadRequestException.class);

        UpdateAiThresholdRequest missingTier2 = updateRequest("0.06", "0.70", null, "0.60", "Lý do hợp lệ");
        assertThatThrownBy(() -> service.update(missingTier2, 7L))
                .isInstanceOf(BadRequestException.class);

        UpdateAiThresholdRequest shortReason = updateRequest("0.06", "0.70", "0.40", "0.60", "ab");
        assertThatThrownBy(() -> service.update(shortReason, 7L))
                .isInstanceOf(BadRequestException.class);

        var oversizedPreview = new PreviewAiThresholdRequest();
        oversizedPreview.setMessage("a".repeat(4001));
        oversizedPreview.setTier1TauLow(new BigDecimal("0.06"));
        oversizedPreview.setTier1TauHigh(new BigDecimal("0.70"));
        assertThatThrownBy(() -> service.preview(oversizedPreview))
                .isInstanceOf(BadRequestException.class);

        verifyNoInteractions(client, auditLogRepository, userRepository);
    }

    @Test
    void updatesWithoutExtraPreFetchAndDerivesPreviousSnapshotFromMutationVersions() {
        var v1 = versionItem(1, "0.06", "0.70", "0.40", "0.60", "DEFAULT_SEED", null, null, "Initial", false, Instant.now().minusSeconds(60).toString());
        var v2 = versionItem(2, "0.45", "0.55", "0.50", "0.55", "UPDATE", null, 7L, "Tăng độ nhạy chuyển tầng Tier-2", true, Instant.now().toString());
        AdminAiThresholdStateResponse updated = stateWithVersions(v2, List.of(v2, v1), "v3-cfg-2", false);
        User admin = User.builder().id(7L).fullName("  Nguyễn Quản Trị  ").email("admin@scamshield.vn").build();

        when(userRepository.findById(7L)).thenReturn(Optional.of(admin));
        when(userRepository.getReferenceById(7L)).thenReturn(admin);
        when(client.update(
                eq(new BigDecimal("0.45")),
                eq(new BigDecimal("0.55")),
                eq(new BigDecimal("0.50")),
                eq(new BigDecimal("0.55")),
                eq("Tăng độ nhạy chuyển tầng Tier-2"),
                eq(7L),
                eq("Nguyễn Quản Trị"))).thenReturn(updated);

        UpdateAiThresholdRequest req = updateRequest("0.45", "0.55", "0.50", "0.55", "  Tăng độ nhạy chuyển tầng Tier-2  ");
        AdminAiThresholdStateResponse result = service.update(req, 7L);

        assertThat(result).isSameAs(updated);
        verify(client, never()).getState();

        ArgumentCaptor<AuditLog> captor = ArgumentCaptor.forClass(AuditLog.class);
        InOrder order = inOrder(auditLogRepository, client);
        order.verify(auditLogRepository).append(captor.capture());
        order.verify(client).update(any(), any(), any(), any(), any(), any(), any());
        order.verify(auditLogRepository).append(captor.capture());

        AuditLog pending = captor.getAllValues().get(0);
        AuditLog completed = captor.getAllValues().get(1);

        assertThat(pending.getReasonCode()).isEqualTo("PENDING");
        assertThat(completed.getReasonCode()).isEqualTo("COMPLETED");
        assertThat(pending.getRequestId()).isNotBlank();
        assertThat(completed.getRequestId()).isEqualTo(pending.getRequestId());

        assertThat(completed.getActorUser()).isSameAs(admin);
        assertThat(completed.getEntityType()).isEqualTo("AI_THRESHOLD_CONFIG");
        assertThat(completed.getEntityId()).isEqualTo(2L);
        assertThat(completed.getAction()).isEqualTo("UPDATE_AI_THRESHOLD");
        assertThat(completed.getReason()).isEqualTo("Tăng độ nhạy chuyển tầng Tier-2");

        JsonNode prevJson = objectMapper.readTree(completed.getPreviousValue());
        assertThat(prevJson.path("version").asInt()).isEqualTo(1);
        assertThat(prevJson.path("tier1TauLow").decimalValue()).isEqualByComparingTo("0.06");
        assertThat(prevJson.path("tier2ScamRiskThreshold").decimalValue()).isEqualByComparingTo("0.60");

        JsonNode newJson = objectMapper.readTree(completed.getNewValue());
        assertThat(newJson.path("version").asInt()).isEqualTo(2);
        assertThat(newJson.path("tier1TauLow").decimalValue()).isEqualByComparingTo("0.45");
        assertThat(newJson.path("tier1TauHigh").decimalValue()).isEqualByComparingTo("0.55");
        assertThat(newJson.path("policyVersion").asText()).isEqualTo("v3-cfg-2");
    }

    @Test
    void delegatesSafetyBoundRejectionToAiPipelineAndRecordsRejectedAudit() {
        User admin = User.builder().id(7L).fullName("Admin").build();
        when(userRepository.findById(7L)).thenReturn(Optional.of(admin));
        when(userRepository.getReferenceById(7L)).thenReturn(admin);
        when(client.update(any(), any(), any(), any(), any(), any(), any()))
                .thenThrow(new BadRequestException("Ngưỡng Tầng 1 tau_low vượt biên an toàn."));

        UpdateAiThresholdRequest req = updateRequest("0.005", "0.70", "0.40", "0.60", "Kiểm thử biên AI Pipeline");
        assertThatThrownBy(() -> service.update(req, 7L))
                .isInstanceOf(BadRequestException.class)
                .hasMessageContaining("tau_low");

        ArgumentCaptor<AuditLog> captor = ArgumentCaptor.forClass(AuditLog.class);
        verify(auditLogRepository, times(2)).append(captor.capture());
        assertThat(captor.getAllValues().get(0).getReasonCode()).isEqualTo("PENDING");
        assertThat(captor.getAllValues().get(1).getReasonCode()).isEqualTo("REJECTED");
    }

    @Test
    void abortsBeforeCallingRemoteAiServiceWhenPendingAuditCommitFails() {
        User admin = User.builder().id(7L).fullName("Admin").build();

        when(userRepository.findById(7L)).thenReturn(Optional.of(admin));
        doThrow(new RuntimeException("DB unavailable")).when(auditLogRepository).append(any(AuditLog.class));

        UpdateAiThresholdRequest req = updateRequest("0.10", "0.80", "0.45", "0.65", "Cập nhật thử nghiệm");

        assertThatThrownBy(() -> service.update(req, 7L))
                .isInstanceOf(RuntimeException.class)
                .hasMessage("DB unavailable");

        verify(client, never()).update(any(), any(), any(), any(), any(), any(), any());
    }

    @Test
    void reconcilesAndAuditsWhenRemoteMutationAppliedBeforeAmbiguousTimeout() {
        var v1 = versionItem(1, "0.06", "0.70", "0.40", "0.60", "DEFAULT_SEED", null, null, "Initial", false, Instant.now().minusSeconds(120).toString());
        var v2 = versionItem(2, "0.10", "0.80", "0.45", "0.68", "UPDATE", null, 7L, "Tăng ngưỡng chống FP", true, Instant.now().toString());
        AdminAiThresholdStateResponse remoteAfterApply = stateWithVersions(v2, List.of(v2, v1), "v3-cfg-2", false);
        User admin = User.builder().id(7L).fullName("Admin A").build();

        when(client.getState()).thenReturn(remoteAfterApply);
        when(userRepository.findById(7L)).thenReturn(Optional.of(admin));
        when(userRepository.getReferenceById(7L)).thenReturn(admin);
        when(client.update(any(), any(), any(), any(), any(), any(), any()))
                .thenThrow(new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, "timeout"));

        UpdateAiThresholdRequest req = updateRequest("0.10", "0.80", "0.45", "0.68", "Tăng ngưỡng chống FP");
        AdminAiThresholdStateResponse recovered = service.update(req, 7L);

        assertThat(recovered).isSameAs(remoteAfterApply);
        ArgumentCaptor<AuditLog> captor = ArgumentCaptor.forClass(AuditLog.class);
        verify(auditLogRepository, times(2)).append(captor.capture());

        AuditLog pending = captor.getAllValues().get(0);
        AuditLog reconciled = captor.getAllValues().get(1);
        assertThat(pending.getReasonCode()).isEqualTo("PENDING");
        assertThat(reconciled.getReasonCode()).isEqualTo("RECONCILED");
        assertThat(reconciled.getRequestId()).isEqualTo(pending.getRequestId());
        assertThat(reconciled.getEntityId()).isEqualTo(2L);
        assertThat(objectMapper.readTree(reconciled.getPreviousValue()).path("version").asInt()).isEqualTo(1);
        assertThat(objectMapper.readTree(reconciled.getNewValue()).path("policyVersion").asText())
                .isEqualTo("v3-cfg-2");
    }

    @Test
    void recordsOutcomeUnknownAndRethrowsWhenAmbiguousFailureCannotBeReconciled() {
        var v1 = versionItem(1, "0.06", "0.70", "0.40", "0.60", "DEFAULT_SEED", null, null, "Initial", true, Instant.now().minusSeconds(120).toString());
        AdminAiThresholdStateResponse unchanged = stateWithVersions(v1, List.of(v1), "v3", true);
        User admin = User.builder().id(7L).fullName("Admin A").build();

        when(client.getState()).thenReturn(unchanged);
        when(userRepository.findById(7L)).thenReturn(Optional.of(admin));
        when(userRepository.getReferenceById(7L)).thenReturn(admin);
        when(client.update(any(), any(), any(), any(), any(), any(), any()))
                .thenThrow(new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, "timeout"));

        UpdateAiThresholdRequest req = updateRequest("0.10", "0.80", "0.45", "0.68", "Tăng ngưỡng chống FP");
        assertThatThrownBy(() -> service.update(req, 7L))
                .isInstanceOf(ResponseStatusException.class);

        ArgumentCaptor<AuditLog> captor = ArgumentCaptor.forClass(AuditLog.class);
        verify(auditLogRepository, times(2)).append(captor.capture());
        assertThat(captor.getAllValues().get(0).getReasonCode()).isEqualTo("PENDING");
        assertThat(captor.getAllValues().get(1).getReasonCode()).isEqualTo("OUTCOME_UNKNOWN");
        assertThat(captor.getAllValues().get(1).getRequestId())
                .isEqualTo(captor.getAllValues().get(0).getRequestId());
    }

    @Test
    void recordsRejectedAuditWhenRollbackVersionIsNotFound() {
        User admin = User.builder().id(9L).fullName("Admin B").build();

        when(userRepository.findById(9L)).thenReturn(Optional.of(admin));
        when(userRepository.getReferenceById(9L)).thenReturn(admin);
        when(client.rollback(99, "Quay lại bản không tồn tại", 9L, "Admin B"))
                .thenThrow(new ResourceNotFoundException("Not found"));

        var req = new AiThresholdReasonRequest();
        req.setReason("Quay lại bản không tồn tại");

        assertThatThrownBy(() -> service.rollback(99, req, 9L))
                .isInstanceOf(ResourceNotFoundException.class);

        ArgumentCaptor<AuditLog> captor = ArgumentCaptor.forClass(AuditLog.class);
        verify(auditLogRepository, times(2)).append(captor.capture());
        assertThat(captor.getAllValues().get(0).getReasonCode()).isEqualTo("PENDING");
        assertThat(captor.getAllValues().get(1).getReasonCode()).isEqualTo("REJECTED");
    }

    @Test
    void usesActuallyReplacedVersionFromMutationResponseForCompletedAuditPreviousValue() {
        var v1 = versionItem(1, "0.06", "0.70", "0.40", "0.60", "DEFAULT_SEED", null, null, "Initial", false, Instant.now().minusSeconds(180).toString());
        var v2 = versionItem(2, "0.04", "0.66", "0.36", "0.58", "UPDATE", null, 6L, "Admin A concurrent update", false, Instant.now().minusSeconds(30).toString());
        var v3 = versionItem(3, "0.10", "0.80", "0.45", "0.68", "UPDATE", null, 7L, "Admin B update", true, Instant.now().toString());
        var updated = stateWithVersions(v3, List.of(v3, v2, v1), "v3-cfg-3", false);
        User admin = User.builder().id(7L).fullName("Admin B").build();

        when(userRepository.findById(7L)).thenReturn(Optional.of(admin));
        when(userRepository.getReferenceById(7L)).thenReturn(admin);
        when(client.update(any(), any(), any(), any(), any(), any(), any())).thenReturn(updated);

        service.update(updateRequest("0.10", "0.80", "0.45", "0.68", "Admin B update"), 7L);

        ArgumentCaptor<AuditLog> captor = ArgumentCaptor.forClass(AuditLog.class);
        verify(auditLogRepository, times(2)).append(captor.capture());
        AuditLog completed = captor.getAllValues().get(1);
        JsonNode prevJson = objectMapper.readTree(completed.getPreviousValue());
        assertThat(prevJson.path("version").asInt()).isEqualTo(2);
        assertThat(prevJson.path("tier1TauLow").decimalValue()).isEqualByComparingTo("0.04");
        assertThat(objectMapper.readTree(completed.getNewValue()).path("version").asInt()).isEqualTo(3);
    }

    @Test
    void resetsThresholdsWithEmailFallbackAndNullPreviousValueWhenOnlyOneVersionExists() {
        var v3 = versionItem(3, "0.06", "0.70", "0.40", "0.60", "RESET_DEFAULT", null, 8L, "Khôi phục mặc định sau sự cố", true, Instant.now().toString());
        AdminAiThresholdStateResponse resetState = stateWithVersions(v3, List.of(v3), "v3", true);
        User admin = User.builder().id(8L).fullName("   ").email("ops@scamshield.vn").build();

        when(userRepository.findById(8L)).thenReturn(Optional.of(admin));
        when(userRepository.getReferenceById(8L)).thenReturn(admin);
        when(client.reset("Khôi phục mặc định sau sự cố", 8L, "ops@scamshield.vn")).thenReturn(resetState);

        var req = new AiThresholdReasonRequest();
        req.setReason("  Khôi phục mặc định sau sự cố  ");

        AdminAiThresholdStateResponse result = service.reset(req, 8L);

        assertThat(result.active().version()).isEqualTo(3);
        verify(client, never()).getState();
        ArgumentCaptor<AuditLog> captor = ArgumentCaptor.forClass(AuditLog.class);
        verify(auditLogRepository, times(2)).append(captor.capture());
        AuditLog completed = captor.getAllValues().get(1);
        assertThat(completed.getEntityType()).isEqualTo("AI_THRESHOLD_CONFIG");
        assertThat(completed.getEntityId()).isEqualTo(3L);
        assertThat(completed.getAction()).isEqualTo("RESET_AI_THRESHOLD");
        assertThat(completed.getReasonCode()).isEqualTo("COMPLETED");
        assertThat(completed.getPreviousValue()).isNull();
        assertThat(objectMapper.readTree(completed.getNewValue()).path("policyVersion").asText()).isEqualTo("v3");
        assertThat(completed.getReason()).isEqualTo("Khôi phục mặc định sau sự cố");
    }

    @Test
    void rollsBackVersionAndRejectsInvalidVersion() {
        var req = new AiThresholdReasonRequest();
        req.setReason("Quay về phiên bản ổn định");

        assertThatThrownBy(() -> service.rollback(0, req, 9L))
                .isInstanceOf(BadRequestException.class);
        verifyNoInteractions(client, auditLogRepository);

        var v3 = versionItem(3, "0.20", "0.80", "0.30", "0.70", "UPDATE", null, 9L, "Old", false, Instant.now().minusSeconds(60).toString());
        var v4 = versionItem(4, "0.06", "0.70", "0.40", "0.60", "ROLLBACK", 1, 9L, "Quay về phiên bản ổn định", true, Instant.now().toString());
        AdminAiThresholdStateResponse rolledBack = stateWithVersions(v4, List.of(v4, v3), "v3", true);
        User proxyRef = User.builder().id(9L).build();

        when(userRepository.findById(9L)).thenReturn(Optional.empty());
        when(userRepository.getReferenceById(9L)).thenReturn(proxyRef);
        when(client.rollback(1, "Quay về phiên bản ổn định", 9L, "Administrator")).thenReturn(rolledBack);

        AdminAiThresholdStateResponse result = service.rollback(1, req, 9L);

        assertThat(result.active().version()).isEqualTo(4);
        verify(client, never()).getState();
        ArgumentCaptor<AuditLog> captor = ArgumentCaptor.forClass(AuditLog.class);
        verify(auditLogRepository, times(2)).append(captor.capture());
        AuditLog completed = captor.getAllValues().get(1);
        assertThat(completed.getActorUser()).isSameAs(proxyRef);
        assertThat(completed.getEntityType()).isEqualTo("AI_THRESHOLD_CONFIG");
        assertThat(completed.getEntityId()).isEqualTo(4L);
        assertThat(completed.getAction()).isEqualTo("ROLLBACK_AI_THRESHOLD");
        assertThat(completed.getReasonCode()).isEqualTo("COMPLETED");
        assertThat(objectMapper.readTree(completed.getPreviousValue()).path("version").asInt()).isEqualTo(3);
        assertThat(completed.getReason()).isEqualTo("Quay về phiên bản ổn định");
    }

    @Test
    void previewValidatesNullAndBlankMessageAndForwardsWithoutAuditLog() {
        var missingTier1 = new PreviewAiThresholdRequest();
        missingTier1.setMessage("Chuyển khoản ngay");
        missingTier1.setTier1TauLow(null);
        missingTier1.setTier1TauHigh(new BigDecimal("0.85"));

        assertThatThrownBy(() -> service.preview(missingTier1))
                .isInstanceOf(BadRequestException.class);
        verifyNoInteractions(client, auditLogRepository);

        var validReq = new PreviewAiThresholdRequest();
        validReq.setMessage("Chuyển khoản ngay");
        validReq.setTier1TauLow(new BigDecimal("0.12"));
        validReq.setTier1TauHigh(new BigDecimal("0.90"));

        var expected = new AdminAiThresholdPreviewResponse(
                new BigDecimal("0.86"),
                new BigDecimal("18.2"),
                List.of("chuyển khoản ngay"),
                false,
                new AdminAiThresholdPreviewResponse.Tier1Decision(
                        "TIER1_SCAM_RISK", "SCAM_RISK", false, null,
                        new BigDecimal("0.15"), new BigDecimal("0.85")),
                new AdminAiThresholdPreviewResponse.Tier1Decision(
                        "ESCALATE_TIER2", null, false, null,
                        new BigDecimal("0.12"), new BigDecimal("0.90")),
                true);
        when(client.preview(eq("Chuyển khoản ngay"), any(), any())).thenReturn(expected);

        AdminAiThresholdPreviewResponse actual = service.preview(validReq);
        assertThat(actual).isSameAs(expected);
        verifyNoInteractions(auditLogRepository);
    }

    private UpdateAiThresholdRequest updateRequest(
            String t1Low, String t1High, String t2Low, String t2High, String reason) {
        var req = new UpdateAiThresholdRequest();
        req.setTier1TauLow(t1Low == null ? null : new BigDecimal(t1Low));
        req.setTier1TauHigh(t1High == null ? null : new BigDecimal(t1High));
        req.setTier2LowRiskThreshold(t2Low == null ? null : new BigDecimal(t2Low));
        req.setTier2ScamRiskThreshold(t2High == null ? null : new BigDecimal(t2High));
        req.setReason(reason);
        return req;
    }

    private AdminAiThresholdStateResponse.VersionItem versionItem(
            int version, String t1Low, String t1High, String t2Low, String t2High,
            String actionType, Integer sourceVersion, Long changedByUserId, String reason,
            boolean isActive, String createdAt) {
        return new AdminAiThresholdStateResponse.VersionItem(
                version,
                new BigDecimal(t1Low),
                new BigDecimal(t1High),
                new BigDecimal(t2Low),
                new BigDecimal(t2High),
                reason,
                actionType,
                sourceVersion,
                changedByUserId,
                "Admin",
                isActive,
                createdAt);
    }

    private AdminAiThresholdStateResponse stateWithVersions(
            AdminAiThresholdStateResponse.VersionItem active,
            List<AdminAiThresholdStateResponse.VersionItem> versions,
            String policyVersion,
            boolean isDefault) {
        return new AdminAiThresholdStateResponse(
                active,
                new AdminAiThresholdStateResponse.ThresholdValues(
                        new BigDecimal("0.06"), new BigDecimal("0.70"),
                        new BigDecimal("0.40"), new BigDecimal("0.60")),
                new AdminAiThresholdStateResponse.ThresholdBounds(
                        new BigDecimal("0.01"), new BigDecimal("0.45"),
                        new BigDecimal("0.55"), new BigDecimal("0.99"),
                        new BigDecimal("0.10"),
                        new BigDecimal("0.05"), new BigDecimal("0.50"),
                        new BigDecimal("0.50"), new BigDecimal("0.95"),
                        new BigDecimal("0.05")),
                new AdminAiThresholdStateResponse.LockedCalibration(
                        "ViSoBERT-tier1-v4-arm1-seed42", new BigDecimal("0.7944"),
                        new BigDecimal("0.85"), new BigDecimal("0.15"),
                        new BigDecimal("0.70"), true),
                policyVersion,
                isDefault,
                versions);
    }
}
