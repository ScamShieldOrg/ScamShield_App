package com.be.scamshield.serviceImpl;

import com.be.scamshield.dto.partner.PartnerIncidentResponse;
import com.be.scamshield.entity.ConfirmedIndicator;

final class PartnerIncidentMapping {
    private PartnerIncidentMapping() { }

    static PartnerIncidentResponse response(ConfirmedIndicator c) {
        var i = c.getIndicator();
        var p = c.getImpersonatedPartner();
        return new PartnerIncidentResponse(c.getId(), i.getId(), i.getType().name(), i.getNormalizedValue(),
                c.getCategory() == null ? null : c.getCategory().getName(), c.getStatus().name(),
                c.getConfirmedAt(), c.getPublicReason(), c.getPublicEvidenceSummary(), c.getRetractedAt(),
                p == null ? null : p.getId(), p == null ? null : p.getBrandName(),
                c.getPartnerReviewedAt(), c.getVersion());
    }
}
