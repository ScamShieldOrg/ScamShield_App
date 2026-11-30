package com.be.scamshield.serviceImpl;

import com.be.scamshield.constant.*;
import com.be.scamshield.dto.PaginatedResponse;
import com.be.scamshield.dto.partner.*;
import com.be.scamshield.entity.ConfirmedIndicator;
import com.be.scamshield.exception.BadRequestException;
import com.be.scamshield.exception.ResourceNotFoundException;
import com.be.scamshield.repository.*;
import com.be.scamshield.service.IPartnerIncidentService;
import jakarta.persistence.criteria.Predicate;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.*;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.annotation.Isolation;
import java.util.ArrayList;
import java.util.Locale;

@Service
@RequiredArgsConstructor
@Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
public class PartnerIncidentServiceImpl implements IPartnerIncidentService {
    private final ConfirmedIndicatorRepository indicators;
    private final PartnerProfileRepository partners;

    private Long verifiedPartner(Long userId) {
        var partner = partners.findByUserId(userId)
                .orElseThrow(() -> new AccessDeniedException("Tài khoản chưa liên kết đối tác"));
        if (partner.getVerificationStatus() != PartnerVerificationStatus.VERIFIED) {
            throw new AccessDeniedException("Đối tác chưa được xác minh");
        }
        return partner.getId();
    }

    private Specification<ConfirmedIndicator> scope(Long partnerId, PartnerIncidentFilter filter, boolean status) {
        if (filter.getConfirmedFrom() != null && filter.getConfirmedTo() != null
                && filter.getConfirmedFrom().isAfter(filter.getConfirmedTo())) {
            throw new BadRequestException("Ngày bắt đầu phải trước hoặc bằng ngày kết thúc");
        }
        return (root, query, cb) -> {
            var conditions = new ArrayList<Predicate>();
            conditions.add(cb.equal(root.get("impersonatedPartner").get("id"), partnerId));
            conditions.add(cb.isNotNull(root.get("partnerReviewedAt")));
            conditions.add(cb.isNotNull(root.get("partnerReviewedBy")));
            conditions.add(cb.isNotNull(root.get("publicEvidenceSummary")));
            conditions.add(cb.isNotNull(root.get("publicReason")));
            if (status && !"ALL".equals(filter.getStatus())) {
                conditions.add(cb.equal(root.get("status"), ConfirmedIndicatorStatus.valueOf(filter.getStatus())));
            }
            if (filter.getSearch() != null && !filter.getSearch().isBlank()) {
                String search = filter.getSearch().strip().toLowerCase(Locale.ROOT)
                        .replace("!", "!!").replace("%", "!%").replace("_", "!_");
                conditions.add(cb.like(cb.lower(root.get("indicator").get("normalizedValue")), "%" + search + "%", '!'));
            }
            if (filter.getConfirmedFrom() != null) {
                conditions.add(cb.greaterThanOrEqualTo(root.get("confirmedAt"), filter.getConfirmedFrom().atStartOfDay()));
            }
            if (filter.getConfirmedTo() != null) {
                conditions.add(cb.lessThan(root.get("confirmedAt"), filter.getConfirmedTo().plusDays(1).atStartOfDay()));
            }
            return cb.and(conditions.toArray(Predicate[]::new));
        };
    }

    @Override
    public PaginatedResponse<PartnerIncidentResponse> list(Long userId, PartnerIncidentFilter filter) {
        var pageable = PageRequest.of(filter.getPage(), Math.min(filter.getSize(), 100),
                Sort.by(Sort.Order.desc("confirmedAt"), Sort.Order.desc("id")));
        return PaginatedResponse.buildPaginatedResponse(indicators.findAll(scope(verifiedPartner(userId), filter, true), pageable)
                .map(PartnerIncidentMapping::response));
    }

    @Override
    public PartnerIncidentSummary summary(Long userId, PartnerIncidentFilter filter) {
        var specification = scope(verifiedPartner(userId), filter, false);
        long active = indicators.count(specification.and((root, query, cb) ->
                cb.equal(root.get("status"), ConfirmedIndicatorStatus.ACTIVE)));
        long total = indicators.count(specification);
        return new PartnerIncidentSummary(active, total - active, total);
    }

    @Override
    public PartnerIncidentResponse detail(Long userId, Long id) {
        var specification = scope(verifiedPartner(userId), new PartnerIncidentFilter(), false)
                .and((root, query, cb) -> cb.equal(root.get("id"), id));
        return indicators.findOne(specification).map(PartnerIncidentMapping::response)
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy vụ việc thuộc tổ chức của bạn"));
    }
}
