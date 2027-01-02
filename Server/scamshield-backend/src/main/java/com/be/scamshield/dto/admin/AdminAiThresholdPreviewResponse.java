package com.be.scamshield.dto.admin;

import java.math.BigDecimal;
import java.util.List;

public record AdminAiThresholdPreviewResponse(
        BigDecimal scamProbability,
        BigDecimal latencyMs,
        List<String> matchedCues,
        boolean urlThreatMatch,
        Tier1Decision currentDecision,
        Tier1Decision candidateDecision,
        boolean routingChanged
) {
    public record Tier1Decision(
            String routing,
            String fastpathVerdict,
            boolean guardrailTriggered,
            String guardrailReason,
            BigDecimal tauLow,
            BigDecimal tauHigh
    ) {
    }
}
