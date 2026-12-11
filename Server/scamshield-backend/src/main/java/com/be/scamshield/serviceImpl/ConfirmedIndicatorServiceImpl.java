package com.be.scamshield.serviceImpl;

import com.be.scamshield.constant.*;
import com.be.scamshield.dto.partner.PartnerSuggestionResponse;
import com.be.scamshield.dto.request.PartnerSuggestionRequest;
import com.be.scamshield.dto.partner.PartnerIncidentResponse;
import com.be.scamshield.entity.*;
import com.be.scamshield.exception.*;
import com.be.scamshield.repository.*;
import com.be.scamshield.service.IConfirmedIndicatorService;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import java.time.Clock;
import java.time.LocalDateTime;
import java.util.List;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.Objects;
import java.util.stream.Stream;

@Service
@RequiredArgsConstructor
@Transactional
public class ConfirmedIndicatorServiceImpl implements IConfirmedIndicatorService {
    private final ConfirmedIndicatorRepository indicators;
    private final PartnerProfileRepository partners;
    private final UserRepository users;
    private final AuditLogRepository audits;
    private final Clock clock;
    private final ReportRepository reports;
    private final ReportEvidenceRepository evidence;
    private final PartnerOfficialAlertRepository submissions;
    private final DisputeRepository disputes;
    private final BlacklistLookupCacheService blacklistLookupCacheService;

    private PartnerProfile verified(Long id) {
        var partner = partners.findById(id).orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy đối tác"));
        if (partner.getVerificationStatus() != PartnerVerificationStatus.VERIFIED) {
            throw new BadRequestException("Chỉ được liên kết với đối tác đã xác minh");
        }
        return partner;
    }

    @Override
    @Transactional(readOnly = true)
    public PartnerIncidentResponse detail(Long id) {
        return PartnerIncidentMapping.response(indicators.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy chỉ báo đã xác nhận")));
    }

    @Override
    public void confirmAssociation(ConfirmedIndicator indicator, Long partnerId, String reason, String summary, Long moderatorId) {
        if (partnerId == null) return;
        if (indicator.getStatus() != ConfirmedIndicatorStatus.ACTIVE) {
            throw new DisputeConflictException("Không thể khôi phục chỉ báo đã rút lại xác nhận");
        }
        var current = indicator.getImpersonatedPartner();
        if (indicator.getPartnerReviewedAt() != null) {
            if (current != null && !partnerId.equals(current.getId())) {
                throw new DisputeConflictException("Chỉ báo đã có liên kết thương hiệu; không thể thay đổi sau khi phê duyệt");
            }
            return;
        }
        // Legacy associations without a brand review are corrected by this first explicit review.
        apply(indicator, partnerId, reason, summary, moderatorId, "Xác nhận thương hiệu bị mạo danh và nội dung công khai");
        indicators.save(indicator);
        if (blacklistLookupCacheService != null && indicator.getIndicator() != null) {
            blacklistLookupCacheService.evict(indicator.getIndicator().getId());
        }
    }

    private void apply(ConfirmedIndicator indicator, Long partnerId, String reason, String summary, Long moderatorId, String auditReason) {
        if (reason == null || reason.isBlank() || reason.length() > 255
                || summary == null || summary.isBlank() || summary.length() > 4000) {
            throw new BadRequestException("Cần lý do công khai và tóm tắt bằng chứng an toàn, đúng giới hạn");
        }
        var before = indicator.getImpersonatedPartner();
        var next = partnerId == null ? null : verified(partnerId);
        var moderator = users.findById(moderatorId).orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy người xét duyệt"));
        boolean firstReview = indicator.getPartnerReviewedAt() == null;
        boolean reassigned = !Objects.equals(before == null ? null : before.getId(), partnerId);
        indicator.setImpersonatedPartner(next);
        indicator.setPublicReason(reason.strip());
        indicator.setPublicEvidenceSummary(summary.strip());
        indicator.setPartnerReviewedAt(LocalDateTime.now(clock));
        indicator.setPartnerReviewedBy(moderator);
        audits.append(AuditLog.builder().actorUser(moderator).entityType("CONFIRMED_INDICATOR")
                .entityId(indicator.getId()).action(firstReview ? "CONFIRM_IMPERSONATED_PARTNER" : reassigned ? "UPDATE_IMPERSONATED_PARTNER" : "UPDATE_PUBLIC_INCIDENT_EVIDENCE")
                .previousValue(before == null ? null : before.getId().toString())
                .newValue(partnerId == null ? null : partnerId.toString()).reason(auditReason)
                .createdAt(indicator.getPartnerReviewedAt()).build());
    }

    @Override
    @Transactional(readOnly = true)
    public List<PartnerSuggestionResponse> suggestPartners(PartnerSuggestionRequest request) {
        if (!request.isSingleSource()) throw new BadRequestException("Cần đúng một nguồn hồ sơ");
        List<SourceContent> sources = suggestionContent(request);
        String text = String.join("\n", sources.stream().map(SourceContent::text).toList());
        record Ranked(PartnerProfile partner, PartnerSuggestionMatcher.Match match) { }
        return partners.findByVerificationStatus(PartnerVerificationStatus.VERIFIED).stream()
                .map(partner -> new Ranked(partner, PartnerSuggestionMatcher.match(text, partner)))
                .filter(candidate -> candidate.match().score() > 0)
                .sorted(Comparator.comparingInt((Ranked candidate) -> candidate.match().score()).reversed()
                        .thenComparing(candidate -> PartnerSuggestionMatcher.normalize(candidate.partner().getBrandName()))
                        .thenComparing(candidate -> candidate.partner().getId()))
                .map(candidate -> new PartnerSuggestionResponse(candidate.partner().getId(),
                        candidate.partner().getBrandName(), candidate.match().reasons(),
                        matchedSources(sources, candidate.partner())))
                .toList();
    }

    private List<SourceContent> suggestionContent(PartnerSuggestionRequest request) {
        List<SourceContent> content = new ArrayList<>();
        if (request.getReportId() != null) {
            appendReport(content, reports.findById(request.getReportId())
                    .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy báo cáo")));
        } else if (request.getPartnerSubmissionId() != null) {
            var submission = submissions.findById(request.getPartnerSubmissionId())
                    .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy hồ sơ đối tác"));
            append(content, submission.getTitle(), submission.getDescription());
        } else if (request.getDisputeId() != null) {
            var dispute = disputes.findById(request.getDisputeId())
                    .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy hồ sơ phản bác"));
            if (dispute.getStatus() == DisputeStatus.DRAFT) {
                throw new ResourceNotFoundException("Không tìm thấy hồ sơ phản bác đã nộp");
            }
            append(content, dispute.getReason());
            if (dispute.getConfirmedIndicator() != null) appendIndicator(content, dispute.getConfirmedIndicator());
        } else {
            appendIndicator(content, indicators.findById(request.getConfirmedIndicatorId())
                    .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy chỉ báo")));
        }
        return List.copyOf(content);
    }

    private void appendIndicator(List<SourceContent> content, ConfirmedIndicator indicator) {
        append(content, indicator.getPublicReason(), indicator.getPublicEvidenceSummary());
        if (indicator.getIndicator() != null) append(content, indicator.getIndicator().getNormalizedValue(), indicator.getIndicator().getDisplayValue());
        if (indicator.getSourceReport() != null) appendReport(content, indicator.getSourceReport());
        // Do not match against the current partner name: the association itself is not evidence.
    }

    private void appendReport(List<SourceContent> content, Report report) {
        appendSource(content, "REPORT_DESCRIPTION", null, "Mô tả báo cáo", report.getDescription());
        appendSource(content, "REPORTED_MESSAGE", null, "Nội dung tin nhắn báo cáo", report.getReportedMessage());
        if (report.getIndicator() != null) appendSource(content, "INDICATOR", null, "Đối tượng được báo cáo", String.join("\n", Stream.of(report.getIndicator().getNormalizedValue(), report.getIndicator().getDisplayValue())
                .filter(Objects::nonNull).distinct().toList()));
        evidence.findByReportId(report.getId()).stream().sorted(Comparator.comparing(ReportEvidence::getId))
                .forEach(item -> appendSource(content, "EVIDENCE_OCR", item.getId(),
                        "OCR bằng chứng #" + item.getId() + (item.getFileName() == null ? "" : " · " + item.getFileName()), item.getOcrText()));
    }

    private void append(List<SourceContent> content, String... values) {
        for (String value : values) if (value != null && !value.isBlank()) appendSource(content, "CASE_CONTENT", null, "Nội dung hồ sơ", value);
    }
    private record SourceContent(String type, Long evidenceId, String label, String text) { }

    private void appendSource(List<SourceContent> sources, String type, Long evidenceId, String label, String text) {
        if (text != null && !text.isBlank()) sources.add(new SourceContent(type, evidenceId, label, text));
    }

    private List<PartnerSuggestionResponse.MatchSource> matchedSources(List<SourceContent> sources, PartnerProfile partner) {
        return sources.stream().map(source -> {
            var match = PartnerSuggestionMatcher.match(source.text(), partner);
            // OCR is used for matching only; return provenance without private evidence text.
            String sourceText = "EVIDENCE_OCR".equals(source.type()) ? null : source.text();
            return new PartnerSuggestionResponse.MatchSource(source.type(), source.evidenceId(),
                    source.label(), sourceText, match.reasons());
        }).filter(source -> !source.reasons().isEmpty()).toList();
    }
}
