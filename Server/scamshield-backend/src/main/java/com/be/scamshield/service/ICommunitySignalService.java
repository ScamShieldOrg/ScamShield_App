package com.be.scamshield.service;

import com.be.scamshield.dto.PaginatedResponse;
import com.be.scamshield.dto.admin.AdminCommunitySignalActionResponse;
import com.be.scamshield.dto.admin.DataCollectorStatusResponse.CollectedIndicatorPreview;
import com.be.scamshield.dto.request.AdminCommunitySignalActionRequest;
import com.be.scamshield.dto.request.CommunityFeedFilterRequest;
import com.be.scamshield.dto.response.CommunityFeedItemResponse;

import java.util.List;

public interface ICommunitySignalService {

    record CleanedSignalInput(
            String indicatorType,
            String normalizedValue,
            String displayValue,
            String primaryCategory,
            String verdict,
            String phoneRole,
            String crawlStatus,
            String reportedAt,
            int riskScore,
            List<String> sources,
            List<String> extractedFrom,
            List<String> sourceUrls,
            String evidenceSummary
    ) {}

    record UpsertSummary(int insertedCount, int updatedCount, int skippedCount) {}

    UpsertSummary upsertFromCleanedRecords(List<CleanedSignalInput> records, boolean onlyNew);

    PaginatedResponse<CommunityFeedItemResponse> getPublicCommunityFeed(CommunityFeedFilterRequest filter);

    AdminCommunitySignalActionResponse promoteToModerationQueue(
            Long adminUserId,
            AdminCommunitySignalActionRequest request
    );

    AdminCommunitySignalActionResponse syncToRag(
            Long adminUserId,
            AdminCommunitySignalActionRequest request
    );

    List<CollectedIndicatorPreview> getRecentPreviews(int limit);

    long countRagSynced();

    long countTotalSignals();
}
