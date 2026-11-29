package com.be.scamshield.dto.partner;

import java.time.LocalDateTime;

/** Explicit public projection: no reporter, original evidence or internal review notes. */
public record PartnerIncidentResponse(
        Long id, Long indicatorId, String indicatorType, String indicatorValue,
        String category, String status, LocalDateTime confirmedAt, String publicReason,
        String publicEvidenceSummary, LocalDateTime retractedAt, Long partnerId,
        String partnerName, LocalDateTime partnerReviewedAt, long version) {
}
