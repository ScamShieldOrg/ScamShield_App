package com.be.scamshield.service;

import com.be.scamshield.dto.PaginatedResponse;
import com.be.scamshield.dto.partner.*;

public interface IPartnerIncidentService {
    PaginatedResponse<PartnerIncidentResponse> list(Long userId, PartnerIncidentFilter filter);
    PartnerIncidentSummary summary(Long userId, PartnerIncidentFilter filter);
    PartnerIncidentResponse detail(Long userId, Long id);
}
