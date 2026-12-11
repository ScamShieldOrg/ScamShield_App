package com.be.scamshield.serviceImpl;

import com.be.scamshield.constant.AuditLogActionGroup;
import com.be.scamshield.dto.PaginatedResponse;
import com.be.scamshield.dto.admin.AdminAuditLogResponse;
import com.be.scamshield.dto.request.AdminAuditLogFilterRequest;
import com.be.scamshield.entity.AuditLog;
import com.be.scamshield.repository.AuditLogRepository;
import jakarta.persistence.criteria.CriteriaBuilder;
import jakarta.persistence.criteria.JoinType;
import jakarta.persistence.criteria.Predicate;
import jakarta.persistence.criteria.Root;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.StringUtils;

import java.time.LocalDate;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

@Service
@RequiredArgsConstructor
public class AdminAuditLogService {

    private static final ZoneId VIETNAM = ZoneId.of("Asia/Ho_Chi_Minh");
    private static final Sort NEWEST_FIRST = Sort.by(Sort.Direction.DESC, "createdAt", "id");
    private static final List<DecisionRule> APPROVALS = List.of(
            new DecisionRule("REPORT", "MODERATION_APPROVE", null),
            new DecisionRule("CONFIRMED_INDICATOR", "MODERATION_RETRACT", null),
            new DecisionRule("DISPUTE", "DISPUTE_RETRACT", null),
            new DecisionRule("DISPUTE", "DISPUTE_VERDICT", "APPROVED"));
    private static final List<DecisionRule> REJECTIONS = List.of(
            new DecisionRule("REPORT", "MODERATION_REJECT", null),
            new DecisionRule("DISPUTE", "DISPUTE_UPHOLD", null),
            new DecisionRule("DISPUTE", "DISPUTE_VERDICT", "REJECTED"));
    private final AuditLogRepository repository;

    @Transactional(readOnly = true)
    public PaginatedResponse<AdminAuditLogResponse> list(AdminAuditLogFilterRequest filter) {
        var pageable = PageRequest.of(filter.getPage(), filter.getSize(), NEWEST_FIRST);
        return PaginatedResponse.buildPaginatedResponse(repository.findAll(specification(filter), pageable)
                .map(this::toResponse));
    }

    private Specification<AuditLog> specification(AdminAuditLogFilterRequest filter) {
        return (root, query, cb) -> {
            List<Predicate> conditions = new ArrayList<>();
            if (StringUtils.hasText(filter.getEntityType())) {
                conditions.add(cb.equal(root.get("entityType"), normalizedCode(filter.getEntityType())));
            }
            if (filter.getEntityId() != null) {
                conditions.add(cb.equal(root.get("entityId"), filter.getEntityId()));
            }
            if (StringUtils.hasText(filter.getAction())) {
                conditions.add(cb.equal(root.get("action"), normalizedCode(filter.getAction())));
            }
            if (filter.getActionGroup() != null) {
                conditions.add(switch (filter.getActionGroup()) {
                    case APPROVED -> matchesAny(APPROVALS, root, cb);
                    case REJECTED -> matchesAny(REJECTIONS, root, cb);
                    case OTHER -> cb.not(cb.or(matchesAny(APPROVALS, root, cb), matchesAny(REJECTIONS, root, cb)));
                });
            }
            if (StringUtils.hasText(filter.getReasonCode())) {
                conditions.add(cb.equal(root.get("reasonCode"), normalizedCode(filter.getReasonCode())));
            }
            if (filter.getStartDate() != null) {
                conditions.add(cb.greaterThanOrEqualTo(root.get("createdAt"), filter.getStartDate().atStartOfDay()));
            }
            if (filter.getEndDate() != null && !LocalDate.MAX.equals(filter.getEndDate())) {
                conditions.add(cb.lessThan(root.get("createdAt"), filter.getEndDate().plusDays(1).atStartOfDay()));
            }
            if (StringUtils.hasText(filter.getKeyword())) {
                String pattern = "%" + filter.getKeyword().strip().toLowerCase(Locale.ROOT)
                        .replace("!", "!!").replace("%", "!%").replace("_", "!_") + "%";
                var actor = root.join("actorUser", JoinType.LEFT);
                conditions.add(cb.or(
                        cb.like(cb.lower(root.get("action")), pattern, '!'),
                        cb.like(cb.lower(root.get("entityType")), pattern, '!'),
                        cb.like(cb.lower(root.get("reasonCode")), pattern, '!'),
                        cb.like(cb.lower(root.get("reason")), pattern, '!'),
                        cb.like(cb.lower(actor.get("fullName")), pattern, '!')));
            }
            return cb.and(conditions.toArray(Predicate[]::new));
        };
    }

    private String normalizedCode(String value) {
        return value.strip().toUpperCase(Locale.ROOT);
    }

    private AdminAuditLogResponse toResponse(AuditLog entry) {
        var actor = entry.getActorUser();
        return new AdminAuditLogResponse(entry.getId(), actor == null ? null : actor.getId(),
                actor == null ? null : actor.getFullName(), entry.getAction(), entry.getEntityType(),
                entry.getEntityId(), entry.getPreviousValue(), entry.getNewValue(), entry.getReasonCode(),
                entry.getReason(), entry.getCreatedAt().atZone(VIETNAM).toOffsetDateTime(), actionGroup(entry));
    }

    private AuditLogActionGroup actionGroup(AuditLog entry) {
        if (APPROVALS.stream().anyMatch(rule -> rule.matches(entry))) return AuditLogActionGroup.APPROVED;
        if (REJECTIONS.stream().anyMatch(rule -> rule.matches(entry))) return AuditLogActionGroup.REJECTED;
        return AuditLogActionGroup.OTHER;
    }

    private Predicate matchesAny(List<DecisionRule> rules, Root<AuditLog> root, CriteriaBuilder cb) {
        return cb.or(rules.stream().map(rule -> rule.predicate(root, cb)).toArray(Predicate[]::new));
    }

    private record DecisionRule(String entityType, String action, String newValue) {
        boolean matches(AuditLog entry) {
            return entityType.equals(entry.getEntityType()) && action.equals(entry.getAction())
                    && (newValue == null || newValue.equals(entry.getNewValue()));
        }

        Predicate predicate(Root<AuditLog> root, CriteriaBuilder cb) {
            var match = cb.and(cb.equal(root.get("entityType"), entityType), cb.equal(root.get("action"), action));
            if (newValue == null) return match;
            var value = root.get("newValue");
            return cb.and(match, cb.isNotNull(value), cb.equal(value, newValue));
        }
    }
}
