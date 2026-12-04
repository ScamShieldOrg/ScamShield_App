package com.be.scamshield.serviceImpl;

import com.be.scamshield.constant.AbuseFlagStatus;
import com.be.scamshield.constant.AbuseFlagType;
import com.be.scamshield.constant.PartnerVerificationStatus;
import com.be.scamshield.constant.ReportStatus;
import com.be.scamshield.dto.response.ModeratorAbuseSuspectResponse;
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
import java.util.Set;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
public class ModeratorAbuseSuspectServiceImpl implements IModeratorAbuseSuspectService {

    public static final long SUSPECT_24H_REPORT_THRESHOLD = 3L;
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

        List<AbuseSuspectAggregate> aggregates = reportRepository.findAbuseSuspectAggregates(
                since24h,
                SUSPECT_24H_REPORT_THRESHOLD,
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
            AbuseFlag activeFlag = userFlags.stream()
                    .filter(f -> AbuseFlagStatus.PENDING.name().equals(f.getStatus())
                            || AbuseFlagStatus.OPEN.name().equals(f.getStatus()))
                    .findFirst()
                    .orElse(null);

            boolean escalated = activeFlag != null;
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

            long reviewed = agg.getReviewedReports();
            long rejected = agg.getRejectedReports();
            int rejectedRate = reviewed > 0 ? (int) Math.round((rejected * 100.0d) / reviewed) : 0;

            List<Report> userReports = reportsByUser.getOrDefault(userId, List.of());
            long verifiedTargetsCount = userReports.stream()
                    .map(Report::getIndicator)
                    .filter(ind -> ind != null && whitelistedIndicatorIds.contains(ind.getId()))
                    .map(ind -> ind.getId())
                    .distinct()
                    .count();

            List<SuspectReportItem> reportItems = userReports.stream()
                    .limit(20)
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
            boolean isBulk24h = agg.getReports24h() >= SUSPECT_24H_REPORT_THRESHOLD;
            String suggestedFlagType = isHighReject && !isBulk24h
                    ? AbuseFlagType.REPEATED_UNFOUNDED_REPORTING.name()
                    : AbuseFlagType.BULK_REPORTING.name();
            String detectionReason = buildDetectionReason(agg.getReports24h(), rejected, reviewed, rejectedRate, verifiedTargetsCount);

            results.add(ModeratorAbuseSuspectResponse.builder()
                    .userId(userId)
                    .userCode(userCode)
                    .fullName(agg.getFullName())
                    .email(agg.getEmail())
                    .userStatus(agg.getUserStatus())
                    .reputationPoints(agg.getReputationPoints())
                    .joinedAt(agg.getJoinedAt())
                    .reports24h(agg.getReports24h())
                    .totalReports(agg.getTotalReports())
                    .reviewedReports(reviewed)
                    .rejectedReports(rejected)
                    .rejectedRate(rejectedRate)
                    .distinctTargetsCount(agg.getDistinctTargets())
                    .verifiedTargetsCount(verifiedTargetsCount)
                    .suggestedFlagType(suggestedFlagType)
                    .detectionReason(detectionReason)
                    .escalated(escalated)
                    .latestEscalationCode(activeFlag == null ? null : String.format(Locale.ROOT, "ESC-%04d", activeFlag.getId()))
                    .latestEscalationStatus(activeFlag == null ? null : activeFlag.getStatus())
                    .latestReportAt(agg.getLatestReportAt())
                    .relatedReports(reportItems)
                    .build());
        }
        return results;
    }

    private String buildDetectionReason(long reports24h, long rejected, long reviewed, int rejectedRate, long verifiedTargetsCount) {
        List<String> signals = new ArrayList<>();
        if (reports24h >= SUSPECT_24H_REPORT_THRESHOLD) {
            signals.add("Gửi " + reports24h + " báo cáo trong 24h qua (ngưỡng >= " + SUSPECT_24H_REPORT_THRESHOLD + ")");
        }
        if (rejected >= SUSPECT_REJECTED_COUNT_THRESHOLD && rejectedRate >= SUSPECT_REJECTED_RATE_THRESHOLD) {
            signals.add(rejected + "/" + reviewed + " báo cáo đã duyệt bị từ chối (" + rejectedRate + "%)");
        }
        if (verifiedTargetsCount > 0) {
            signals.add("Báo cáo nhắm vào " + verifiedTargetsCount + " đối tượng thuộc danh sách xác minh");
        }
        return signals.isEmpty() ? "Tài khoản đang có hồ sơ theo dõi lạm dụng" : String.join(" · ", signals);
    }
}
