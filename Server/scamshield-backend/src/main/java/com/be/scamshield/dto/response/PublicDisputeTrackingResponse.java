package com.be.scamshield.dto.response;

import com.be.scamshield.constant.ConfirmedIndicatorStatus;
import com.be.scamshield.constant.DisputeIndicatorType;
import com.be.scamshield.constant.DisputeStatus;
import io.swagger.v3.oas.annotations.media.Schema;

import java.time.LocalDateTime;

@Schema(description = "Trạng thái hồ sơ khiếu nại công khai theo mã hồ sơ và mã theo dõi")
public record PublicDisputeTrackingResponse(
        Long id,
        String disputeCode,
        DisputeStatus status,
        DisputeIndicatorType indicatorType,
        String indicatorValue,
        ConfirmedIndicatorStatus blacklistStatus,
        LocalDateTime retractedAt,
        String progressMessage,
        String resolutionAction,
        String resolutionReason,
        LocalDateTime createdAt,
        LocalDateTime updatedAt,
        LocalDateTime resolvedAt,
        int evidenceCount
) { }
