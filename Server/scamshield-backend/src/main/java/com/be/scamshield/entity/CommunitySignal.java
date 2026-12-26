package com.be.scamshield.entity;

import com.be.scamshield.constant.CommunitySignalBlacklistStatus;
import com.be.scamshield.constant.IndicatorType;
import com.be.scamshield.constant.RagSyncStatus;
import jakarta.persistence.*;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.LocalDateTime;

@Entity
@Table(
        name = "community_signals",
        uniqueConstraints = @UniqueConstraint(
                name = "uk_community_signals_type_value",
                columnNames = {"indicator_type", "normalized_value"}
        ),
        indexes = {
                @Index(name = "idx_community_signals_source", columnList = "source_name"),
                @Index(name = "idx_community_signals_rag_status", columnList = "rag_sync_status"),
                @Index(name = "idx_community_signals_bl_status", columnList = "blacklist_status"),
                @Index(name = "idx_community_signals_updated", columnList = "updated_at")
        }
)
@Data
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class CommunitySignal {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Enumerated(EnumType.STRING)
    @Column(name = "indicator_type", nullable = false, length = 32)
    private IndicatorType indicatorType;

    @Column(name = "normalized_value", nullable = false, length = 255)
    private String normalizedValue;

    @Column(name = "display_value", length = 255)
    private String displayValue;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "category_id")
    private ScamCategory category;

    @Column(name = "category_code", length = 64)
    private String categoryCode;

    @Column(name = "source_name", nullable = false, length = 100)
    private String sourceName;

    @Column(name = "source_url", length = 1000)
    private String sourceUrl;

    @Column(name = "reported_at", length = 32)
    private String reportedAt;

    @Column(name = "evidence_summary", columnDefinition = "text")
    private String evidenceSummary;

    @Column(name = "extracted_from", length = 120)
    private String extractedFrom;

    @Column(name = "phone_role", length = 40)
    private String phoneRole;

    @Column(name = "verdict", length = 40)
    private String verdict;

    @Column(name = "risk_score", nullable = false)
    private int riskScore;

    @Enumerated(EnumType.STRING)
    @Column(name = "blacklist_status", nullable = false, length = 32)
    @Builder.Default
    private CommunitySignalBlacklistStatus blacklistStatus = CommunitySignalBlacklistStatus.UNVERIFIED;

    @Column(name = "linked_report_id")
    private Long linkedReportId;

    @Enumerated(EnumType.STRING)
    @Column(name = "rag_sync_status", nullable = false, length = 32)
    @Builder.Default
    private RagSyncStatus ragSyncStatus = RagSyncStatus.NOT_SYNCED;

    @Column(name = "rag_synced_at")
    private LocalDateTime ragSyncedAt;

    @Column(name = "rag_last_error", length = 500)
    private String ragLastError;

    @Column(name = "created_at", nullable = false)
    private LocalDateTime createdAt;

    @Column(name = "updated_at", nullable = false)
    private LocalDateTime updatedAt;
}
