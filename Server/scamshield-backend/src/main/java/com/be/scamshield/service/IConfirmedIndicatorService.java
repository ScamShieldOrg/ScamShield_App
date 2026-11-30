package com.be.scamshield.service;

import java.util.List;
import com.be.scamshield.dto.partner.PartnerSuggestionResponse;
import com.be.scamshield.dto.request.PartnerSuggestionRequest;
import com.be.scamshield.dto.partner.PartnerIncidentResponse;
import com.be.scamshield.entity.ConfirmedIndicator;

public interface IConfirmedIndicatorService {
    PartnerIncidentResponse detail(Long id);
    List<PartnerSuggestionResponse> suggestPartners(PartnerSuggestionRequest request);
    void confirmAssociation(ConfirmedIndicator indicator, Long partnerId, String publicReason,
                            String evidenceSummary, Long moderatorId);
}
