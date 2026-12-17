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
public class CommunityFeedItemResponse {
    private Long id;
    private String indicatorType;
    private String normalizedValue;
    private String displayValue;
    private String categoryCode;
    private String categoryName;
    private String sourceName;
    private String sourceUrl;
    private String reportedAt;
    private String evidenceSummary;
    private List<String> extractedFrom;
    private String verdict;
    private int riskScore;
    private String blacklistStatus;
    private LocalDateTime updatedAt;
}
