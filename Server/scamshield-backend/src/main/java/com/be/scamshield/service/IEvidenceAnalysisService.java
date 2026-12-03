package com.be.scamshield.service;

import com.be.scamshield.constant.EvidenceAnalysisStatus;

public interface IEvidenceAnalysisService {
    EvidenceAnalysisStatus enqueue(Long reportId, Long evidenceId);
}
