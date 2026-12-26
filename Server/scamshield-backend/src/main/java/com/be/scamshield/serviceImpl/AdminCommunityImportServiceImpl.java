package com.be.scamshield.serviceImpl;

import com.be.scamshield.constant.ConfirmedIndicatorStatus;
import com.be.scamshield.constant.IndicatorType;
import com.be.scamshield.constant.ModerationReasonCode;
import com.be.scamshield.constant.ReportStatus;
import com.be.scamshield.constant.WhitelistVerificationStatus;
import com.be.scamshield.dto.admin.AdminCommunityImportResponse;
import com.be.scamshield.dto.admin.AdminCommunityImportResponse.ImportItemResult;
import com.be.scamshield.dto.admin.AdminCommunityImportResponse.ItemOutcome;
import com.be.scamshield.dto.request.AdminCommunityImportRequest;
import com.be.scamshield.dto.request.AdminCommunityImportRequest.CommunityImportRecord;
import com.be.scamshield.dto.request.AdminCommunityImportRequest.ImportMode;
import com.be.scamshield.entity.AuditLog;
import com.be.scamshield.entity.ConfirmedIndicator;
import com.be.scamshield.entity.Indicator;
import com.be.scamshield.entity.Report;
import com.be.scamshield.entity.ScamCategory;
import com.be.scamshield.entity.User;
import com.be.scamshield.exception.BadRequestException;
import com.be.scamshield.exception.ResourceNotFoundException;
import com.be.scamshield.repository.AuditLogRepository;
import com.be.scamshield.repository.ConfirmedIndicatorRepository;
import com.be.scamshield.repository.IndicatorRepository;
import com.be.scamshield.repository.ReportRepository;
import com.be.scamshield.repository.ScamCategorieRepository;
import com.be.scamshield.repository.UserRepository;
import com.be.scamshield.repository.WhitelistEntryRepository;
import com.be.scamshield.service.IAdminCommunityImportService;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.regex.Pattern;

@Service
@RequiredArgsConstructor
@Transactional
public class AdminCommunityImportServiceImpl implements IAdminCommunityImportService {

    private static final Pattern VN_HOTLINE_PATTERN = Pattern.compile("^1[89]00\\d{4,6}$");
    private static final Pattern VN_PHONE_PATTERN = Pattern.compile("^(?:0[35789]\\d{8}|02\\d{8,9}|1[89]00\\d{4,6})$");
    private static final Set<String> REJECTED_ROLES = Set.of("OFFICIAL_HOTLINE", "VICTIM");
    private static final List<ReportStatus> OPEN_REPORT_STATUSES = List.of(ReportStatus.PENDING, ReportStatus.IN_REVIEW);

    private final IndicatorRepository indicatorRepository;
    private final ConfirmedIndicatorRepository confirmedIndicatorRepository;
    private final WhitelistEntryRepository whitelistEntryRepository;
    private final ReportRepository reportRepository;
    private final ScamCategorieRepository scamCategoryRepository;
    private final UserRepository userRepository;
    private final AuditLogRepository auditLogRepository;
    private final BlacklistLookupCacheService blacklistLookupCacheService;
    private final Clock clock;

    @Override
    public AdminCommunityImportResponse importBatch(Long adminUserId, AdminCommunityImportRequest request) {
        if (adminUserId == null) {
            throw new BadRequestException("Thiếu thông tin quản trị viên thực hiện nhập dữ liệu");
        }
        User admin = userRepository.findById(adminUserId)
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy tài khoản quản trị viên"));

        ImportMode mode = request.getMode() != null ? request.getMode() : ImportMode.STAGING_QUEUE;
        String batchReason = normalizeBatchReason(mode, request.getImportReason());

        LocalDateTime now = LocalDateTime.now(clock);
        Map<String, Optional<ScamCategory>> categoryCache = new HashMap<>();
        Set<String> seenInBatch = new HashSet<>();
        List<ImportItemResult> results = new ArrayList<>();

        int queued = 0;
        int confirmed = 0;
        int skippedWhitelisted = 0;
        int skippedAlreadyConfirmed = 0;
        int skippedDuplicatePending = 0;
        int skippedInvalidOrRejectedRole = 0;

        for (CommunityImportRecord record : request.getRecords()) {
            IndicatorType type = resolveIndicatorType(record.getIndicatorType());
            String normalizedValue = normalizeValue(type, record.getNormalizedPhone());

            if (normalizedValue == null || isRejectedRole(record.getPhoneRole())) {
                skippedInvalidOrRejectedRole++;
                results.add(ImportItemResult.builder()
                        .indicatorType(type.name())
                        .normalizedValue(record.getNormalizedPhone())
                        .outcome(ItemOutcome.SKIPPED_INVALID_OR_REJECTED_ROLE)
                        .message(normalizedValue == null
                                ? "Giá trị chỉ số không hợp lệ"
                                : "Từ chối nhập vai trò an toàn (" + record.getPhoneRole() + ")")
                        .build());
                continue;
            }

            String batchKey = type.name() + ":" + normalizedValue;
            if (!seenInBatch.add(batchKey)) {
                skippedDuplicatePending++;
                results.add(ImportItemResult.builder()
                        .indicatorType(type.name())
                        .normalizedValue(normalizedValue)
                        .outcome(ItemOutcome.SKIPPED_DUPLICATE_PENDING)
                        .message("Trùng lặp trong cùng đợt nhập")
                        .build());
                continue;
            }

            Indicator indicator = findOrCreateIndicator(type, normalizedValue, record.getDisplayPhone(), now);

            // Always block indicators that belong to a VERIFIED partner whitelist entry
            if (whitelistEntryRepository.existsByIndicatorIdAndVerificationStatus(
                    indicator.getId(), WhitelistVerificationStatus.VERIFIED)) {
                skippedWhitelisted++;
                results.add(ImportItemResult.builder()
                        .indicatorType(type.name())
                        .normalizedValue(normalizedValue)
                        .outcome(ItemOutcome.SKIPPED_WHITELISTED)
                        .indicatorId(indicator.getId())
                        .message("Bỏ qua vì chỉ số nằm trong danh sách trắng (Whitelist) đã xác minh")
                        .build());
                continue;
            }

            Optional<ConfirmedIndicator> existingConfirmed = confirmedIndicatorRepository.findByIndicatorId(indicator.getId());
            if (existingConfirmed.isPresent() && existingConfirmed.get().getStatus() == ConfirmedIndicatorStatus.ACTIVE) {
                skippedAlreadyConfirmed++;
                results.add(ImportItemResult.builder()
                        .indicatorType(type.name())
                        .normalizedValue(normalizedValue)
                        .outcome(ItemOutcome.SKIPPED_ALREADY_CONFIRMED)
                        .indicatorId(indicator.getId())
                        .confirmedIndicatorId(existingConfirmed.get().getId())
                        .message("Chỉ số đã có trong danh sách đen đang hiệu lực")
                        .build());
                continue;
            }

            ScamCategory category = resolveCategory(record.getPrimaryCategory(), categoryCache);
            boolean hotline = Boolean.TRUE.equals(record.getIsHotline())
                    || (type == IndicatorType.PHONE && VN_HOTLINE_PATTERN.matcher(normalizedValue).matches());

            boolean eligibleForDirectConfirm = mode == ImportMode.DIRECT_CONFIRM
                    && !hotline
                    && !Boolean.TRUE.equals(record.getRequiresManualReview())
                    && !"NEEDS_MANUAL_VERIFY".equalsIgnoreCase(record.getVerdict())
                    && !"UNCLEAR".equalsIgnoreCase(record.getPhoneRole())
                    && (record.getRiskScore() != null && record.getRiskScore() >= 70)
                    && existingConfirmed.isEmpty(); // Never silently re-activate a previously RETRACTED indicator

            if (eligibleForDirectConfirm) {
                ConfirmedIndicator savedConfirmed = confirmedIndicatorRepository.save(ConfirmedIndicator.builder()
                        .indicator(indicator)
                        .category(category)
                        .status(ConfirmedIndicatorStatus.ACTIVE)
                        .confirmedByUser(admin)
                        .confirmedAt(now)
                        .publicReason(buildPublicReason(record))
                        .publicEvidenceSummary(buildEvidenceSummary(record))
                        .build());

                if (blacklistLookupCacheService != null) {
                    blacklistLookupCacheService.evict(indicator.getId());
                }

                auditLogRepository.append(AuditLog.builder()
                        .actorUser(admin)
                        .action("COMMUNITY_IMPORT_CONFIRMED")
                        .entityType("CONFIRMED_INDICATOR")
                        .entityId(savedConfirmed.getId())
                        .previousValue(null)
                        .newValue(ConfirmedIndicatorStatus.ACTIVE.name())
                        .reasonCode(ModerationReasonCode.MULTIPLE_CORROBORATED_REPORTS.name())
                        .reason(batchReason)
                        .createdAt(now)
                        .build());

                confirmed++;
                results.add(ImportItemResult.builder()
                        .indicatorType(type.name())
                        .normalizedValue(normalizedValue)
                        .outcome(ItemOutcome.CONFIRMED_ACTIVE)
                        .indicatorId(indicator.getId())
                        .confirmedIndicatorId(savedConfirmed.getId())
                        .message("Đã xác nhận trực tiếp vào danh sách đen và làm mới cache")
                        .build());
                continue;
            }

            if (reportRepository.existsByIndicator_IdAndStatusIn(indicator.getId(), OPEN_REPORT_STATUSES)) {
                skippedDuplicatePending++;
                results.add(ImportItemResult.builder()
                        .indicatorType(type.name())
                        .normalizedValue(normalizedValue)
                        .outcome(ItemOutcome.SKIPPED_DUPLICATE_PENDING)
                        .indicatorId(indicator.getId())
                        .message("Đã tồn tại báo cáo chờ kiểm duyệt cho chỉ số này")
                        .build());
                continue;
            }

            Report report = reportRepository.save(Report.builder()
                    .reporterUser(admin)
                    .indicator(indicator)
                    .category(category)
                    .status(ReportStatus.PENDING)
                    .description(buildStagingDescription(record))
                    .createdAt(now)
                    .updatedAt(now)
                    .build());

            auditLogRepository.append(AuditLog.builder()
                    .actorUser(admin)
                    .action("COMMUNITY_IMPORT_QUEUED")
                    .entityType("REPORT")
                    .entityId(report.getId())
                    .previousValue(null)
                    .newValue(ReportStatus.PENDING.name())
                    .reasonCode("COMMUNITY_IMPORT")
                    .reason(batchReason)
                    .createdAt(now)
                    .build());

            queued++;
            String queueMsg = mode == ImportMode.DIRECT_CONFIRM
                    ? "Hạ xuống hàng chờ kiểm duyệt (hotline, cần duyệt tay, rủi ro < 70 hoặc từng bị thu hồi)"
                    : "Đã đưa vào hàng chờ kiểm duyệt (PENDING)";
            results.add(ImportItemResult.builder()
                    .indicatorType(type.name())
                    .normalizedValue(normalizedValue)
                    .outcome(ItemOutcome.QUEUED_PENDING)
                    .indicatorId(indicator.getId())
                    .reportId(report.getId())
                    .message(queueMsg)
                    .build());
        }

        auditLogRepository.append(AuditLog.builder()
                .actorUser(admin)
                .action("COMMUNITY_IMPORT_BATCH")
                .entityType("COMMUNITY_IMPORT")
                .entityId(null)
                .previousValue(mode.name())
                .newValue(String.format("total=%d,queued=%d,confirmed=%d,whitelistSkipped=%d,alreadyConfirmed=%d,duplicate=%d,rejected=%d",
                        request.getRecords().size(), queued, confirmed, skippedWhitelisted,
                        skippedAlreadyConfirmed, skippedDuplicatePending, skippedInvalidOrRejectedRole))
                .reasonCode("COMMUNITY_IMPORT")
                .reason(batchReason)
                .createdAt(now)
                .build());

        return AdminCommunityImportResponse.builder()
                .mode(mode)
                .totalReceived(request.getRecords().size())
                .queuedForReview(queued)
                .confirmedDirectly(confirmed)
                .skippedWhitelisted(skippedWhitelisted)
                .skippedAlreadyConfirmed(skippedAlreadyConfirmed)
                .skippedDuplicatePending(skippedDuplicatePending)
                .skippedInvalidOrRejectedRole(skippedInvalidOrRejectedRole)
                .items(results)
                .build();
    }

    private String normalizeBatchReason(ImportMode mode, String rawReason) {
        String trimmed = rawReason == null ? "" : rawReason.trim();
        if (mode == ImportMode.DIRECT_CONFIRM && trimmed.length() < 10) {
            throw new BadRequestException("Chế độ DIRECT_CONFIRM yêu cầu nhập lý do tối thiểu 10 ký tự");
        }
        return trimmed.isEmpty() ? "Nhập batch tín hiệu cộng đồng từ DataCollector vào hàng chờ kiểm duyệt" : trimmed;
    }

    private IndicatorType resolveIndicatorType(String rawType) {
        if (rawType != null && "URL".equalsIgnoreCase(rawType.trim())) {
            return IndicatorType.URL;
        }
        return IndicatorType.PHONE;
    }

    private String normalizeValue(IndicatorType type, String raw) {
        if (raw == null || raw.isBlank()) {
            return null;
        }
        if (type == IndicatorType.URL) {
            String normalized = raw.trim().toLowerCase(Locale.ROOT);
            return normalized.length() >= 4 ? normalized : null;
        }
        String digits = raw.replaceAll("[^\\d+]", "");
        if (digits.startsWith("+84")) {
            digits = "0" + digits.substring(3);
        } else if (digits.startsWith("84") && digits.length() >= 10 && digits.length() <= 12) {
            digits = "0" + digits.substring(2);
        } else {
            digits = digits.replace("+", "");
        }
        if (!VN_PHONE_PATTERN.matcher(digits).matches()) {
            return null;
        }
        return digits;
    }

    private boolean isRejectedRole(String phoneRole) {
        return phoneRole != null && REJECTED_ROLES.contains(phoneRole.trim().toUpperCase(Locale.ROOT));
    }

    private Indicator findOrCreateIndicator(IndicatorType type, String normalizedValue, String displayPhone, LocalDateTime now) {
        Optional<Indicator> existing = indicatorRepository.findFirstByTypeAndNormalizedValueOrderByIdAsc(type, normalizedValue);
        if (existing.isPresent()) {
            Indicator found = existing.get();
            found.setLastSeenAt(now);
            found.setUpdatedAt(now);
            return indicatorRepository.save(found);
        }
        String display = (displayPhone != null && !displayPhone.isBlank()) ? displayPhone.trim() : normalizedValue;
        return indicatorRepository.save(Indicator.builder()
                .type(type)
                .normalizedValue(normalizedValue)
                .displayValue(display)
                .firstSeenAt(now)
                .lastSeenAt(now)
                .createdAt(now)
                .updatedAt(now)
                .build());
    }

    private ScamCategory resolveCategory(String rawCategory, Map<String, Optional<ScamCategory>> cache) {
        String code = (rawCategory == null || rawCategory.isBlank() || "OTHER_SPAM".equalsIgnoreCase(rawCategory.trim()))
                ? "VIEN_THONG"
                : rawCategory.trim().toUpperCase(Locale.ROOT);
        return cache.computeIfAbsent(code, scamCategoryRepository::findByCode).orElse(null);
    }

    private String buildPublicReason(CommunityImportRecord record) {
        String sources = joinOrDefault(record.getSources(), "community");
        String label = (record.getLabels() != null && !record.getLabels().isEmpty())
                ? record.getLabels().getFirst()
                : (record.getVerdict() != null ? record.getVerdict() : "SCAM");
        int risk = record.getRiskScore() != null ? record.getRiskScore() : 0;
        int reports = record.getTotalReports() != null ? record.getTotalReports() : 1;
        String text = String.format("[Community %s] %s (Risk %d/100, %d reports)", sources, label, risk, reports);
        return text.length() > 255 ? text.substring(0, 252) + "..." : text;
    }

    private String buildEvidenceSummary(CommunityImportRecord record) {
        if (record.getEvidenceSummary() != null && !record.getEvidenceSummary().isBlank()) {
            return record.getEvidenceSummary().trim();
        }
        return "Thu thập từ cộng đồng: " + joinOrDefault(record.getSources(), "DataCollector");
    }

    private String buildStagingDescription(CommunityImportRecord record) {
        StringBuilder sb = new StringBuilder();
        sb.append("[DataCollector Staging]");
        if (record.getSources() != null && !record.getSources().isEmpty()) {
            sb.append(" Nguồn: ").append(String.join(", ", record.getSources())).append(".");
        }
        if (record.getExtractedFrom() != null && !record.getExtractedFrom().isEmpty()) {
            sb.append(" Trích xuất: ").append(String.join(", ", record.getExtractedFrom())).append(".");
        }
        if (record.getRiskScore() != null) {
            sb.append(" Risk: ").append(record.getRiskScore()).append("/100.");
        }
        if (record.getTotalReports() != null) {
            sb.append(" Số phản ánh: ").append(record.getTotalReports()).append(".");
        }
        if (record.getEvidenceSummary() != null && !record.getEvidenceSummary().isBlank()) {
            sb.append("\nNội dung: ").append(record.getEvidenceSummary().trim());
        }
        if (record.getSourceUrls() != null && !record.getSourceUrls().isEmpty()) {
            sb.append("\nLiên kết: ").append(String.join(" | ", record.getSourceUrls().stream().limit(3).toList()));
        }
        String text = sb.toString();
        return text.length() > 4000 ? text.substring(0, 3997) + "..." : text;
    }

    private String joinOrDefault(List<String> values, String fallback) {
        if (values == null || values.isEmpty()) {
            return fallback;
        }
        return String.join(", ", values);
    }
}
