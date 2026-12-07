package com.be.scamshield.serviceImpl;

import com.be.scamshield.constant.AbuseFlagStatus;
import com.be.scamshield.constant.AbuseFlagType;
import com.be.scamshield.constant.ModerationReasonCode;
import com.be.scamshield.constant.PartnerVerificationStatus;
import com.be.scamshield.constant.ReportStatus;
import com.be.scamshield.dto.response.ModeratorAbuseSuspectResponse;
import com.be.scamshield.dto.response.ModeratorAbuseSuspectResponse.PreviousEscalationItem;
import com.be.scamshield.dto.response.ModeratorAbuseSuspectResponse.SuspectReportItem;
import com.be.scamshield.entity.AbuseFlag;
import com.be.scamshield.entity.ModerationAction;
import com.be.scamshield.entity.Report;
import com.be.scamshield.entity.WhitelistEntry;
import com.be.scamshield.repository.AbuseFlagRepository;
import com.be.scamshield.repository.ModerationActionRepository;
import com.be.scamshield.repository.ReportRepository;
import com.be.scamshield.repository.ReportRepository.AbuseSuspectAggregate;
import com.be.scamshield.repository.WhitelistEntryRepository;
import com.be.scamshield.service.IModeratorAbuseSuspectService;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.StringUtils;

import java.time.Clock;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
public class ModeratorAbuseSuspectServiceImpl implements IModeratorAbuseSuspectService {

    public static final long SUSPECT_24H_REPORT_THRESHOLD = 3L;
    public static final long SUSPECT_7D_REPORT_THRESHOLD = 5L;
    public static final long SUSPECT_REJECTED_COUNT_THRESHOLD = 2L;
    public static final double SUSPECT_REJECTED_RATE_THRESHOLD = 50.0d;

    private final ReportRepository reportRepository;
    private final AbuseFlagRepository abuseFlagRepository;
    private final ModerationActionRepository moderationActionRepository;
    private final WhitelistEntryRepository whitelistEntryRepository;
    private final Clock applicationClock;

    @Override
    @Transactional(readOnly = true)
    public List<ModeratorAbuseSuspectResponse> getSuspects(String tab, String search) {
        LocalDateTime now = LocalDateTime.now(applicationClock);
        LocalDateTime since24h = now.minusHours(24);
        LocalDateTime since7d = now.minusDays(7);

        List<AbuseSuspectAggregate> aggregates = reportRepository.findAbuseSuspectAggregates(
                since24h,
                since7d,
                SUSPECT_24H_REPORT_THRESHOLD,
                SUSPECT_7D_REPORT_THRESHOLD,
                SUSPECT_REJECTED_COUNT_THRESHOLD,
                SUSPECT_REJECTED_RATE_THRESHOLD
        );
        if (aggregates.isEmpty()) {
            return List.of();
        }

        List<Long> userIds = aggregates.stream().map(AbuseSuspectAggregate::getUserId).toList();

        Map<Long, List<AbuseFlag>> flagsByUser = abuseFlagRepository.findByUserIdInOrderByCreatedAtDescIdDesc(userIds)
                .stream()
                .collect(Collectors.groupingBy(flag -> flag.getUser().getId()));

        List<Report> allReports = reportRepository.findByReporterUserIdInOrderByCreatedAtDescIdDesc(userIds);
        Map<Long, List<Report>> reportsByUser = allReports.stream()
                .collect(Collectors.groupingBy(report -> report.getReporterUser().getId()));

        List<Long> reportIds = allReports.stream().map(Report::getId).toList();
        Map<Long, ModerationAction> latestActionByReport = new HashMap<>();
        if (!reportIds.isEmpty()) {
            for (ModerationAction action : moderationActionRepository.findByReportIdInOrderByCreatedAtDescIdDesc(reportIds)) {
                latestActionByReport.putIfAbsent(action.getReport().getId(), action);
            }
        }

        Set<Long> indicatorIds = allReports.stream()
                .map(Report::getIndicator)
                .filter(ind -> ind != null && ind.getId() != null)
                .map(ind -> ind.getId())
                .collect(Collectors.toSet());
        Set<Long> whitelistedIndicatorIds = new HashSet<>();
        if (!indicatorIds.isEmpty()) {
            for (WhitelistEntry entry : whitelistEntryRepository.findVerifiedForCheck(
                    indicatorIds, PartnerVerificationStatus.VERIFIED, now)) {
                if (entry.getIndicator() != null) {
                    whitelistedIndicatorIds.add(entry.getIndicator().getId());
                }
            }
        }

        String normalizedTab = StringUtils.hasText(tab) ? tab.trim().toUpperCase(Locale.ROOT) : "PENDING";
        String normalizedSearch = StringUtils.hasText(search) ? search.trim().toLowerCase(Locale.ROOT) : null;

        List<ModeratorAbuseSuspectResponse> results = new ArrayList<>();
        for (AbuseSuspectAggregate agg : aggregates) {
            Long userId = agg.getUserId();
            List<AbuseFlag> userFlags = flagsByUser.getOrDefault(userId, List.of());
            AbuseFlag pendingFlag = userFlags.stream()
                    .filter(f -> AbuseFlagStatus.PENDING.name().equals(f.getStatus()))
                    .findFirst()
                    .orElse(null);
            AbuseFlag openFlag = userFlags.stream()
                    .filter(f -> AbuseFlagStatus.OPEN.name().equals(f.getStatus()))
                    .findFirst()
                    .orElse(null);

            LocalDateTime maxDismissedAt = pendingFlag != null ? null : userFlags.stream()
                    .filter(f -> AbuseFlagStatus.DISMISSED.name().equals(f.getStatus()))
                    .map(f -> f.getResolvedAt() != null ? f.getResolvedAt() : f.getCreatedAt())
                    .filter(Objects::nonNull)
                    .max(LocalDateTime::compareTo)
                    .orElse(null);

            boolean openFlagSupersededByDismissal = openFlag != null && maxDismissedAt != null
                    && (openFlag.getCreatedAt() == null || !maxDismissedAt.isBefore(openFlag.getCreatedAt()));

            LocalDateTime latestDismissedAt = (pendingFlag != null || (openFlag != null && !openFlagSupersededByDismissal))
                    ? null
                    : maxDismissedAt;

            List<Report> userReports = reportsByUser.getOrDefault(userId, List.of()).stream()
                    .filter(r -> latestDismissedAt == null || (r.getCreatedAt() != null && r.getCreatedAt().isAfter(latestDismissedAt)))
                    .toList();

            if (latestDismissedAt != null) {
                if (userReports.isEmpty()) {
                    continue;
                }
                long postDismiss24h = userReports.stream()
                        .filter(r -> r.getCreatedAt() != null && !r.getCreatedAt().isBefore(since24h))
                        .count();
                long postDismiss7d = userReports.stream()
                        .filter(r -> r.getCreatedAt() != null && !r.getCreatedAt().isBefore(since7d))
                        .count();
                long postDismissRejected7d = userReports.stream()
                        .filter(r -> r.getCreatedAt() != null && !r.getCreatedAt().isBefore(since7d)
                                && r.getStatus() == ReportStatus.REJECTED)
                        .count();
                double postDismissRejectedRate = postDismiss7d > 0
                        ? (postDismissRejected7d * 100.0d) / postDismiss7d
                        : 0.0d;
                boolean stillSuspicious = postDismiss24h >= SUSPECT_24H_REPORT_THRESHOLD
                        || postDismiss7d >= SUSPECT_7D_REPORT_THRESHOLD
                        || (postDismissRejected7d >= SUSPECT_REJECTED_COUNT_THRESHOLD
                                && postDismissRejectedRate >= SUSPECT_REJECTED_RATE_THRESHOLD);
                if (!stillSuspicious) {
                    continue;
                }
            }

            boolean hasNewReportsAfterOpenFlag = openFlag != null
                    && !"BANNED".equalsIgnoreCase(agg.getUserStatus())
                    && userReports.stream().anyMatch(r ->
                            r.getCreatedAt() != null && openFlag.getCreatedAt() != null
                                    && r.getCreatedAt().isAfter(openFlag.getCreatedAt()));

            boolean escalated = pendingFlag != null || (openFlag != null && !hasNewReportsAfterOpenFlag);
            AbuseFlag activeFlag = pendingFlag != null ? pendingFlag : openFlag;

            if ("PENDING".equals(normalizedTab) && escalated) {
                continue;
            }
            if ("ESCALATED".equals(normalizedTab) && !escalated) {
                continue;
            }

            String userCode = String.format(Locale.ROOT, "U-%05d", userId);
            if (normalizedSearch != null) {
                boolean matches = (agg.getFullName() != null && agg.getFullName().toLowerCase(Locale.ROOT).contains(normalizedSearch))
                        || (agg.getEmail() != null && agg.getEmail().toLowerCase(Locale.ROOT).contains(normalizedSearch))
                        || userCode.toLowerCase(Locale.ROOT).contains(normalizedSearch);
                if (!matches) {
                    continue;
                }
            }

            long reports7d = agg.getReports7d();
            long reviewed = agg.getReviewedReports();
            long rejected = agg.getRejectedReports();
            long rateDenominator = reports7d > 0 ? reports7d : agg.getTotalReports();
            int rejectedRate = rateDenominator > 0 ? (int) Math.round((rejected * 100.0d) / rateDenominator) : 0;

            long maliciousRejects = 0;
            long accidentalRejects = 0;
            for (Report r : userReports) {
                if (r.getStatus() == ReportStatus.REJECTED && r.getCreatedAt() != null && !r.getCreatedAt().isBefore(since7d)) {
                    ModerationAction action = latestActionByReport.get(r.getId());
                    String code = action == null ? null : action.getReasonCode();
                    if (ModerationReasonCode.FALSE_OR_MALICIOUS_REPORT.name().equals(code)
                            || ModerationReasonCode.WHITELISTED_LEGITIMATE_ENTITY.name().equals(code)) {
                        maliciousRejects++;
                    } else if (ModerationReasonCode.INSUFFICIENT_EVIDENCE.name().equals(code)
                            || ModerationReasonCode.UNVERIFIABLE_INDICATOR.name().equals(code)) {
                        accidentalRejects++;
                    }
                }
            }

            long verifiedTargetsCount = userReports.stream()
                    .map(Report::getIndicator)
                    .filter(ind -> ind != null && whitelistedIndicatorIds.contains(ind.getId()))
                    .map(ind -> ind.getId())
                    .distinct()
                    .count();

            List<SuspectReportItem> reportItems = userReports.stream()
                    .limit(100)
                    .map(r -> {
                        ModerationAction action = latestActionByReport.get(r.getId());
                        String targetVal = r.getIndicator() == null ? "Đối tượng báo cáo"
                                : StringUtils.hasText(r.getIndicator().getDisplayValue())
                                        ? r.getIndicator().getDisplayValue()
                                        : r.getIndicator().getNormalizedValue();
                        boolean whitelisted = r.getIndicator() != null
                                && whitelistedIndicatorIds.contains(r.getIndicator().getId());
                        return SuspectReportItem.builder()
                                .id(r.getId())
                                .reportCode("RPT-" + r.getId())
                                .targetValue(targetVal)
                                .status(r.getStatus() == null ? ReportStatus.PENDING.name() : r.getStatus().name())
                                .moderationReason(action == null ? null : action.getReason())
                                .whitelisted(whitelisted)
                                .createdAt(r.getCreatedAt())
                                .build();
                    })
                    .toList();

            boolean isHighReject = rejected >= SUSPECT_REJECTED_COUNT_THRESHOLD && rejectedRate >= SUSPECT_REJECTED_RATE_THRESHOLD;
            boolean isBulk = agg.getReports24h() >= SUSPECT_24H_REPORT_THRESHOLD || agg.getReports7d() >= SUSPECT_7D_REPORT_THRESHOLD;
            String suggestedFlagType = isHighReject && !isBulk
                    ? AbuseFlagType.REPEATED_UNFOUNDED_REPORTING.name()
                    : AbuseFlagType.BULK_REPORTING.name();
            String detectionReason = buildDetectionReason(
                    agg.getReports24h(), agg.getReports7d(), rejected, reviewed, rejectedRate,
                    maliciousRejects, accidentalRejects, verifiedTargetsCount,
                    hasNewReportsAfterOpenFlag ? activeFlag : null);

            List<PreviousEscalationItem> previousEscalations = userFlags.stream()
                    .map(f -> PreviousEscalationItem.builder()
                            .id(f.getId())
                            .escalationCode(String.format(Locale.ROOT, "ESC-%04d", f.getId()))
                            .status(f.getStatus())
                            .flagType(f.getFlagType())
                            .reason(f.getReason())
                            .createdAt(f.getCreatedAt())
                            .build())
                    .toList();

            results.add(ModeratorAbuseSuspectResponse.builder()
                    .userId(userId)
                    .userCode(userCode)
                    .fullName(agg.getFullName())
                    .email(agg.getEmail())
                    .userStatus(agg.getUserStatus())
                    .reputationPoints(agg.getReputationPoints())
                    .joinedAt(agg.getJoinedAt())
                    .reports24h(agg.getReports24h())
                    .reports7d(agg.getReports7d())
                    .totalReports(agg.getTotalReports())
                    .reviewedReports(reviewed)
                    .rejectedReports(rejected)
                    .rejectedRate(rejectedRate)
                    .maliciousRejectsCount(maliciousRejects)
                    .accidentalRejectsCount(accidentalRejects)
                    .distinctTargetsCount(agg.getDistinctTargets())
                    .verifiedTargetsCount(verifiedTargetsCount)
                    .suggestedFlagType(suggestedFlagType)
                    .detectionReason(detectionReason)
                    .escalated(escalated)
                    .latestEscalationCode(activeFlag == null ? null : String.format(Locale.ROOT, "ESC-%04d", activeFlag.getId()))
                    .latestEscalationStatus(activeFlag == null ? null : activeFlag.getStatus())
                    .latestReportAt(agg.getLatestReportAt())
                    .relatedReports(reportItems)
                    .previousEscalations(previousEscalations)
                    .build());
        }
        return results;
    }

    private String buildDetectionReason(
            long reports24h,
            long reports7d,
            long rejected,
            long reviewed,
            int rejectedRate,
            long maliciousRejects,
            long accidentalRejects,
            long verifiedTargetsCount,
            AbuseFlag priorOpenFlag) {
        List<String> signals = new ArrayList<>();
        if (priorOpenFlag != null) {
            signals.add("Tái phạm sau hồ sơ theo dõi ESC-" + String.format(Locale.ROOT, "%04d", priorOpenFlag.getId()));
        }
        if (reports24h >= SUSPECT_24H_REPORT_THRESHOLD) {
            signals.add("Gửi " + reports24h + " báo cáo trong 24h qua (ngưỡng >= " + SUSPECT_24H_REPORT_THRESHOLD + ")");
        } else if (reports7d >= SUSPECT_7D_REPORT_THRESHOLD) {
            signals.add("Gửi " + reports7d + " báo cáo trong 7 ngày qua (ngưỡng >= " + SUSPECT_7D_REPORT_THRESHOLD + ")");
        }
        if (rejected >= SUSPECT_REJECTED_COUNT_THRESHOLD && rejectedRate >= SUSPECT_REJECTED_RATE_THRESHOLD) {
            signals.add(rejected + "/" + reports7d + " báo cáo trong 7 ngày bị từ chối (" + rejectedRate + "%)");
        }
        if (maliciousRejects > 0) {
            signals.add(maliciousRejects + " báo cáo có dấu hiệu cố ý sai sự thật/nhắm đối tượng xác minh");
        } else if (accidentalRejects >= SUSPECT_REJECTED_COUNT_THRESHOLD && rejected > 0) {
            signals.add("Chủ yếu bị từ chối do thiếu/mờ bằng chứng (cần đối chiếu xem có vô ý)");
        }
        if (verifiedTargetsCount > 0) {
            signals.add("Báo cáo nhắm vào " + verifiedTargetsCount + " đối tượng thuộc danh sách xác minh");
        }
        return signals.isEmpty() ? "Tài khoản đang có hồ sơ theo dõi lạm dụng" : String.join(" · ", signals);
    }
}
