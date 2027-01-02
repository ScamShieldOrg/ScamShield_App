package com.be.scamshield.dto.admin;

import com.fasterxml.jackson.annotation.JsonProperty;

import java.math.BigDecimal;
import java.util.List;

public record AdminAiThresholdStateResponse(
        VersionItem active,
        ThresholdValues defaults,
        ThresholdBounds bounds,
        LockedCalibration lockedCalibration,
        String policyVersion,
        @JsonProperty("isDefault") boolean isDefault,
        List<VersionItem> versions
) {
    public record ThresholdValues(
            BigDecimal tier1TauLow,
            BigDecimal tier1TauHigh,
            BigDecimal tier2LowRiskThreshold,
            BigDecimal tier2ScamRiskThreshold
    ) {
    }

    public record ThresholdBounds(
            BigDecimal tier1TauLowMin,
            BigDecimal tier1TauLowMax,
            BigDecimal tier1TauHighMin,
            BigDecimal tier1TauHighMax,
            BigDecimal tier1MinGap,
            BigDecimal tier2LowRiskMin,
            BigDecimal tier2LowRiskMax,
            BigDecimal tier2ScamRiskMin,
            BigDecimal tier2ScamRiskMax,
            BigDecimal tier2MinGap
    ) {
    }

    public record LockedCalibration(
            String tier1ModelVersion,
            BigDecimal tier1Temperature,
            BigDecimal tier2UnanimousScamThreshold,
            BigDecimal tier2DefenderMaxVeto,
            BigDecimal tier2DefenderMinConfidence,
            boolean guardrailsLocked
    ) {
    }

    public record VersionItem(
            int version,
            BigDecimal tier1TauLow,
            BigDecimal tier1TauHigh,
            BigDecimal tier2LowRiskThreshold,
            BigDecimal tier2ScamRiskThreshold,
            String reason,
            String actionType,
            Integer sourceVersion,
            Long changedByUserId,
            String changedByName,
            @JsonProperty("isActive") boolean isActive,
            String createdAt
    ) {
    }
}
