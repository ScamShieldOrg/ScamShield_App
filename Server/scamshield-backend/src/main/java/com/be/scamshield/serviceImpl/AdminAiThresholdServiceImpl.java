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
import com.be.scamshield.service.IAdminAiThresholdService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.ObjectMapper;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.Optional;

@Service
@RequiredArgsConstructor
@Slf4j
public class AdminAiThresholdServiceImpl implements IAdminAiThresholdService {
    static final String ENTITY_TYPE = "AI_THRESHOLD_CONFIG";
    static final String ACTION_UPDATE = "UPDATE_AI_THRESHOLD";
    static final String ACTION_RESET = "RESET_AI_THRESHOLD";
    static final String ACTION_ROLLBACK = "ROLLBACK_AI_THRESHOLD";

    static final BigDecimal TIER1_TAU_LOW_MIN = new BigDecimal("0.01");
    static final BigDecimal TIER1_TAU_LOW_MAX = new BigDecimal("0.45");
    static final BigDecimal TIER1_TAU_HIGH_MIN = new BigDecimal("0.55");
    static final BigDecimal TIER1_TAU_HIGH_MAX = new BigDecimal("0.99");
    static final BigDecimal TIER1_MIN_GAP = new BigDecimal("0.10");

    static final BigDecimal TIER2_LOW_RISK_MIN = new BigDecimal("0.05");
    static final BigDecimal TIER2_LOW_RISK_MAX = new BigDecimal("0.50");
    static final BigDecimal TIER2_SCAM_RISK_MIN = new BigDecimal("0.50");
    static final BigDecimal TIER2_SCAM_RISK_MAX = new BigDecimal("0.95");
    static final BigDecimal TIER2_MIN_GAP = new BigDecimal("0.05");

    private final AiThresholdConfigClient client;
    private final AuditLogRepository auditLogRepository;
    private final UserRepository userRepository;
    private final ObjectMapper objectMapper;

    @Override
    public AdminAiThresholdStateResponse getState() {
        return client.getState();
    }

    @Override
    @Transactional
    public AdminAiThresholdStateResponse update(UpdateAiThresholdRequest request, Long actorId) {
        if (request == null) {
            throw new BadRequestException("Yêu cầu cập nhật ngưỡng AI không hợp lệ.");
        }
        validateAllBounds(
                request.getTier1TauLow(),
                request.getTier1TauHigh(),
                request.getTier2LowRiskThreshold(),
                request.getTier2ScamRiskThreshold());
        String reason = normalizeReason(request.getReason());

        String previousSnapshot = fetchPreviousSnapshot();
        Optional<User> actorOpt = userRepository.findById(actorId);
        String actorName = resolveActorName(actorOpt.orElse(null));

        AdminAiThresholdStateResponse updated = client.update(
                request.getTier1TauLow(),
                request.getTier1TauHigh(),
                request.getTier2LowRiskThreshold(),
                request.getTier2ScamRiskThreshold(),
                reason,
                actorId,
                actorName);

        appendAudit(actorOpt, actorId, ACTION_UPDATE, previousSnapshot, updated, reason);
        return updated;
    }

    @Override
    @Transactional
    public AdminAiThresholdStateResponse reset(AiThresholdReasonRequest request, Long actorId) {
        if (request == null) {
            throw new BadRequestException("Yêu cầu khôi phục ngưỡng mặc định không hợp lệ.");
        }
        String reason = normalizeReason(request.getReason());

        String previousSnapshot = fetchPreviousSnapshot();
        Optional<User> actorOpt = userRepository.findById(actorId);
        String actorName = resolveActorName(actorOpt.orElse(null));

        AdminAiThresholdStateResponse updated = client.reset(reason, actorId, actorName);
        appendAudit(actorOpt, actorId, ACTION_RESET, previousSnapshot, updated, reason);
        return updated;
    }

    @Override
    @Transactional
    public AdminAiThresholdStateResponse rollback(int version, AiThresholdReasonRequest request, Long actorId) {
        if (version <= 0) {
            throw new BadRequestException("Phiên bản cấu hình cần khôi phục phải lớn hơn 0.");
        }
        if (request == null) {
            throw new BadRequestException("Yêu cầu khôi phục phiên bản ngưỡng AI không hợp lệ.");
        }
        String reason = normalizeReason(request.getReason());

        String previousSnapshot = fetchPreviousSnapshot();
        Optional<User> actorOpt = userRepository.findById(actorId);
        String actorName = resolveActorName(actorOpt.orElse(null));

        AdminAiThresholdStateResponse updated = client.rollback(version, reason, actorId, actorName);
        appendAudit(actorOpt, actorId, ACTION_ROLLBACK, previousSnapshot, updated, reason);
        return updated;
    }

    @Override
    public AdminAiThresholdPreviewResponse preview(PreviewAiThresholdRequest request) {
        if (request == null) {
            throw new BadRequestException("Yêu cầu chạy thử ngưỡng AI không hợp lệ.");
        }
        if (request.getMessage() == null || request.getMessage().isBlank()) {
            throw new BadRequestException("Nội dung tin nhắn thử nghiệm không được để trống.");
        }
        validateTier1Bounds(request.getTier1TauLow(), request.getTier1TauHigh());
        return client.preview(request.getMessage(), request.getTier1TauLow(), request.getTier1TauHigh());
    }

    static void validateAllBounds(
            BigDecimal tier1TauLow,
            BigDecimal tier1TauHigh,
            BigDecimal tier2LowRiskThreshold,
            BigDecimal tier2ScamRiskThreshold) {
        validateTier1Bounds(tier1TauLow, tier1TauHigh);
        validateTier2Bounds(tier2LowRiskThreshold, tier2ScamRiskThreshold);
    }

    static void validateTier1Bounds(BigDecimal tauLow, BigDecimal tauHigh) {
        if (tauLow == null || tauHigh == null) {
            throw new BadRequestException("Ngưỡng Tier-1 (tau_low, tau_high) không được để trống.");
        }
        if (tauLow.compareTo(TIER1_TAU_LOW_MIN) < 0 || tauLow.compareTo(TIER1_TAU_LOW_MAX) > 0) {
            throw new BadRequestException("Ngưỡng Tier-1 thấp (tau_low) phải nằm trong khoảng [0.01, 0.45].");
        }
        if (tauHigh.compareTo(TIER1_TAU_HIGH_MIN) < 0 || tauHigh.compareTo(TIER1_TAU_HIGH_MAX) > 0) {
            throw new BadRequestException("Ngưỡng Tier-1 cao (tau_high) phải nằm trong khoảng [0.55, 0.99].");
        }
        if (tauHigh.subtract(tauLow).compareTo(TIER1_MIN_GAP) < 0) {
            throw new BadRequestException("Khoảng cách giữa tau_high và tau_low ở Tier-1 phải tối thiểu 0.10.");
        }
    }

    static void validateTier2Bounds(BigDecimal lowRisk, BigDecimal scamRisk) {
        if (lowRisk == null || scamRisk == null) {
            throw new BadRequestException("Ngưỡng Tier-2 không được để trống.");
        }
        if (lowRisk.compareTo(TIER2_LOW_RISK_MIN) < 0 || lowRisk.compareTo(TIER2_LOW_RISK_MAX) > 0) {
            throw new BadRequestException("Ngưỡng Tier-2 rủi ro thấp phải nằm trong khoảng [0.05, 0.50].");
        }
        if (scamRisk.compareTo(TIER2_SCAM_RISK_MIN) < 0 || scamRisk.compareTo(TIER2_SCAM_RISK_MAX) > 0) {
            throw new BadRequestException("Ngưỡng Tier-2 nguy cơ lừa đảo phải nằm trong khoảng [0.50, 0.95].");
        }
        if (scamRisk.subtract(lowRisk).compareTo(TIER2_MIN_GAP) < 0) {
            throw new BadRequestException("Khoảng cách giữa ngưỡng lừa đảo và rủi ro thấp ở Tier-2 phải tối thiểu 0.05.");
        }
    }

    private String normalizeReason(String reason) {
        if (reason == null || reason.isBlank()) {
            throw new BadRequestException("Lý do thay đổi không được để trống.");
        }
        String trimmed = reason.trim();
        if (trimmed.length() < 3 || trimmed.length() > 500) {
            throw new BadRequestException("Lý do thay đổi phải từ 3 đến 500 ký tự.");
        }
        return trimmed;
    }

    private String resolveActorName(User user) {
        if (user != null) {
            if (user.getFullName() != null && !user.getFullName().isBlank()) {
                return user.getFullName().trim();
            }
            if (user.getEmail() != null && !user.getEmail().isBlank()) {
                return user.getEmail().trim();
            }
        }
        return "Administrator";
    }

    private String fetchPreviousSnapshot() {
        try {
            AdminAiThresholdStateResponse previous = client.getState();
            if (previous == null || previous.active() == null) {
                return null;
            }
            return serializeSnapshot(previous.active(), null);
        } catch (Exception ex) {
            log.warn("Unable to capture previous AI threshold state before mutation: errorType={}",
                    ex.getClass().getSimpleName());
            return null;
        }
    }

    private void appendAudit(
            Optional<User> actorOpt,
            Long actorId,
            String action,
            String previousSnapshot,
            AdminAiThresholdStateResponse updated,
            String reason) {
        User actor = actorOpt.orElseGet(() -> userRepository.getReferenceById(actorId));
        Long entityId = updated != null && updated.active() != null ? (long) updated.active().version() : null;
        String newSnapshot = updated != null && updated.active() != null
                ? serializeSnapshot(updated.active(), updated.policyVersion())
                : null;
        auditLogRepository.append(AuditLog.builder()
                .actorUser(actor)
                .action(action)
                .entityType(ENTITY_TYPE)
                .entityId(entityId)
                .previousValue(previousSnapshot)
                .newValue(newSnapshot)
                .reason(reason)
                .createdAt(LocalDateTime.now())
                .build());
    }

    private String serializeSnapshot(AdminAiThresholdStateResponse.VersionItem active, String policyVersion) {
        Map<String, Object> snapshot = new LinkedHashMap<>();
        snapshot.put("version", active.version());
        snapshot.put("tier1TauLow", active.tier1TauLow());
        snapshot.put("tier1TauHigh", active.tier1TauHigh());
        snapshot.put("tier2LowRiskThreshold", active.tier2LowRiskThreshold());
        snapshot.put("tier2ScamRiskThreshold", active.tier2ScamRiskThreshold());
        if (policyVersion != null && !policyVersion.isBlank()) {
            snapshot.put("policyVersion", policyVersion);
        }
        return objectMapper.writeValueAsString(snapshot);
    }
}
