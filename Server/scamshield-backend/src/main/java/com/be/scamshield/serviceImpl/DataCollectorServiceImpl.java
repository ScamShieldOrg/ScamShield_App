package com.be.scamshield.serviceImpl;

import com.be.scamshield.constant.ConfirmedIndicatorStatus;
import com.be.scamshield.constant.IndicatorType;
import com.be.scamshield.dto.admin.DataCollectorRunRequest;
import com.be.scamshield.dto.admin.DataCollectorStatusResponse;
import com.be.scamshield.dto.admin.DataCollectorStatusResponse.CollectedIndicatorPreview;
import com.be.scamshield.entity.ConfirmedIndicator;
import com.be.scamshield.entity.Indicator;
import com.be.scamshield.entity.ScamCategory;
import com.be.scamshield.entity.User;
import com.be.scamshield.repository.ConfirmedIndicatorRepository;
import com.be.scamshield.repository.IndicatorRepository;
import com.be.scamshield.repository.ScamCategorieRepository;
import com.be.scamshield.repository.UserRepository;
import com.be.scamshield.service.IDataCollectorService;
import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import lombok.Data;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.io.BufferedReader;
import java.io.InputStreamReader;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.time.Clock;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.Collections;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.stream.Collectors;
import java.util.stream.IntStream;

@Service
@RequiredArgsConstructor
@Slf4j
public class DataCollectorServiceImpl implements IDataCollectorService {

    private final IndicatorRepository indicatorRepository;
    private final ConfirmedIndicatorRepository confirmedIndicatorRepository;
    private final ScamCategorieRepository scamCategoryRepository;
    private final UserRepository userRepository;
    private final Clock clock;
    private final ObjectMapper objectMapper = new ObjectMapper();

    @Value("${app.data-collector.enabled:true}")
    private boolean cronEnabled;

    @Value("${app.data-collector.cron:0 0 2 * * SUN}")
    private String cronExpression;

    @Value("${app.data-collector.dir:../../DataCollector}")
    private String collectorDirPath;

    @Value("${app.data-collector.node-executable:node}")
    private String nodeExecutable;

    private final AtomicBoolean running = new AtomicBoolean(false);
    private volatile LocalDateTime lastRunAt;
    private volatile String lastTriggerType = "NONE";
    private volatile String lastRunStatus = "IDLE";
    private volatile String lastMessage = "Chưa có lần chạy nào trong phiên này.";
    private volatile int lastInsertedCount = 0;
    private volatile int lastSkippedExistingCount = 0;

    @Override
    public DataCollectorStatusResponse getStatus() {
        List<CollectedIndicatorPreview> previews = readCleanedPreviews(30);
        return DataCollectorStatusResponse.builder()
                .cronEnabled(cronEnabled)
                .cronExpression(cronExpression)
                .running(running.get())
                .lastRunAt(lastRunAt)
                .lastTriggerType(lastTriggerType)
                .lastRunStatus(lastRunStatus)
                .lastMessage(lastMessage)
                .lastInsertedCount(lastInsertedCount)
                .lastSkippedExistingCount(lastSkippedExistingCount)
                .totalCleanedFileRecords(countCleanedRecords())
                .recentItems(previews)
                .build();
    }

    @Override
    @Transactional
    public DataCollectorStatusResponse triggerRun(DataCollectorRunRequest request, String triggerType, Long actorUserId) {
        if (!running.compareAndSet(false, true)) {
            throw new IllegalStateException("DataCollector đang chạy ở một tiến trình khác. Vui lòng đợi hoàn tất.");
        }

        try {
            DataCollectorRunRequest safeReq = request != null ? request : new DataCollectorRunRequest();
            lastTriggerType = triggerType;
            lastRunAt = LocalDateTime.now(clock);

            Path collectorDir = resolveCollectorDir();
            if (safeReq.isRunCrawler()) {
                runPlaywrightAndClean(collectorDir, safeReq);
            }

            List<CleanedRecord> cleaned = readCleanedFile(collectorDir);
            ImportSummary summary = importOnlyNewRecords(cleaned, safeReq.isOnlyNew(), actorUserId);

            lastInsertedCount = summary.insertedCount();
            lastSkippedExistingCount = summary.skippedCount();
            lastRunStatus = "SUCCESS";
            lastMessage = String.format(
                    "Hoàn tất (%s): Thêm mới %d bản ghi, bỏ qua %d bản ghi đã có từ trước.",
                    triggerType, summary.insertedCount(), summary.skippedCount()
            );
            log.info("[DataCollector] {}", lastMessage);
            return getStatus();
        } catch (Exception ex) {
            lastRunStatus = "FAILED";
            lastMessage = "Lỗi chạy DataCollector: " + ex.getMessage();
            log.error("[DataCollector] {}", lastMessage, ex);
            throw new IllegalStateException(lastMessage, ex);
        } finally {
            running.set(false);
        }
    }

    private void runPlaywrightAndClean(Path collectorDir, DataCollectorRunRequest req) throws Exception {
        String site = (req.getSite() == null || req.getSite().isBlank()) ? "tinnhiemmang-blacklist" : req.getSite().trim();
        int pages = Math.max(1, Math.min(10, req.getMaxPages()));

        List<String> crawlCmd = new ArrayList<>();
        crawlCmd.add(nodeExecutable);
        crawlCmd.add("src/cli.mjs");
        crawlCmd.add("crawl");

        if ("facebook".equalsIgnoreCase(site)) {
            int maxPosts = Math.max(1, Math.min(100, req.getMaxPosts() > 0 ? req.getMaxPosts() : 25));
            crawlCmd.add("facebook");
            crawlCmd.add("--max-posts");
            crawlCmd.add(String.valueOf(maxPosts));
            if (req.getFacebookGroupUrl() != null && !req.getFacebookGroupUrl().isBlank()) {
                crawlCmd.add("--group-url");
                crawlCmd.add(req.getFacebookGroupUrl().trim());
            }
            execCommand(collectorDir, crawlCmd, 180);
        } else {
            crawlCmd.add("vn-web");
            crawlCmd.add("--site");
            crawlCmd.add(site);

            if ("tinnhiemmang-blacklist".equals(site)) {
                String urls = IntStream.rangeClosed(1, pages)
                        .mapToObj(p -> "https://tinnhiemmang.vn/website-lua-dao?page=" + p)
                        .collect(Collectors.joining(","));
                crawlCmd.add("--url");
                crawlCmd.add(urls);
            }
            execCommand(collectorDir, crawlCmd, 90);
        }

        List<String> cleanCmd = new ArrayList<>();
        cleanCmd.add(nodeExecutable);
        cleanCmd.add("src/cli.mjs");
        cleanCmd.add("clean");
        cleanCmd.add("--input");
        cleanCmd.add("output/raw");
        cleanCmd.add("--out");
        cleanCmd.add("output/cleaned");
        cleanCmd.add("--require-vn");
        if (req.isOnlyNew()) {
            cleanCmd.add("--only-new");
        }
        execCommand(collectorDir, cleanCmd, 30);
    }

    private void execCommand(Path workDir, List<String> command, int timeoutSeconds) throws Exception {
        ProcessBuilder pb = new ProcessBuilder(command);
        pb.directory(workDir.toFile());
        pb.redirectErrorStream(true);
        Process process = pb.start();

        StringBuilder output = new StringBuilder();
        try (BufferedReader reader = new BufferedReader(new InputStreamReader(process.getInputStream(), StandardCharsets.UTF_8))) {
            String line;
            while ((line = reader.readLine()) != null) {
                output.append(line).append('\n');
            }
        }

        boolean finished = process.waitFor(timeoutSeconds, TimeUnit.SECONDS);
        if (!finished) {
            process.destroyForcibly();
            throw new IllegalStateException("Lệnh vượt quá thời gian chờ (" + timeoutSeconds + "s): " + String.join(" ", command));
        }
        if (process.exitValue() != 0) {
            throw new IllegalStateException("Lệnh trả về mã lỗi " + process.exitValue() + ": " + output);
        }
    }

    private ImportSummary importOnlyNewRecords(List<CleanedRecord> records, boolean onlyNew, Long actorUserId) {
        if (records.isEmpty()) {
            return new ImportSummary(0, 0);
        }

        User actor = resolveActorUser(actorUserId).orElse(null);
        LocalDateTime now = LocalDateTime.now(clock);
        int inserted = 0;
        int skipped = 0;

        for (CleanedRecord rec : records) {
            if (onlyNew && "SEEN_BEFORE".equalsIgnoreCase(rec.getCrawlStatus())) {
                skipped++;
                continue;
            }

            IndicatorType type = "URL".equalsIgnoreCase(rec.getIndicatorType()) ? IndicatorType.URL : IndicatorType.PHONE;
            String normalized = rec.getNormalizedPhone() != null ? rec.getNormalizedPhone().trim() : "";
            if (normalized.isEmpty()) {
                continue;
            }

            Optional<Indicator> existing = indicatorRepository.findFirstByTypeAndNormalizedValueOrderByIdAsc(type, normalized);
            if (existing.isPresent()) {
                skipped++;
                continue;
            }

            Indicator saved = indicatorRepository.save(Indicator.builder()
                    .type(type)
                    .normalizedValue(normalized)
                    .displayValue(rec.getDisplayPhone() != null ? rec.getDisplayPhone() : normalized)
                    .firstSeenAt(now)
                    .lastSeenAt(now)
                    .createdAt(now)
                    .updatedAt(now)
                    .build());

            if (actor != null && ("SCAM".equalsIgnoreCase(rec.getVerdict()) || rec.getRiskScore() >= 70)) {
                ScamCategory category = resolveCategory(rec.getPrimaryCategory());
                confirmedIndicatorRepository.save(ConfirmedIndicator.builder()
                        .indicator(saved)
                        .category(category)
                        .status(ConfirmedIndicatorStatus.ACTIVE)
                        .confirmedByUser(actor)
                        .confirmedAt(now)
                        .publicReason(buildPublicReason(rec))
                        .publicEvidenceSummary(rec.getEvidenceSummary())
                        .version(0L)
                        .build());
            }

            inserted++;
        }

        return new ImportSummary(inserted, skipped);
    }

    private String buildPublicReason(CleanedRecord rec) {
        String sourceText = rec.getSources() != null ? String.join(", ", rec.getSources()) : "community";
        return String.format("[Community %s] %s (Risk %d/100)", sourceText, rec.getVerdict(), rec.getRiskScore());
    }

    private ScamCategory resolveCategory(String code) {
        if (code == null || code.isBlank() || "OTHER_SPAM".equalsIgnoreCase(code)) {
            return scamCategoryRepository.findByCode("VIEN_THONG").orElse(null);
        }
        return scamCategoryRepository.findByCode(code).orElse(null);
    }

    private Optional<User> resolveActorUser(Long actorUserId) {
        if (actorUserId != null) {
            return userRepository.findById(actorUserId);
        }
        return userRepository.findByEmail("admin@scamshield.vn");
    }

    private Path resolveCollectorDir() {
        Path direct = Paths.get(collectorDirPath).toAbsolutePath().normalize();
        if (Files.isDirectory(direct)) {
            return direct;
        }
        Path sibling = Paths.get("DataCollector").toAbsolutePath().normalize();
        if (Files.isDirectory(sibling)) {
            return sibling;
        }
        return direct;
    }

    private List<CleanedRecord> readCleanedFile(Path collectorDir) {
        Path jsonPath = collectorDir.resolve("output").resolve("cleaned").resolve("cleaned_scam_phones.json");
        if (!Files.exists(jsonPath)) {
            return Collections.emptyList();
        }
        try {
            return objectMapper.readValue(jsonPath.toFile(), new TypeReference<>() {});
        } catch (Exception e) {
            log.warn("[DataCollector] Could not parse {}: {}", jsonPath, e.getMessage());
            return Collections.emptyList();
        }
    }

    private int countCleanedRecords() {
        return readCleanedFile(resolveCollectorDir()).size();
    }

    private List<CollectedIndicatorPreview> readCleanedPreviews(int limit) {
        Map<String, String> taxonomyNames = loadTaxonomyCategoryNames();
        return readCleanedFile(resolveCollectorDir()).stream()
                .limit(limit)
                .map(r -> CollectedIndicatorPreview.builder()
                        .indicatorType(r.getIndicatorType() != null ? r.getIndicatorType() : "PHONE")
                        .normalizedValue(r.getNormalizedPhone())
                        .displayValue(r.getDisplayPhone())
                        .primaryCategory(r.getPrimaryCategory())
                        .primaryCategoryName(resolveCategoryDisplayName(r.getPrimaryCategory(), taxonomyNames))
                        .verdict(r.getVerdict())
                        .freshness(r.getFreshness())
                        .ageDays(r.getAgeDays())
                        .crawlStatus(r.getCrawlStatus())
                        .reportedAt(r.getReportedAt())
                        .riskScore(r.getRiskScore())
                        .sources(r.getSources())
                        .extractedFrom(r.getExtractedFrom())
                        .sourceUrls(r.getSourceUrls())
                        .evidenceSummary(r.getEvidenceSummary())
                        .build())
                .toList();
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
            log.warn("[DataCollector] Could not load taxonomy category names: {}", ex.getMessage());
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

    private record ImportSummary(int insertedCount, int skippedCount) {}

    @Data
    @JsonIgnoreProperties(ignoreUnknown = true)
    private static class CleanedRecord {
        private String indicatorType;
        private String normalizedPhone;
        private String displayPhone;
        private String primaryCategory;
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
    }
}
