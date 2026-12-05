package com.be.scamshield.dto.response;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.LocalDateTime;
import java.util.List;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class ModeratorAbuseSuspectResponse {
    private Long userId;
    private String userCode;
    private String fullName;
    private String email;
    private String userStatus;
    private Integer reputationPoints;
    private LocalDateTime joinedAt;

    private long reports24h;
    private long reports7d;
    private long totalReports;
    private long reviewedReports;
    private long rejectedReports;
    private int rejectedRate;
    private long maliciousRejectsCount;
    private long accidentalRejectsCount;
    private long distinctTargetsCount;
    private long verifiedTargetsCount;

    private String suggestedFlagType;
    private String detectionReason;
    private boolean escalated;
    private String latestEscalationCode;
    private String latestEscalationStatus;
    private LocalDateTime latestReportAt;

    private List<SuspectReportItem> relatedReports;
    private List<PreviousEscalationItem> previousEscalations;

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class PreviousEscalationItem {
        private Long id;
        private String escalationCode;
        private String status;
        private String flagType;
        private String reason;
        private LocalDateTime createdAt;
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class SuspectReportItem {
        private Long id;
        private String reportCode;
        private String targetValue;
        private String status;
        private String moderationReason;
        private boolean whitelisted;
        private LocalDateTime createdAt;
    }
}
