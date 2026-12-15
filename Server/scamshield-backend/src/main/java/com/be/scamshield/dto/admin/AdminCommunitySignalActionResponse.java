package com.be.scamshield.dto.admin;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.util.List;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class AdminCommunitySignalActionResponse {
    private int totalRequested;
    private int succeeded;
    private int skipped;
    private int failed;
    private List<SignalActionItemResult> items;

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class SignalActionItemResult {
        private Long signalId;
        private String normalizedValue;
        private String status;
        private Long reportId;
        private String ragSyncStatus;
        private String message;
    }
}
