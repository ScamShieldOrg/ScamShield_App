package com.be.scamshield.serviceImpl;

import com.be.scamshield.dto.admin.AdminAiThresholdPreviewResponse;
import com.be.scamshield.dto.admin.AdminAiThresholdStateResponse;
import com.be.scamshield.dto.request.AiThresholdReasonRequest;
import com.be.scamshield.dto.request.PreviewAiThresholdRequest;
import com.be.scamshield.dto.request.UpdateAiThresholdRequest;
import com.be.scamshield.entity.AuditLog;
import com.be.scamshield.entity.User;
import com.be.scamshield.exception.BadRequestException;
import com.be.scamshield.external.AiThresholdConfigClient;
import com.be.scamshield.repository.AuditLogRepository;
import com.be.scamshield.repository.UserRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

import java.math.BigDecimal;
import java.util.List;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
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
        service = new AdminAiThresholdServiceImpl(client, auditLogRepository, userRepository, objectMapper);
    }

    @ParameterizedTest
    @CsvSource({
            "0.009, 0.85, 0.35, 0.65",
            "0.46,  0.85, 0.35, 0.65",
            "0.15,  0.54, 0.35, 0.65",
            "0.15,  0.995, 0.35, 0.65",
            "0.15,  0.85, 0.04, 0.65",
            "0.15,  0.85, 0.51, 0.65",
            "0.15,  0.85, 0.35, 0.49",
            "0.15,  0.85, 0.35, 0.96",
            "0.15,  0.85, 0.48, 0.52",
            "0.15,  0.85, 0.50, 0.50"
    })
    void rejectsOutOfBoundsAndInsufficientGapThresholdsBeforeCallingPipeline(
            String t1Low, String t1High, String t2Low, String t2High) {
        UpdateAiThresholdRequest req = updateRequest(t1Low, t1High, t2Low, t2High, "Kiểm thử ngưỡng biên");

        assertThatThrownBy(() -> service.update(req, 7L))
                .isInstanceOf(BadRequestException.class);

        verifyNoInteractions(client, auditLogRepository, userRepository);
    }

    @Test
    void updatesThresholdsAtValidBoundaryAndAppendsAuditLogWithPreviousAndNewSnapshots() {
        AdminAiThresholdStateResponse previous = state(1, "0.15", "0.85", "0.35", "0.65", "v2.0-1", true);
        AdminAiThresholdStateResponse updated = state(2, "0.45", "0.55", "0.50", "0.55", "v2.0-2", false);
        User admin = User.builder().id(7L).fullName("  Nguyễn Quản Trị  ").email("admin@scamshield.vn").build();

        when(client.getState()).thenReturn(previous);
        when(userRepository.findById(7L)).thenReturn(Optional.of(admin));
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
        ArgumentCaptor<AuditLog> captor = ArgumentCaptor.forClass(AuditLog.class);
        verify(auditLogRepository).append(captor.capture());
        AuditLog logEntry = captor.getValue();
        assertThat(logEntry.getActorUser()).isSameAs(admin);
        assertThat(logEntry.getEntityType()).isEqualTo("AI_THRESHOLD_CONFIG");
        assertThat(logEntry.getEntityId()).isEqualTo(2L);
        assertThat(logEntry.getAction()).isEqualTo("UPDATE_AI_THRESHOLD");
        assertThat(logEntry.getReason()).isEqualTo("Tăng độ nhạy chuyển tầng Tier-2");
        assertThat(logEntry.getCreatedAt()).isNotNull();

        JsonNode prevJson = objectMapper.readTree(logEntry.getPreviousValue());
        assertThat(prevJson.path("version").asInt()).isEqualTo(1);
        assertThat(prevJson.path("tier1TauLow").decimalValue()).isEqualByComparingTo("0.15");
        assertThat(prevJson.path("tier2ScamRiskThreshold").decimalValue()).isEqualByComparingTo("0.65");

        JsonNode newJson = objectMapper.readTree(logEntry.getNewValue());
        assertThat(newJson.path("version").asInt()).isEqualTo(2);
        assertThat(newJson.path("tier1TauLow").decimalValue()).isEqualByComparingTo("0.45");
        assertThat(newJson.path("tier1TauHigh").decimalValue()).isEqualByComparingTo("0.55");
        assertThat(newJson.path("policyVersion").asText()).isEqualTo("v2.0-2");
    }

    @Test
    void resetsThresholdsWithEmailFallbackAndNullPreviousValueWhenPreFetchFails() {
        AdminAiThresholdStateResponse resetState = state(3, "0.15", "0.85", "0.35", "0.65", "v2.0-3", true);
        User admin = User.builder().id(8L).fullName("   ").email("ops@scamshield.vn").build();

        when(client.getState()).thenThrow(new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, "offline"));
        when(userRepository.findById(8L)).thenReturn(Optional.of(admin));
        when(client.reset("Khôi phục mặc định sau sự cố", 8L, "ops@scamshield.vn")).thenReturn(resetState);

        var req = new AiThresholdReasonRequest();
        req.setReason("  Khôi phục mặc định sau sự cố  ");

        AdminAiThresholdStateResponse result = service.reset(req, 8L);

        assertThat(result.active().version()).isEqualTo(3);
        ArgumentCaptor<AuditLog> captor = ArgumentCaptor.forClass(AuditLog.class);
        verify(auditLogRepository).append(captor.capture());
        AuditLog logEntry = captor.getValue();
        assertThat(logEntry.getEntityType()).isEqualTo("AI_THRESHOLD_CONFIG");
        assertThat(logEntry.getEntityId()).isEqualTo(3L);
        assertThat(logEntry.getAction()).isEqualTo("RESET_AI_THRESHOLD");
        assertThat(logEntry.getPreviousValue()).isNull();
        assertThat(objectMapper.readTree(logEntry.getNewValue()).path("policyVersion").asText()).isEqualTo("v2.0-3");
        assertThat(logEntry.getReason()).isEqualTo("Khôi phục mặc định sau sự cố");
    }

    @Test
    void rollsBackVersionAndRejectsInvalidVersion() {
        var req = new AiThresholdReasonRequest();
        req.setReason("Quay về phiên bản ổn định");

        assertThatThrownBy(() -> service.rollback(0, req, 9L))
                .isInstanceOf(BadRequestException.class);
        verifyNoInteractions(client, auditLogRepository);

        AdminAiThresholdStateResponse previous = state(3, "0.20", "0.80", "0.30", "0.70", "v2.0-3", false);
        AdminAiThresholdStateResponse rolledBack = state(4, "0.15", "0.85", "0.35", "0.65", "v2.0-4", true);
        User proxyRef = User.builder().id(9L).build();

        when(client.getState()).thenReturn(previous);
        when(userRepository.findById(9L)).thenReturn(Optional.empty());
        when(userRepository.getReferenceById(9L)).thenReturn(proxyRef);
        when(client.rollback(1, "Quay về phiên bản ổn định", 9L, "Administrator")).thenReturn(rolledBack);

        AdminAiThresholdStateResponse result = service.rollback(1, req, 9L);

        assertThat(result.active().version()).isEqualTo(4);
        ArgumentCaptor<AuditLog> captor = ArgumentCaptor.forClass(AuditLog.class);
        verify(auditLogRepository).append(captor.capture());
        AuditLog logEntry = captor.getValue();
        assertThat(logEntry.getActorUser()).isSameAs(proxyRef);
        assertThat(logEntry.getEntityType()).isEqualTo("AI_THRESHOLD_CONFIG");
        assertThat(logEntry.getEntityId()).isEqualTo(4L);
        assertThat(logEntry.getAction()).isEqualTo("ROLLBACK_AI_THRESHOLD");
        assertThat(logEntry.getPreviousValue()).isNotNull();
        assertThat(logEntry.getReason()).isEqualTo("Quay về phiên bản ổn định");
    }

    @Test
    void previewValidatesTier1BoundsAndForwardsWithoutAuditLog() {
        var invalidReq = new PreviewAiThresholdRequest();
        invalidReq.setMessage("Chuyển khoản ngay");
        invalidReq.setTier1TauLow(new BigDecimal("0.46"));
        invalidReq.setTier1TauHigh(new BigDecimal("0.85"));

        assertThatThrownBy(() -> service.preview(invalidReq))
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
                        "TIER_1_FASTPATH", "SCAM_RISK", false, null,
                        new BigDecimal("0.15"), new BigDecimal("0.85")),
                new AdminAiThresholdPreviewResponse.Tier1Decision(
                        "TIER_2_COUNCIL", null, false, null,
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
        req.setTier1TauLow(new BigDecimal(t1Low));
        req.setTier1TauHigh(new BigDecimal(t1High));
        req.setTier2LowRiskThreshold(new BigDecimal(t2Low));
        req.setTier2ScamRiskThreshold(new BigDecimal(t2High));
        req.setReason(reason);
        return req;
    }

    private AdminAiThresholdStateResponse state(
            int version, String t1Low, String t1High, String t2Low, String t2High,
            String policyVersion, boolean isDefault) {
        var item = new AdminAiThresholdStateResponse.VersionItem(
                version,
                new BigDecimal(t1Low),
                new BigDecimal(t1High),
                new BigDecimal(t2Low),
                new BigDecimal(t2High),
                "Reason",
                "UPDATE",
                null,
                7L,
                "Admin",
                true,
                "2026-12-20T10:15:30+00:00");
        return new AdminAiThresholdStateResponse(
                item,
                new AdminAiThresholdStateResponse.ThresholdValues(
                        new BigDecimal("0.15"), new BigDecimal("0.85"),
                        new BigDecimal("0.35"), new BigDecimal("0.65")),
                new AdminAiThresholdStateResponse.ThresholdBounds(
                        new BigDecimal("0.01"), new BigDecimal("0.45"),
                        new BigDecimal("0.55"), new BigDecimal("0.99"),
                        new BigDecimal("0.10"),
                        new BigDecimal("0.05"), new BigDecimal("0.50"),
                        new BigDecimal("0.50"), new BigDecimal("0.95"),
                        new BigDecimal("0.05")),
                new AdminAiThresholdStateResponse.LockedCalibration(
                        "visobert-v2.1", new BigDecimal("1.35"),
                        new BigDecimal("0.80"), new BigDecimal("0.40"),
                        new BigDecimal("0.75"), true),
                policyVersion,
                isDefault,
                List.of(item));
    }
}
