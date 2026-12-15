package com.be.scamshield.dto.admin;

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
public class DataCollectorStatusResponse {
    private boolean cronEnabled;
    private String cronExpression;
    private boolean running;
    private LocalDateTime lastRunAt;
    private String lastTriggerType;
    private String lastRunStatus;
    private String lastMessage;
    private int lastInsertedCount;
    private int lastSkippedExistingCount;
    private int totalCleanedFileRecords;
    private long ragSyncedCount;
    private long totalSignalsCount;
    private List<CollectedIndicatorPreview> recentItems;

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class CollectedIndicatorPreview {
        private Long signalId;
        private String indicatorType;
        private String normalizedValue;
        private String displayValue;
        private String primaryCategory;
        private String primaryCategoryName;
        private String verdict;
        private String freshness;
        private Integer ageDays;
        private String crawlStatus;
        private String reportedAt;
        private int riskScore;
        private List<String> sources;
        private List<String> extractedFrom;
        private List<String> sourceUrls;
        private String evidenceSummary;
        private String blacklistStatus;
        private String ragSyncStatus;
        private LocalDateTime ragSyncedAt;
    }
}
