package com.be.scamshield.serviceImpl;

import com.be.scamshield.constant.CommunitySignalBlacklistStatus;
import com.be.scamshield.constant.ConfirmedIndicatorStatus;
import com.be.scamshield.constant.IndicatorType;
import com.be.scamshield.constant.RagSyncStatus;
import com.be.scamshield.constant.ReportStatus;
import com.be.scamshield.constant.WhitelistVerificationStatus;
import com.be.scamshield.dto.PaginatedResponse;
import com.be.scamshield.dto.admin.AdminCommunitySignalActionResponse;
import com.be.scamshield.dto.admin.AdminCommunitySignalActionResponse.SignalActionItemResult;
import com.be.scamshield.dto.admin.DataCollectorStatusResponse.CollectedIndicatorPreview;
import com.be.scamshield.dto.request.AdminCommunitySignalActionRequest;
import com.be.scamshield.dto.request.CommunityFeedFilterRequest;
import com.be.scamshield.dto.response.CommunityFeedItemResponse;
import com.be.scamshield.entity.AuditLog;
import com.be.scamshield.entity.CommunitySignal;
import com.be.scamshield.entity.ConfirmedIndicator;
import com.be.scamshield.entity.Indicator;
import com.be.scamshield.entity.Report;
import com.be.scamshield.entity.ScamCategory;
import com.be.scamshield.entity.User;
import com.be.scamshield.entity.WhitelistEntry;
import com.be.scamshield.exception.BadRequestException;
import com.be.scamshield.exception.ResourceNotFoundException;
import com.be.scamshield.external.CommunityRagIngestClient;
import com.be.scamshield.external.CommunityRagIngestClient.IngestPayload;
import com.be.scamshield.external.CommunityRagIngestClient.IngestResult;
import com.be.scamshield.repository.AuditLogRepository;
import com.be.scamshield.repository.CommunitySignalRepository;
import com.be.scamshield.repository.ConfirmedIndicatorRepository;
import com.be.scamshield.repository.IndicatorRepository;
import com.be.scamshield.repository.ReportRepository;
import com.be.scamshield.repository.ScamCategorieRepository;
import com.be.scamshield.repository.UserRepository;
import com.be.scamshield.repository.WhitelistEntryRepository;
import com.be.scamshield.service.ICommunitySignalService;
import jakarta.persistence.criteria.Join;
import jakarta.persistence.criteria.Predicate;
import jakarta.persistence.criteria.Root;
import jakarta.persistence.criteria.Subquery;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collections;
import java.util.EnumMap;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.Set;
import java.util.regex.Pattern;

@Service
@RequiredArgsConstructor
@Slf4j
@Transactional
public class CommunitySignalServiceImpl implements ICommunitySignalService {

    private static final Set<String> REJECTED_ROLES = Set.of("OFFICIAL_HOTLINE", "VICTIM");
    private static final Pattern VN_PHONE_PATTERN = Pattern.compile("^(?:0[35789]\\d{8}|02\\d{8,9}|1[89]00\\d{4,6})$");
    private static final List<ReportStatus> OPEN_REPORT_STATUSES = List.of(ReportStatus.PENDING, ReportStatus.IN_REVIEW);

    private final CommunitySignalRepository communitySignalRepository;
    private final IndicatorRepository indicatorRepository;
    private final ConfirmedIndicatorRepository confirmedIndicatorRepository;
    private final WhitelistEntryRepository whitelistEntryRepository;
    private final ReportRepository reportRepository;
    private final ScamCategorieRepository scamCategoryRepository;
    private final UserRepository userRepository;
    private final AuditLogRepository auditLogRepository;
    private final CommunityRagIngestClient communityRagIngestClient;
    private final Clock clock;

    @Override
    public UpsertSummary upsertFromCleanedRecords(List<CleanedSignalInput> records, boolean onlyNew) {
        if (records == null || records.isEmpty()) {
            return new UpsertSummary(0, 0, 0);
        }

        LocalDateTime now = LocalDateTime.now(clock);
        Map<String, Optional<ScamCategory>> categoryCache = new HashMap<>();
        int inserted = 0;
        int updated = 0;
        int skipped = 0;

        for (CleanedSignalInput rec : records) {
            if (rec == null) {
                skipped++;
                continue;
            }
            if (isRejectedRole(rec.phoneRole())) {
                skipped++;
                continue;
            }

            IndicatorType type = resolveIndicatorType(rec.indicatorType());
            String normalized = normalizeValue(type, rec.normalizedValue());
            if (normalized == null) {
                skipped++;
                continue;
            }

            Optional<Indicator> existingIndicator =
                    indicatorRepository.findFirstByTypeAndNormalizedValueOrderByIdAsc(type, normalized);

            // Never ingest or surface VERIFIED whitelisted official numbers/domains in community signals.
            if (existingIndicator.isPresent()
                    && whitelistEntryRepository.existsByIndicatorIdAndVerificationStatus(
                            existingIndicator.get().getId(), WhitelistVerificationStatus.VERIFIED)) {
                skipped++;
                continue;
            }

            Optional<CommunitySignal> existingSignal =
                    communitySignalRepository.findByIndicatorTypeAndNormalizedValue(type, normalized);

            if (existingSignal.isPresent() && onlyNew && "SEEN_BEFORE".equalsIgnoreCase(rec.crawlStatus())) {
                skipped++;
                continue;
            }

            CommunitySignalBlacklistStatus blStatus = resolveBlacklistStatus(existingIndicator.orElse(null));
            String categoryCode = normalizeCategoryCode(rec.primaryCategory());
            ScamCategory category = resolveCategory(categoryCode, categoryCache);
            String sourceName = normalizeSourceName(rec.sources());
            String sourceUrl = firstNonBlank(rec.sourceUrls());
            String extractedFrom = joinList(rec.extractedFrom());
            String displayValue = (rec.displayValue() != null && !rec.displayValue().isBlank())
                    ? rec.displayValue().trim()
                    : normalized;

            if (existingSignal.isPresent()) {
                CommunitySignal signal = existingSignal.get();
                String nextSourceUrl = sourceUrl != null ? truncate(sourceUrl, 1000) : signal.getSourceUrl();
                String nextEvidenceSummary = (rec.evidenceSummary() != null && !rec.evidenceSummary().isBlank())
                        ? rec.evidenceSummary().trim()
                        : signal.getEvidenceSummary();
                boolean ragContentChanged = !Objects.equals(signal.getCategoryCode(), categoryCode)
                        || !Objects.equals(signal.getSourceName(), sourceName)
                        || !Objects.equals(signal.getSourceUrl(), nextSourceUrl)
                        || !Objects.equals(signal.getEvidenceSummary(), nextEvidenceSummary);

                signal.setDisplayValue(displayValue);
                signal.setCategory(category);
                signal.setCategoryCode(categoryCode);
                signal.setSourceName(sourceName);
                signal.setSourceUrl(nextSourceUrl);
                if (rec.reportedAt() != null && !rec.reportedAt().isBlank()) {
                    signal.setReportedAt(truncate(rec.reportedAt().trim(), 32));
                }
                signal.setEvidenceSummary(nextEvidenceSummary);
                if (!extractedFrom.isBlank()) {
                    signal.setExtractedFrom(truncate(extractedFrom, 120));
                }
                if (rec.phoneRole() != null && !rec.phoneRole().isBlank()) {
                    signal.setPhoneRole(truncate(rec.phoneRole().trim().toUpperCase(Locale.ROOT), 40));
                }
                signal.setVerdict(truncate(rec.verdict() != null ? rec.verdict().trim() : "SUSPICIOUS", 40));
                signal.setRiskScore(Math.max(signal.getRiskScore(), Math.max(0, Math.min(100, rec.riskScore()))));
                if (blStatus == CommunitySignalBlacklistStatus.CONFIRMED
                        || signal.getBlacklistStatus() == CommunitySignalBlacklistStatus.UNVERIFIED) {
                    signal.setBlacklistStatus(blStatus);
                }
                if (ragContentChanged && signal.getRagSyncStatus() == RagSyncStatus.SYNCED) {
                    signal.setRagSyncStatus(RagSyncStatus.NOT_SYNCED);
                    signal.setRagSyncedAt(null);
                    signal.setRagLastError(null);
                }
                signal.setUpdatedAt(now);
                communitySignalRepository.save(signal);
                updated++;
            } else {
                CommunitySignal created = CommunitySignal.builder()
                        .indicatorType(type)
                        .normalizedValue(normalized)
                        .displayValue(displayValue)
                        .category(category)
                        .categoryCode(categoryCode)
                        .sourceName(sourceName)
                        .sourceUrl(truncate(sourceUrl, 1000))
                        .reportedAt(truncate(rec.reportedAt(), 32))
                        .evidenceSummary(rec.evidenceSummary() != null ? rec.evidenceSummary().trim() : null)
                        .extractedFrom(truncate(extractedFrom, 120))
                        .phoneRole(rec.phoneRole() != null ? truncate(rec.phoneRole().trim().toUpperCase(Locale.ROOT), 40) : null)
                        .verdict(truncate(rec.verdict() != null ? rec.verdict().trim() : "SUSPICIOUS", 40))
                        .riskScore(Math.max(0, Math.min(100, rec.riskScore())))
                        .blacklistStatus(blStatus)
                        .ragSyncStatus(RagSyncStatus.NOT_SYNCED)
                        .createdAt(now)
                        .updatedAt(now)
                        .build();
                communitySignalRepository.save(created);
                inserted++;
            }
        }

        return new UpsertSummary(inserted, updated, skipped);
    }

    @Override
    @Transactional(readOnly = true)
    public PaginatedResponse<CommunityFeedItemResponse> getPublicCommunityFeed(CommunityFeedFilterRequest filter) {
        CommunityFeedFilterRequest safeFilter = filter != null ? filter : new CommunityFeedFilterRequest();
        int page = Math.max(0, safeFilter.getPage());
        int size = Math.max(1, Math.min(50, safeFilter.getSize()));

        Specification<CommunitySignal> spec = (root, query, cb) -> {
            List<Predicate> predicates = new ArrayList<>();

            // Exclude any indicator that has a VERIFIED whitelist entry.
            if (query != null) {
                Subquery<Long> whitelistSubquery = query.subquery(Long.class);
                Root<WhitelistEntry> wlRoot = whitelistSubquery.from(WhitelistEntry.class);
                Join<WhitelistEntry, Indicator> wlIndicator = wlRoot.join("indicator");
                whitelistSubquery.select(wlRoot.get("id")).where(
                        cb.equal(wlRoot.get("verificationStatus"), WhitelistVerificationStatus.VERIFIED),
                        cb.equal(wlIndicator.get("type"), root.get("indicatorType")),
                        cb.equal(wlIndicator.get("normalizedValue"), root.get("normalizedValue"))
                );
                predicates.add(cb.not(cb.exists(whitelistSubquery)));
            }

            if (safeFilter.getKeyword() != null && !safeFilter.getKeyword().isBlank()) {
                String pattern = "%" + safeFilter.getKeyword().trim().toLowerCase(Locale.ROOT) + "%";
                predicates.add(cb.or(
                        cb.like(cb.lower(root.get("normalizedValue")), pattern),
                        cb.like(cb.lower(root.get("displayValue")), pattern),
                        cb.like(cb.lower(root.get("evidenceSummary")), pattern),
                        cb.like(cb.lower(root.get("sourceName")), pattern)
                ));
            }

            if (safeFilter.getSource() != null && !safeFilter.getSource().isBlank()) {
                String sourcePattern = "%" + safeFilter.getSource().trim().toLowerCase(Locale.ROOT) + "%";
                predicates.add(cb.like(cb.lower(root.get("sourceName")), sourcePattern));
            }

            if (safeFilter.getIndicatorType() != null && !safeFilter.getIndicatorType().isBlank()) {
                try {
                    IndicatorType type = IndicatorType.valueOf(safeFilter.getIndicatorType().trim().toUpperCase(Locale.ROOT));
                    predicates.add(cb.equal(root.get("indicatorType"), type));
                } catch (IllegalArgumentException ignored) {
                    // Ignore unknown type filter value.
                }
            }

            if (safeFilter.getCategoryCode() != null && !safeFilter.getCategoryCode().isBlank()) {
                predicates.add(cb.equal(
                        cb.upper(root.get("categoryCode")),
                        safeFilter.getCategoryCode().trim().toUpperCase(Locale.ROOT)
                ));
            }

            return cb.and(predicates.toArray(new Predicate[0]));
        };

        Pageable pageable = PageRequest.of(page, size, Sort.by(Sort.Direction.DESC, "updatedAt", "id"));
        Page<CommunitySignal> resultPage = communitySignalRepository.findAll(spec, pageable);
        Map<String, String> taxonomyNames = loadTaxonomyCategoryNames();
        Map<Long, CommunitySignalBlacklistStatus> liveStatuses =
                resolveLiveBlacklistStatuses(resultPage.getContent());

        Page<CommunityFeedItemResponse> mapped = resultPage.map(s -> toPublicResponse(
                s,
                taxonomyNames,
                liveStatuses.getOrDefault(s.getId(), s.getBlacklistStatus())
        ));
        return PaginatedResponse.buildPaginatedResponse(mapped);
    }

    @Override
    public AdminCommunitySignalActionResponse promoteToModerationQueue(
            Long adminUserId,
            AdminCommunitySignalActionRequest request
    ) {
        User admin = resolveAdmin(adminUserId);
        LocalDateTime now = LocalDateTime.now(clock);
        String reason = (request.getReason() != null && !request.getReason().isBlank())
                ? request.getReason().trim()
                : "Admin đẩy tín hiệu cộng đồng vào hàng chờ kiểm duyệt Blacklist (WF-02)";

        int succeeded = 0;
        int skipped = 0;
        int failed = 0;
        List<SignalActionItemResult> items = new ArrayList<>();

        for (Long signalId : request.getSignalIds()) {
            Optional<CommunitySignal> optSignal = communitySignalRepository.findById(signalId);
            if (optSignal.isEmpty()) {
                failed++;
                items.add(SignalActionItemResult.builder()
                        .signalId(signalId)
                        .status("FAILED")
                        .message("Không tìm thấy tín hiệu cộng đồng #" + signalId)
                        .build());
                continue;
            }

            CommunitySignal signal = optSignal.get();
            Indicator indicator = findOrCreateIndicator(signal, now);

            if (whitelistEntryRepository.existsByIndicatorIdAndVerificationStatus(
                    indicator.getId(), WhitelistVerificationStatus.VERIFIED)) {
                skipped++;
                items.add(SignalActionItemResult.builder()
                        .signalId(signal.getId())
                        .normalizedValue(signal.getNormalizedValue())
                        .status("SKIPPED")
                        .message("Bỏ qua vì chỉ số nằm trong Whitelist đã xác minh")
                        .build());
                continue;
            }

            Optional<ConfirmedIndicator> confirmed = confirmedIndicatorRepository.findByIndicatorId(indicator.getId());
            if (confirmed.isPresent() && confirmed.get().getStatus() == ConfirmedIndicatorStatus.ACTIVE) {
                signal.setBlacklistStatus(CommunitySignalBlacklistStatus.CONFIRMED);
                signal.setUpdatedAt(now);
                communitySignalRepository.save(signal);
                skipped++;
                items.add(SignalActionItemResult.builder()
                        .signalId(signal.getId())
                        .normalizedValue(signal.getNormalizedValue())
                        .status("SKIPPED")
                        .message("Chỉ số đã tồn tại trong Blacklist đang hiệu lực")
                        .build());
                continue;
            }

            if (reportRepository.existsByIndicator_IdAndStatusIn(indicator.getId(), OPEN_REPORT_STATUSES)) {
                signal.setBlacklistStatus(CommunitySignalBlacklistStatus.QUEUED_REPORT);
                signal.setUpdatedAt(now);
                communitySignalRepository.save(signal);
                skipped++;
                items.add(SignalActionItemResult.builder()
                        .signalId(signal.getId())
                        .normalizedValue(signal.getNormalizedValue())
                        .status("SKIPPED")
                        .reportId(signal.getLinkedReportId())
                        .message("Đã tồn tại báo cáo đang chờ kiểm duyệt (PENDING/IN_REVIEW)")
                        .build());
                continue;
            }

            ScamCategory category = signal.getCategory() != null
                    ? signal.getCategory()
                    : resolveCategory(signal.getCategoryCode(), new HashMap<>());

            Report report = reportRepository.save(Report.builder()
                    .reporterUser(admin)
                    .indicator(indicator)
                    .category(category)
                    .status(ReportStatus.PENDING)
                    .description(buildReportDescription(signal))
                    .createdAt(now)
                    .updatedAt(now)
                    .build());

            signal.setBlacklistStatus(CommunitySignalBlacklistStatus.QUEUED_REPORT);
            signal.setLinkedReportId(report.getId());
            signal.setUpdatedAt(now);
            communitySignalRepository.save(signal);

            auditLogRepository.append(AuditLog.builder()
                    .actorUser(admin)
                    .action("COMMUNITY_SIGNAL_PROMOTED")
                    .entityType("REPORT")
                    .entityId(report.getId())
                    .previousValue(CommunitySignalBlacklistStatus.UNVERIFIED.name())
                    .newValue(ReportStatus.PENDING.name())
                    .reasonCode("COMMUNITY_SIGNAL_PROMOTE")
                    .reason(reason)
                    .createdAt(now)
                    .build());

            succeeded++;
            items.add(SignalActionItemResult.builder()
                    .signalId(signal.getId())
                    .normalizedValue(signal.getNormalizedValue())
                    .status("SUCCEEDED")
                    .reportId(report.getId())
                    .message("Đã tạo báo cáo chờ kiểm duyệt #" + report.getId())
                    .build());
        }

        return AdminCommunitySignalActionResponse.builder()
                .totalRequested(request.getSignalIds().size())
                .succeeded(succeeded)
                .skipped(skipped)
                .failed(failed)
                .items(items)
                .build();
    }

    @Override
    public AdminCommunitySignalActionResponse syncToRag(
            Long adminUserId,
            AdminCommunitySignalActionRequest request
    ) {
        User admin = resolveAdmin(adminUserId);
        LocalDateTime now = LocalDateTime.now(clock);
        String reason = (request.getReason() != null && !request.getReason().isBlank())
                ? request.getReason().trim()
                : "Admin đồng bộ kịch bản tín hiệu cộng đồng (đã ẩn PII) sang AI RAG (pgvector)";
        Map<String, String> taxonomyNames = loadTaxonomyCategoryNames();

        int succeeded = 0;
        int skipped = 0;
        int failed = 0;
        List<SignalActionItemResult> items = new ArrayList<>();

        for (Long signalId : request.getSignalIds()) {
            Optional<CommunitySignal> optSignal = communitySignalRepository.findById(signalId);
            if (optSignal.isEmpty()) {
                failed++;
                items.add(SignalActionItemResult.builder()
                        .signalId(signalId)
                        .status("FAILED")
                        .ragSyncStatus(RagSyncStatus.FAILED.name())
                        .message("Không tìm thấy tín hiệu cộng đồng #" + signalId)
                        .build());
                continue;
            }

            CommunitySignal signal = optSignal.get();
            RagSyncStatus previousRagStatus = signal.getRagSyncStatus() != null
                    ? signal.getRagSyncStatus()
                    : RagSyncStatus.NOT_SYNCED;
            String maskedText = truncate(buildMaskedRagDocument(signal, taxonomyNames), 50000);
            String sanitizedSourceUrl = truncate(sanitizeOutboundRagUrl(signal.getSourceName(), signal.getSourceUrl()), 1000);
            String safeSource = (signal.getSourceName() != null && !signal.getSourceName().isBlank())
                    ? truncate(signal.getSourceName().trim(), 100)
                    : "community";
            IngestPayload payload = new IngestPayload(
                    "community-signal-" + signal.getId(),
                    safeSource,
                    sanitizedSourceUrl,
                    truncate(signal.getCategoryCode(), 64),
                    truncate(signal.getIndicatorType().name(), 32),
                    Math.max(0, Math.min(100, signal.getRiskScore())),
                    truncate(signal.getReportedAt(), 64),
                    maskedText
            );

            IngestResult result = communityRagIngestClient.ingest(payload);
            if (result.success()) {
                signal.setRagSyncStatus(RagSyncStatus.SYNCED);
                signal.setRagSyncedAt(now);
                signal.setRagLastError(null);
                signal.setUpdatedAt(now);
                communitySignalRepository.save(signal);

                auditLogRepository.append(AuditLog.builder()
                        .actorUser(admin)
                        .action("COMMUNITY_SIGNAL_RAG_SYNC")
                        .entityType("COMMUNITY_SIGNAL")
                        .entityId(signal.getId())
                        .previousValue(previousRagStatus.name())
                        .newValue(RagSyncStatus.SYNCED.name())
                        .reasonCode("RAG_INGEST")
                        .reason(reason)
                        .createdAt(now)
                        .build());

                succeeded++;
                items.add(SignalActionItemResult.builder()
                        .signalId(signal.getId())
                        .normalizedValue(signal.getNormalizedValue())
                        .status("SUCCEEDED")
                        .ragSyncStatus(RagSyncStatus.SYNCED.name())
                        .message(result.message())
                        .build());
            } else {
                signal.setRagSyncStatus(RagSyncStatus.FAILED);
                signal.setRagLastError(truncate(result.message(), 500));
                signal.setUpdatedAt(now);
                communitySignalRepository.save(signal);

                auditLogRepository.append(AuditLog.builder()
                        .actorUser(admin)
                        .action("COMMUNITY_SIGNAL_RAG_SYNC_FAILED")
                        .entityType("COMMUNITY_SIGNAL")
                        .entityId(signal.getId())
                        .previousValue(previousRagStatus.name())
                        .newValue(RagSyncStatus.FAILED.name())
                        .reasonCode(result.errorCode() != null ? result.errorCode() : "RAG_INGEST_FAILED")
                        .reason(truncate(result.message(), 500))
                        .createdAt(now)
                        .build());

                failed++;
                items.add(SignalActionItemResult.builder()
                        .signalId(signal.getId())
                        .normalizedValue(signal.getNormalizedValue())
                        .status("FAILED")
                        .ragSyncStatus(RagSyncStatus.FAILED.name())
                        .message(result.message())
                        .build());
            }
        }

        return AdminCommunitySignalActionResponse.builder()
                .totalRequested(request.getSignalIds().size())
                .succeeded(succeeded)
                .skipped(skipped)
                .failed(failed)
                .items(items)
                .build();
    }

    @Override
    @Transactional(readOnly = true)
    public List<CollectedIndicatorPreview> getRecentPreviews(int limit) {
        Map<String, String> taxonomyNames = loadTaxonomyCategoryNames();
        List<CommunitySignal> signals = communitySignalRepository.findTop200ByOrderByUpdatedAtDescIdDesc().stream()
                .limit(Math.max(1, limit))
                .toList();
        Map<Long, CommunitySignalBlacklistStatus> liveStatuses = resolveLiveBlacklistStatuses(signals);
        return signals.stream()
                .map(s -> CollectedIndicatorPreview.builder()
                        .signalId(s.getId())
                        .indicatorType(s.getIndicatorType().name())
                        .normalizedValue(s.getNormalizedValue())
                        .displayValue(s.getDisplayValue() != null ? s.getDisplayValue() : s.getNormalizedValue())
                        .primaryCategory(s.getCategoryCode())
                        .primaryCategoryName(resolveCategoryDisplayName(s.getCategoryCode(), taxonomyNames))
                        .verdict(s.getVerdict())
                        .reportedAt(s.getReportedAt())
                        .riskScore(s.getRiskScore())
                        .sources(splitCsv(s.getSourceName()))
                        .extractedFrom(splitCsv(s.getExtractedFrom()))
                        .sourceUrls(s.getSourceUrl() != null && !s.getSourceUrl().isBlank()
                                ? List.of(s.getSourceUrl())
                                : Collections.emptyList())
                        .evidenceSummary(s.getEvidenceSummary())
                        .blacklistStatus(liveStatuses.getOrDefault(s.getId(), s.getBlacklistStatus()).name())
                        .ragSyncStatus(s.getRagSyncStatus().name())
                        .ragSyncedAt(s.getRagSyncedAt())
                        .build())
                .toList();
    }

    @Override
    @Transactional(readOnly = true)
    public long countRagSynced() {
        return communitySignalRepository.countByRagSyncStatus(RagSyncStatus.SYNCED);
    }

    @Override
    @Transactional(readOnly = true)
    public long countTotalSignals() {
        return communitySignalRepository.count();
    }

    private User resolveAdmin(Long adminUserId) {
        if (adminUserId == null) {
            throw new BadRequestException("Thiếu thông tin quản trị viên thực hiện thao tác");
        }
        return userRepository.findById(adminUserId)
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy tài khoản quản trị viên"));
    }

    private Indicator findOrCreateIndicator(CommunitySignal signal, LocalDateTime now) {
        Optional<Indicator> existing = indicatorRepository.findFirstByTypeAndNormalizedValueOrderByIdAsc(
                signal.getIndicatorType(), signal.getNormalizedValue());
        if (existing.isPresent()) {
            Indicator ind = existing.get();
            ind.setLastSeenAt(now);
            ind.setUpdatedAt(now);
            return indicatorRepository.save(ind);
        }
        return indicatorRepository.save(Indicator.builder()
                .type(signal.getIndicatorType())
                .normalizedValue(signal.getNormalizedValue())
                .displayValue(signal.getDisplayValue() != null ? signal.getDisplayValue() : signal.getNormalizedValue())
                .firstSeenAt(now)
                .lastSeenAt(now)
                .createdAt(now)
                .updatedAt(now)
                .build());
    }

    private CommunitySignalBlacklistStatus resolveBlacklistStatus(Indicator existingIndicator) {
        if (existingIndicator == null) {
            return CommunitySignalBlacklistStatus.UNVERIFIED;
        }
        Optional<ConfirmedIndicator> confirmed = confirmedIndicatorRepository.findByIndicatorId(existingIndicator.getId());
        if (confirmed.isPresent() && confirmed.get().getStatus() == ConfirmedIndicatorStatus.ACTIVE) {
            return CommunitySignalBlacklistStatus.CONFIRMED;
        }
        if (reportRepository.existsByIndicator_IdAndStatusIn(existingIndicator.getId(), OPEN_REPORT_STATUSES)) {
            return CommunitySignalBlacklistStatus.QUEUED_REPORT;
        }
        return CommunitySignalBlacklistStatus.UNVERIFIED;
    }

    private String buildReportDescription(CommunitySignal signal) {
        StringBuilder sb = new StringBuilder("[Community Signal Staging]");
        sb.append(" Nguồn: ").append(signal.getSourceName()).append(".");
        if (signal.getExtractedFrom() != null && !signal.getExtractedFrom().isBlank()) {
            sb.append(" Trích xuất: ").append(signal.getExtractedFrom()).append(".");
        }
        sb.append(" Risk: ").append(signal.getRiskScore()).append("/100.");
        if (signal.getEvidenceSummary() != null && !signal.getEvidenceSummary().isBlank()) {
            sb.append("\nNội dung: ").append(signal.getEvidenceSummary().trim());
        }
        if (signal.getSourceUrl() != null && !signal.getSourceUrl().isBlank()) {
            sb.append("\nLiên kết gốc: ").append(signal.getSourceUrl().trim());
        }
        return truncate(sb.toString(), 4000);
    }

    private String buildMaskedRagDocument(CommunitySignal signal, Map<String, String> taxonomyNames) {
        String categoryName = resolveCategoryDisplayName(signal.getCategoryCode(), taxonomyNames);
        String rawSummary = (signal.getEvidenceSummary() != null && !signal.getEvidenceSummary().isBlank())
                ? signal.getEvidenceSummary()
                : "Cảnh báo cộng đồng về dấu hiệu lừa đảo thuộc nhóm " + categoryName;
        String maskedSummary = CommunityRagIngestClient.maskPii(rawSummary);
        return String.format(
                "[%s | Nguồn: %s | Loại: %s] %s",
                categoryName,
                signal.getSourceName(),
                signal.getIndicatorType().name(),
                maskedSummary
        );
    }

    private String sanitizeOutboundRagUrl(String sourceName, String sourceUrl) {
        if (sourceUrl == null || sourceUrl.isBlank()) {
            return null;
        }
        String lowerSource = sourceName == null ? "" : sourceName.toLowerCase(Locale.ROOT);
        String lowerUrl = sourceUrl.toLowerCase(Locale.ROOT);
        if (lowerSource.contains("facebook") || lowerUrl.contains("facebook.com")) {
            return null;
        }
        try {
            java.net.URI uri = java.net.URI.create(sourceUrl.trim());
            if (!"https".equalsIgnoreCase(uri.getScheme()) && !"http".equalsIgnoreCase(uri.getScheme())) {
                return null;
            }
            if (uri.getHost() == null || uri.getHost().isBlank()) {
                return null;
            }
            return new java.net.URI(uri.getScheme(), null, uri.getHost(), uri.getPort(), uri.getPath(), null, null).toString();
        } catch (Exception ignored) {
            return null;
        }
    }

    private Map<Long, CommunitySignalBlacklistStatus> resolveLiveBlacklistStatuses(List<CommunitySignal> signals) {
        Map<Long, CommunitySignalBlacklistStatus> result = new HashMap<>();
        if (signals == null || signals.isEmpty()) {
            return result;
        }

        Map<IndicatorType, Set<String>> valuesByType = new EnumMap<>(IndicatorType.class);
        for (CommunitySignal s : signals) {
            if (s.getIndicatorType() != null && s.getNormalizedValue() != null) {
                valuesByType.computeIfAbsent(s.getIndicatorType(), k -> new HashSet<>())
                        .add(s.getNormalizedValue());
            }
        }

        Map<String, Set<Long>> indicatorIdsByKey = new HashMap<>();
        Set<Long> allIndicatorIds = new HashSet<>();
        for (Map.Entry<IndicatorType, Set<String>> entry : valuesByType.entrySet()) {
            List<Indicator> found = indicatorRepository.findByTypeAndNormalizedValueInOrderByIdAsc(
                    entry.getKey(), entry.getValue());
            if (found != null) {
                for (Indicator ind : found) {
                    if (ind.getId() != null) {
                        indicatorIdsByKey
                                .computeIfAbsent(ind.getType().name() + ":" + ind.getNormalizedValue(), k -> new HashSet<>())
                                .add(ind.getId());
                        allIndicatorIds.add(ind.getId());
                    }
                }
            }
        }

        Set<Long> activeConfirmedIds = Collections.emptySet();
        Set<Long> openReportIds = Collections.emptySet();
        if (!allIndicatorIds.isEmpty()) {
            Set<Long> confirmed = confirmedIndicatorRepository.findActiveIndicatorIds(allIndicatorIds);
            activeConfirmedIds = confirmed != null ? confirmed : Collections.emptySet();
            Set<Long> openReports = reportRepository.findIndicatorIdsWithReportStatusIn(allIndicatorIds, OPEN_REPORT_STATUSES);
            openReportIds = openReports != null ? openReports : Collections.emptySet();
        }

        for (CommunitySignal s : signals) {
            if (s.getId() == null) {
                continue;
            }
            Set<Long> indicatorIds = indicatorIdsByKey.getOrDefault(
                    s.getIndicatorType().name() + ":" + s.getNormalizedValue(),
                    Collections.emptySet()
            );
            boolean hasConfirmed = false;
            boolean hasOpenReport = false;
            for (Long indicatorId : indicatorIds) {
                if (activeConfirmedIds.contains(indicatorId)) {
                    hasConfirmed = true;
                    break;
                }
                if (openReportIds.contains(indicatorId)) {
                    hasOpenReport = true;
                }
            }
            if (hasConfirmed) {
                result.put(s.getId(), CommunitySignalBlacklistStatus.CONFIRMED);
            } else if (hasOpenReport) {
                result.put(s.getId(), CommunitySignalBlacklistStatus.QUEUED_REPORT);
            } else {
                result.put(s.getId(), CommunitySignalBlacklistStatus.UNVERIFIED);
            }
        }
        return result;
    }

    private CommunityFeedItemResponse toPublicResponse(
            CommunitySignal s,
            Map<String, String> taxonomyNames,
            CommunitySignalBlacklistStatus liveBlacklistStatus
    ) {
        return CommunityFeedItemResponse.builder()
                .id(s.getId())
                .indicatorType(s.getIndicatorType().name())
                .normalizedValue(s.getNormalizedValue())
                .displayValue(s.getDisplayValue() != null ? s.getDisplayValue() : s.getNormalizedValue())
                .categoryCode(s.getCategoryCode())
                .categoryName(resolveCategoryDisplayName(s.getCategoryCode(), taxonomyNames))
                .sourceName(s.getSourceName())
                .sourceUrl(s.getSourceUrl())
                .reportedAt(s.getReportedAt())
                .evidenceSummary(s.getEvidenceSummary())
                .extractedFrom(splitCsv(s.getExtractedFrom()))
                .verdict(s.getVerdict())
                .riskScore(s.getRiskScore())
                .blacklistStatus(liveBlacklistStatus.name())
                .updatedAt(s.getUpdatedAt())
                .build();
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
        return VN_PHONE_PATTERN.matcher(digits).matches() ? digits : null;
    }

    private boolean isRejectedRole(String phoneRole) {
        return phoneRole != null && REJECTED_ROLES.contains(phoneRole.trim().toUpperCase(Locale.ROOT));
    }

    private String normalizeCategoryCode(String code) {
        if (code == null || code.isBlank()) {
            return "OTHER_SPAM";
        }
        return truncate(code.trim().toUpperCase(Locale.ROOT), 64);
    }

    private ScamCategory resolveCategory(String code, Map<String, Optional<ScamCategory>> cache) {
        String lookup = (code == null || code.isBlank() || "OTHER_SPAM".equalsIgnoreCase(code))
                ? "VIEN_THONG"
                : code.trim().toUpperCase(Locale.ROOT);
        return cache.computeIfAbsent(lookup, scamCategoryRepository::findByCode).orElse(null);
    }

    private Map<String, String> loadTaxonomyCategoryNames() {
        Map<String, String> map = new HashMap<>();
        try {
            for (ScamCategory cat : scamCategoryRepository.findAll()) {
                if (cat.getCode() != null && cat.getName() != null) {
                    map.put(cat.getCode().toUpperCase(Locale.ROOT), cat.getName());
                }
            }
        } catch (Exception ex) {
            log.warn("[CommunitySignal] Could not load taxonomy category names: {}", ex.getMessage());
        }
        return map;
    }

    private String resolveCategoryDisplayName(String code, Map<String, String> taxonomyNames) {
        if (code == null || code.isBlank()) {
            return "Lừa đảo / Spam khác";
        }
        String key = code.trim().toUpperCase(Locale.ROOT);
        if (taxonomyNames.containsKey(key)) {
            return taxonomyNames.get(key);
        }
        return switch (key) {
            case "GIA_DANH_CQCN" -> "Giả danh cơ quan chức năng";
            case "GIA_DANH_NGAN_HANG" -> "Mạo danh ngân hàng";
            case "VIEN_THONG" -> "Giả mạo viễn thông";
            case "VIEC_LAM" -> "Lừa đảo việc làm, CTV";
            case "TRUNG_THUONG" -> "Lừa đảo trúng thưởng";
            case "OTHER_SPAM" -> "Lừa đảo / Spam khác";
            default -> code;
        };
    }

    private String normalizeSourceName(List<String> sources) {
        if (sources == null || sources.isEmpty()) {
            return "community";
        }
        String joined = sources.stream()
                .filter(s -> s != null && !s.isBlank())
                .map(String::trim)
                .distinct()
                .reduce((a, b) -> a + ", " + b)
                .orElse("community");
        return truncate(joined, 100);
    }

    private String firstNonBlank(List<String> values) {
        if (values == null) {
            return null;
        }
        return values.stream().filter(v -> v != null && !v.isBlank()).map(String::trim).findFirst().orElse(null);
    }

    private String joinList(List<String> values) {
        if (values == null || values.isEmpty()) {
            return "";
        }
        return values.stream()
                .filter(v -> v != null && !v.isBlank())
                .map(String::trim)
                .distinct()
                .reduce((a, b) -> a + ", " + b)
                .orElse("");
    }

    private List<String> splitCsv(String raw) {
        if (raw == null || raw.isBlank()) {
            return Collections.emptyList();
        }
        return Arrays.stream(raw.split(","))
                .map(String::trim)
                .filter(s -> !s.isBlank())
                .toList();
    }

    private String truncate(String value, int maxLen) {
        if (value == null) {
            return null;
        }
        return value.length() > maxLen ? value.substring(0, maxLen) : value;
    }
}
