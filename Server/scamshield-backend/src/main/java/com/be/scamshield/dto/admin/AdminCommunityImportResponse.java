package com.be.scamshield.dto.admin;

import com.be.scamshield.dto.request.AdminCommunityImportRequest.ImportMode;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.util.List;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class AdminCommunityImportResponse {

    public enum ItemOutcome {
        QUEUED_PENDING,
        CONFIRMED_ACTIVE,
        SKIPPED_WHITELISTED,
        SKIPPED_ALREADY_CONFIRMED,
        SKIPPED_DUPLICATE_PENDING,
        SKIPPED_INVALID_OR_REJECTED_ROLE
    }

    private ImportMode mode;
    private int totalReceived;
    private int queuedForReview;
    private int confirmedDirectly;
    private int skippedWhitelisted;
    private int skippedAlreadyConfirmed;
    private int skippedDuplicatePending;
    private int skippedInvalidOrRejectedRole;
    private List<ImportItemResult> items;

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class ImportItemResult {
        private String indicatorType;
        private String normalizedValue;
        private ItemOutcome outcome;
        private Long indicatorId;
        private Long reportId;
        private Long confirmedIndicatorId;
        private String message;
    }
}
