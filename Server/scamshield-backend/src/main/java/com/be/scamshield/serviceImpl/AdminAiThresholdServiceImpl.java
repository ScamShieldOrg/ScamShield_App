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
import com.be.scamshield.service.IAdminAiThresholdService;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.support.TransactionOperations;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.web.server.ResponseStatusException;
import tools.jackson.databind.ObjectMapper;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.UUID;

@Service
@Slf4j
public class AdminAiThresholdServiceImpl implements IAdminAiThresholdService {
    static final String ENTITY_TYPE = "AI_THRESHOLD_CONFIG";
    static final String ACTION_UPDATE = "UPDATE_AI_THRESHOLD";
    static final String ACTION_RESET = "RESET_AI_THRESHOLD";
    static final String ACTION_ROLLBACK = "ROLLBACK_AI_THRESHOLD";

    static final String REASON_CODE_PENDING = "PENDING";
    static final String REASON_CODE_COMPLETED = "COMPLETED";
    static final String REASON_CODE_RECONCILED = "RECONCILED";
    static final String REASON_CODE_REJECTED = "REJECTED";
    static final String REASON_CODE_OUTCOME_UNKNOWN = "OUTCOME_UNKNOWN";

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
    private final TransactionOperations requiresNewTx;

    @Autowired
    public AdminAiThresholdServiceImpl(
            AiThresholdConfigClient client,
            AuditLogRepository auditLogRepository,
            UserRepository userRepository,
            ObjectMapper objectMapper,
            PlatformTransactionManager transactionManager) {
        this(client, auditLogRepository, userRepository, objectMapper, buildRequiresNewTemplate(transactionManager));
    }

    AdminAiThresholdServiceImpl(
            AiThresholdConfigClient client,
            AuditLogRepository auditLogRepository,
            UserRepository userRepository,
            ObjectMapper objectMapper,
            TransactionOperations requiresNewTx) {
        this.client = client;
        this.auditLogRepository = auditLogRepository;
        this.userRepository = userRepository;
        this.objectMapper = objectMapper;
        this.requiresNewTx = requiresNewTx;
    }

    private static TransactionOperations buildRequiresNewTemplate(PlatformTransactionManager transactionManager) {
        TransactionTemplate template = new TransactionTemplate(transactionManager);
        template.setPropagationBehavior(TransactionDefinition.PROPAGATION_REQUIRES_NEW);
        return template;
    }

    @Override
    public AdminAiThresholdStateResponse getState() {
        return client.getState();
    }

    @Override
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
        var targetValues = new AdminAiThresholdStateResponse.ThresholdValues(
                request.getTier1TauLow(),
                request.getTier1TauHigh(),
                request.getTier2LowRiskThreshold(),
                request.getTier2ScamRiskThreshold());

        return executeAuditedMutation(
                actorId,
                ACTION_UPDATE,
                "UPDATE",
                reason,
                serializeIntendedUpdate(targetValues),
                targetValues,
                null,
                actorName -> client.update(
                        request.getTier1TauLow(),
                        request.getTier1TauHigh(),
                        request.getTier2LowRiskThreshold(),
                        request.getTier2ScamRiskThreshold(),
                        reason,
                        actorId,
                        actorName));
    }

    @Override
    public AdminAiThresholdStateResponse reset(AiThresholdReasonRequest request, Long actorId) {
        if (request == null) {
            throw new BadRequestException("Yêu cầu khôi phục ngưỡng mặc định không hợp lệ.");
        }
        String reason = normalizeReason(request.getReason());

        return executeAuditedMutation(
                actorId,
                ACTION_RESET,
                "RESET_DEFAULT",
                reason,
                objectMapper.writeValueAsString(Map.of("target", "CALIBRATED_DEFAULT")),
                null,
                null,
                actorName -> client.reset(reason, actorId, actorName));
    }

    @Override
    public AdminAiThresholdStateResponse rollback(int version, AiThresholdReasonRequest request, Long actorId) {
        if (version <= 0) {
            throw new BadRequestException("Phiên bản cấu hình cần khôi phục phải lớn hơn 0.");
        }
        if (request == null) {
            throw new BadRequestException("Yêu cầu khôi phục phiên bản ngưỡng AI không hợp lệ.");
        }
        String reason = normalizeReason(request.getReason());

        return executeAuditedMutation(
                actorId,
                ACTION_ROLLBACK,
                "ROLLBACK",
                reason,
                objectMapper.writeValueAsString(Map.of("sourceVersion", version)),
                null,
                version,
                actorName -> client.rollback(version, reason, actorId, actorName));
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

    private AdminAiThresholdStateResponse executeAuditedMutation(
            Long actorId,
            String auditAction,
            String expectedRemoteActionType,
            String reason,
            String intendedTargetJson,
            AdminAiThresholdStateResponse.ThresholdValues expectedValues,
            Integer expectedSourceVersion,
            java.util.function.Function<String, AdminAiThresholdStateResponse> remoteCall) {
        String operationId = UUID.randomUUID().toString();
        AdminAiThresholdStateResponse previousState = fetchPreviousState();
        Integer previousVersion = previousState != null && previousState.active() != null
                ? previousState.active().version()
                : null;
        String previousSnapshot = previousState != null && previousState.active() != null
                ? serializeSnapshot(previousState.active(), previousState.policyVersion())
                : null;

        ActorInfo actorInfo = commitPendingRecord(
                actorId, auditAction, operationId, previousVersion, previousSnapshot, intendedTargetJson, reason);

        AdminAiThresholdStateResponse updated;
        try {
            updated = remoteCall.apply(actorInfo.displayName());
        } catch (BadRequestException | ResourceNotFoundException deterministicRejection) {
            commitOutcomeRecordBestEffort(
                    actorId, auditAction, operationId, REASON_CODE_REJECTED,
                    previousVersion == null ? null : previousVersion.longValue(),
                    previousSnapshot, null, reason);
            throw deterministicRejection;
        } catch (ResponseStatusException ambiguousFailure) {
            Optional<AdminAiThresholdStateResponse> reconciled = reconcileRemoteOutcome(
                    previousVersion, expectedRemoteActionType, actorId, reason, expectedValues, expectedSourceVersion);
            if (reconciled.isPresent()) {
                AdminAiThresholdStateResponse recovered = reconciled.get();
                commitOutcomeRecordBestEffort(
                        actorId, auditAction, operationId, REASON_CODE_RECONCILED,
                        extractActiveVersionId(recovered),
                        resolveReplacedSnapshot(recovered, previousSnapshot),
                        serializeActiveSnapshot(recovered),
                        reason);
                return recovered;
            }
            commitOutcomeRecordBestEffort(
                    actorId, auditAction, operationId, REASON_CODE_OUTCOME_UNKNOWN,
                    previousVersion == null ? null : previousVersion.longValue(),
                    previousSnapshot, intendedTargetJson, reason);
            throw ambiguousFailure;
        }

        commitOutcomeRecordBestEffort(
                actorId, auditAction, operationId, REASON_CODE_COMPLETED,
                extractActiveVersionId(updated),
                resolveReplacedSnapshot(updated, previousSnapshot),
                serializeActiveSnapshot(updated),
                reason);
        return updated;
    }

    private ActorInfo commitPendingRecord(
            Long actorId,
            String auditAction,
            String operationId,
            Integer previousVersion,
            String previousSnapshot,
            String intendedTargetJson,
            String reason) {
        return requiresNewTx.execute(status -> {
            Optional<User> actorOpt = userRepository.findById(actorId);
            User actor = actorOpt.orElseGet(() -> userRepository.getReferenceById(actorId));
            String actorName = resolveActorName(actorOpt.orElse(null));
            auditLogRepository.append(AuditLog.builder()
                    .actorUser(actor)
                    .action(auditAction)
                    .entityType(ENTITY_TYPE)
                    .entityId(previousVersion == null ? null : previousVersion.longValue())
                    .previousValue(previousSnapshot)
                    .newValue(intendedTargetJson)
                    .reasonCode(REASON_CODE_PENDING)
                    .requestId(operationId)
                    .reason(reason)
                    .createdAt(LocalDateTime.now())
                    .build());
            return new ActorInfo(actorName);
        });
    }

    private void commitOutcomeRecordBestEffort(
            Long actorId,
            String auditAction,
            String operationId,
            String reasonCode,
            Long entityId,
            String previousSnapshot,
            String newSnapshot,
            String reason) {
        try {
            requiresNewTx.executeWithoutResult(status -> {
                User actor = userRepository.getReferenceById(actorId);
                auditLogRepository.append(AuditLog.builder()
                        .actorUser(actor)
                        .action(auditAction)
                        .entityType(ENTITY_TYPE)
                        .entityId(entityId)
                        .previousValue(previousSnapshot)
                        .newValue(newSnapshot)
                        .reasonCode(reasonCode)
                        .requestId(operationId)
                        .reason(reason)
                        .createdAt(LocalDateTime.now())
                        .build());
            });
        } catch (RuntimeException ex) {
            log.error(
                    "Failed to commit AI threshold outcome audit record (PENDING record remains in audit_logs): "
                            + "operationId={}, action={}, reasonCode={}, entityId={}, errorType={}",
                    operationId, auditAction, reasonCode, entityId, ex.getClass().getSimpleName());
        }
    }

    private Optional<AdminAiThresholdStateResponse> reconcileRemoteOutcome(
            Integer previousVersion,
            String expectedActionType,
            Long actorId,
            String reason,
            AdminAiThresholdStateResponse.ThresholdValues expectedValues,
            Integer expectedSourceVersion) {
        try {
            AdminAiThresholdStateResponse latest = client.getState();
            if (latest == null || latest.active() == null) {
                return Optional.empty();
            }
            List<AdminAiThresholdStateResponse.VersionItem> candidates =
                    latest.versions() != null && !latest.versions().isEmpty()
                            ? latest.versions()
                            : List.of(latest.active());
            for (AdminAiThresholdStateResponse.VersionItem item : candidates) {
                if (item == null) {
                    continue;
                }
                if (previousVersion != null && item.version() <= previousVersion) {
                    continue;
                }
                if (!expectedActionType.equals(item.actionType())) {
                    continue;
                }
                if (!Objects.equals(actorId, item.changedByUserId())) {
                    continue;
                }
                if (item.reason() == null || !reason.equals(item.reason().trim())) {
                    continue;
                }
                if (expectedSourceVersion != null && !Objects.equals(expectedSourceVersion, item.sourceVersion())) {
                    continue;
                }
                if (expectedValues != null && !matchesValues(item, expectedValues)) {
                    continue;
                }
                return Optional.of(latest);
            }
            return Optional.empty();
        } catch (Exception ex) {
            log.warn("Unable to reconcile AI threshold state after ambiguous failure: errorType={}",
                    ex.getClass().getSimpleName());
            return Optional.empty();
        }
    }

    private boolean matchesValues(
            AdminAiThresholdStateResponse.VersionItem item,
            AdminAiThresholdStateResponse.ThresholdValues expected) {
        return item.tier1TauLow() != null && item.tier1TauLow().compareTo(expected.tier1TauLow()) == 0
                && item.tier1TauHigh() != null && item.tier1TauHigh().compareTo(expected.tier1TauHigh()) == 0
                && item.tier2LowRiskThreshold() != null
                && item.tier2LowRiskThreshold().compareTo(expected.tier2LowRiskThreshold()) == 0
                && item.tier2ScamRiskThreshold() != null
                && item.tier2ScamRiskThreshold().compareTo(expected.tier2ScamRiskThreshold()) == 0;
    }

    private Long extractActiveVersionId(AdminAiThresholdStateResponse response) {
        return response != null && response.active() != null ? (long) response.active().version() : null;
    }

    private String serializeActiveSnapshot(AdminAiThresholdStateResponse response) {
        return response != null && response.active() != null
                ? serializeSnapshot(response.active(), response.policyVersion())
                : null;
    }

    private String resolveReplacedSnapshot(AdminAiThresholdStateResponse updated, String fallbackSnapshot) {
        if (updated == null || updated.active() == null || updated.versions() == null) {
            return fallbackSnapshot;
        }
        int activeVersion = updated.active().version();
        AdminAiThresholdStateResponse.VersionItem replaced = null;
        for (AdminAiThresholdStateResponse.VersionItem candidate : updated.versions()) {
            if (candidate == null || candidate.version() >= activeVersion) {
                continue;
            }
            if (replaced == null || candidate.version() > replaced.version()) {
                replaced = candidate;
            }
        }
        return replaced != null ? serializeSnapshot(replaced, null) : fallbackSnapshot;
    }

    private String serializeIntendedUpdate(AdminAiThresholdStateResponse.ThresholdValues values) {
        Map<String, Object> target = new LinkedHashMap<>();
        target.put("tier1TauLow", values.tier1TauLow());
        target.put("tier1TauHigh", values.tier1TauHigh());
        target.put("tier2LowRiskThreshold", values.tier2LowRiskThreshold());
        target.put("tier2ScamRiskThreshold", values.tier2ScamRiskThreshold());
        return objectMapper.writeValueAsString(target);
    }

    private record ActorInfo(String displayName) {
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

    private AdminAiThresholdStateResponse fetchPreviousState() {
        try {
            return client.getState();
        } catch (Exception ex) {
            log.warn("Unable to capture previous AI threshold state before mutation: errorType={}",
                    ex.getClass().getSimpleName());
            return null;
        }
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
