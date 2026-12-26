package com.be.scamshield.service;

import com.be.scamshield.dto.response.ReportAudioEvidenceResponse;
import com.be.scamshield.security.UserPrincipal;

public interface IReportAudioEvidenceService {
    ReportAudioEvidenceResponse forOwner(Long reportId, UserPrincipal user, boolean playback);
    ReportAudioEvidenceResponse forModerator(Long reportId, UserPrincipal user, boolean playback);
}
