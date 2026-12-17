package com.be.scamshield.serviceImpl;

import com.be.scamshield.dto.admin.DataCollectorRunRequest;
import com.be.scamshield.dto.admin.DataCollectorStatusResponse;
import com.be.scamshield.dto.admin.DataCollectorStatusResponse.CollectedIndicatorPreview;
import com.be.scamshield.entity.ScamCategory;
import com.be.scamshield.exception.BadRequestException;
import com.be.scamshield.repository.ScamCategorieRepository;
import com.be.scamshield.service.ICommunitySignalService;
import com.be.scamshield.service.ICommunitySignalService.CleanedSignalInput;
import com.be.scamshield.service.ICommunitySignalService.UpsertSummary;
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
import java.io.IOException;
import java.io.InputStreamReader;
import java.net.URI;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.time.Clock;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.stream.Collectors;
import java.util.stream.IntStream;
import java.util.stream.Stream;

@Service
@RequiredArgsConstructor
@Slf4j
public class DataCollectorServiceImpl implements IDataCollectorService {

    private final ICommunitySignalService communitySignalService;
    private final ScamCategorieRepository scamCategoryRepository;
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
        long totalSignals = communitySignalService.countTotalSignals();
        long ragSynced = communitySignalService.countRagSynced();
        List<CollectedIndicatorPreview> previews = totalSignals > 0
                ? communitySignalService.getRecentPreviews(200)
                : readCleanedPreviews(200);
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
                .ragSyncedCount(ragSynced)
                .totalSignalsCount(totalSignals)
                .recentItems(previews)
                .build();
    }

    @Override
    @Transactional
    public DataCollectorStatusResponse triggerRun(DataCollectorRunRequest request, String triggerType, Long actorUserId) {
        if (!running.compareAndSet(false, true)) {
            throw new BadRequestException("Đang có tiến trình thu thập khác chạy. Vui lòng đợi hoàn tất.");
        }

        Path runRoot = null;
        try {
            DataCollectorRunRequest safeReq = request != null ? request : new DataCollectorRunRequest();
            lastTriggerType = triggerType;
            lastRunAt = LocalDateTime.now(clock);

            Path collectorDir = resolveCollectorDir();
            Path cleanedJsonPath;
            if (safeReq.isRunCrawler()) {
                runRoot = collectorDir.resolve("output").resolve("runs").resolve(UUID.randomUUID().toString());
                cleanedJsonPath = runPlaywrightAndClean(collectorDir, runRoot, safeReq);
            } else {
                cleanedJsonPath = collectorDir.resolve("output").resolve("cleaned").resolve("cleaned_scam_phones.json");
            }

            List<CleanedRecord> cleaned = readCleanedFile(cleanedJsonPath);
            UpsertSummary summary = upsertIntoCommunitySignals(cleaned, safeReq.isOnlyNew());

            lastInsertedCount = summary.insertedCount() + summary.updatedCount();
            lastSkippedExistingCount = summary.skippedCount();
            lastRunStatus = "SUCCESS";
            lastMessage = String.format(
                    "Hoàn tất (%s): Nạp %d mới, cập nhật %d bản ghi vào kho tín hiệu cộng đồng, bỏ qua %d bản ghi.",
                    triggerType, summary.insertedCount(), summary.updatedCount(), summary.skippedCount()
            );
            log.info("[DataCollector] {}", lastMessage);
            return getStatus();
        } catch (BadRequestException ex) {
            lastRunStatus = "FAILED";
            lastMessage = ex.getMessage();
            log.warn("[DataCollector] {}", lastMessage);
            throw ex;
        } catch (Exception ex) {
            String friendlyMessage = toFriendlyErrorMessage(ex.getMessage());
            lastRunStatus = "FAILED";
            lastMessage = friendlyMessage;
            log.error("[DataCollector] Raw error: {}", ex.getMessage(), ex);
            throw new BadRequestException(friendlyMessage);
        } finally {
            deleteDirectoryQuietly(runRoot);
            running.set(false);
        }
    }

    private String toFriendlyErrorMessage(String raw) {
        String lower = raw == null ? "" : raw.toLowerCase(Locale.ROOT);
        if (lower.contains("requires login")
                || lower.contains("login or verification")
                || lower.contains("human verification")
                || lower.contains("manual login")) {
            return "Nguồn Facebook yêu cầu đăng nhập hoặc xác minh. Vui lòng đăng nhập lưu phiên 1 lần trong DataCollector (.pw-profile) trước khi thu thập.";
        }
        if (lower.contains("vượt quá thời gian chờ") || lower.contains("timed out") || lower.contains("timeout")) {
            return "Quá thời gian chờ phản hồi từ trang nguồn. Vui lòng thử lại hoặc giảm số trang/bài viết.";
        }
        if (lower.contains("cloudflare") || lower.contains("blocked")) {
            return "Trang nguồn tạm thời chặn truy cập tự động. Vui lòng thử lại sau hoặc chọn nguồn khác.";
        }
        return "Không thể thu thập dữ liệu từ nguồn đã chọn. Vui lòng kiểm tra kết nối mạng hoặc cấu hình nguồn.";
    }

    static String validateFacebookGroupUrl(String rawUrl) {
        String trimmed = rawUrl.trim();
        try {
            URI uri = URI.create(trimmed);
            String scheme = uri.getScheme();
            String host = uri.getHost();
            if (scheme == null || !"https".equalsIgnoreCase(scheme)
                    || uri.getUserInfo() != null
                    || host == null) {
                throw new BadRequestException("URL nhóm Facebook không hợp lệ (chỉ chấp nhận liên kết https://...facebook.com).");
            }
            String lowerHost = host.toLowerCase(Locale.ROOT);
            if (!"facebook.com".equals(lowerHost) && !lowerHost.endsWith(".facebook.com")) {
                throw new BadRequestException("URL nhóm Facebook không hợp lệ (chỉ chấp nhận liên kết https://...facebook.com).");
            }
            return trimmed;
        } catch (BadRequestException ex) {
            throw ex;
        } catch (IllegalArgumentException ex) {
            throw new BadRequestException("URL nhóm Facebook không hợp lệ (chỉ chấp nhận liên kết https://...facebook.com).");
        }
    }

    private Path runPlaywrightAndClean(Path collectorDir, Path runRoot, DataCollectorRunRequest req) throws Exception {
        String site = (req.getSite() == null || req.getSite().isBlank()) ? "tinnhiemmang-blacklist" : req.getSite().trim();
        int pages = Math.max(1, Math.min(10, req.getMaxPages()));

        String validatedFbUrl = null;
        if ("facebook".equalsIgnoreCase(site)
                && req.getFacebookGroupUrl() != null
                && !req.getFacebookGroupUrl().isBlank()) {
            validatedFbUrl = validateFacebookGroupUrl(req.getFacebookGroupUrl());
        }

        Path runRawDir = runRoot.resolve("raw");
        Path runCleanedDir = runRoot.resolve("cleaned");
        Files.createDirectories(runRawDir);
        Files.createDirectories(runCleanedDir);

        String rawDirArg = collectorDir.relativize(runRawDir).toString().replace('\\', '/');
        String cleanedDirArg = collectorDir.relativize(runCleanedDir).toString().replace('\\', '/');

        List<String> crawlCmd = new ArrayList<>();
        crawlCmd.add(nodeExecutable);
        crawlCmd.add("src/cli.mjs");
        crawlCmd.add("crawl");

        if ("facebook".equalsIgnoreCase(site)) {
            int maxPosts = Math.max(1, Math.min(100, req.getMaxPosts() > 0 ? req.getMaxPosts() : 25));
            crawlCmd.add("facebook");
            crawlCmd.add("--headless");
            crawlCmd.add("--max-posts");
            crawlCmd.add(String.valueOf(maxPosts));
            crawlCmd.add("--out");
            crawlCmd.add(rawDirArg);
            if (validatedFbUrl != null) {
                crawlCmd.add("--group-url");
                crawlCmd.add(validatedFbUrl);
            }
            execCommand(collectorDir, crawlCmd, 180);
        } else {
            crawlCmd.add("vn-web");
            crawlCmd.add("--site");
            crawlCmd.add(site);
            crawlCmd.add("--out");
            crawlCmd.add(rawDirArg);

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
        cleanCmd.add(rawDirArg);
        cleanCmd.add("--out");
        cleanCmd.add(cleanedDirArg);
        cleanCmd.add("--require-vn");
        if (req.isOnlyNew()) {
            cleanCmd.add("--only-new");
        }
        execCommand(collectorDir, cleanCmd, 30);
        return runCleanedDir.resolve("cleaned_scam_phones.json");
    }

    void execCommand(Path workDir, List<String> command, int timeoutSeconds) throws Exception {
        ProcessBuilder pb = new ProcessBuilder(command);
        pb.directory(workDir.toFile());
        pb.redirectErrorStream(true);
        Process process = pb.start();

        final int maxOutputChars = 65536;
        StringBuilder output = new StringBuilder();
        Thread outputReader = new Thread(() -> {
            try (BufferedReader reader = new BufferedReader(
                    new InputStreamReader(process.getInputStream(), StandardCharsets.UTF_8))) {
                String line;
                while ((line = reader.readLine()) != null) {
                    synchronized (output) {
                        if (output.length() < maxOutputChars) {
                            int remaining = maxOutputChars - output.length();
                            if (line.length() + 1 <= remaining) {
                                output.append(line).append('\n');
                            } else {
                                output.append(line, 0, Math.max(0, remaining));
                            }
                        }
                    }
                }
            } catch (IOException ignored) {
                // Stream closed when the process exits or is terminated on timeout.
            }
        }, "datacollector-stdout-drain");
        outputReader.setDaemon(true);
        outputReader.start();

        boolean finished;
        try {
            finished = process.waitFor(timeoutSeconds, TimeUnit.SECONDS);
        } catch (InterruptedException ie) {
            terminateProcessAndCleanup(process, outputReader);
            Thread.currentThread().interrupt();
            throw ie;
        }

        if (!finished) {
            terminateProcessAndCleanup(process, outputReader);
            throw new IllegalStateException("Lệnh vượt quá thời gian chờ (" + timeoutSeconds + "s): " + String.join(" ", command));
        }

        outputReader.join(5000);
        if (process.exitValue() != 0) {
            String captured;
            synchronized (output) {
                captured = output.toString();
            }
            throw new IllegalStateException("Lệnh trả về mã lỗi " + process.exitValue() + ": " + captured);
        }
    }

    private void terminateProcessAndCleanup(Process process, Thread outputReader) {
        process.destroyForcibly();
        try {
            process.waitFor(5, TimeUnit.SECONDS);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
        }
        try {
            process.getInputStream().close();
        } catch (IOException ignored) {
        }
        outputReader.interrupt();
        try {
            outputReader.join(2000);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
        }
    }

    private void deleteDirectoryQuietly(Path dir) {
        if (dir == null || !Files.exists(dir)) {
            return;
        }
        try (Stream<Path> walk = Files.walk(dir)) {
            walk.sorted(Comparator.reverseOrder()).forEach(path -> {
                try {
                    Files.deleteIfExists(path);
                } catch (IOException ignored) {
                }
            });
        } catch (IOException ex) {
            log.debug("[DataCollector] Could not clean temp run directory {}: {}", dir, ex.getMessage());
        }
    }

    private UpsertSummary upsertIntoCommunitySignals(List<CleanedRecord> records, boolean onlyNew) {
        if (records.isEmpty()) {
            return new UpsertSummary(0, 0, 0);
        }
        List<CleanedSignalInput> inputs = records.stream()
                .map(rec -> new CleanedSignalInput(
                        rec.getIndicatorType(),
                        rec.getNormalizedPhone(),
                        rec.getDisplayPhone(),
                        rec.getPrimaryCategory(),
                        rec.getVerdict(),
                        rec.getPhoneRole(),
                        rec.getCrawlStatus(),
                        rec.getReportedAt(),
                        rec.getRiskScore(),
                        rec.getSources(),
                        rec.getExtractedFrom(),
                        rec.getSourceUrls(),
                        rec.getEvidenceSummary()
                ))
                .toList();
        return communitySignalService.upsertFromCleanedRecords(inputs, onlyNew);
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

    private List<CleanedRecord> readCleanedFile(Path jsonPath) {
        if (!Files.exists(jsonPath) || !Files.isRegularFile(jsonPath)) {
            throw new BadRequestException(
                    "Không tìm thấy tệp dữ liệu đã làm sạch (cleaned_scam_phones.json). Vui lòng bật quét từ trang nguồn trước."
            );
        }
        if (!Files.isReadable(jsonPath)) {
            throw new BadRequestException(
                    "Không thể đọc tệp dữ liệu đã làm sạch (cleaned_scam_phones.json)."
            );
        }
        try {
            List<CleanedRecord> records = objectMapper.readValue(jsonPath.toFile(), new TypeReference<>() {});
            if (records == null) {
                throw new BadRequestException(
                        "Tệp dữ liệu đã làm sạch (cleaned_scam_phones.json) không đúng định dạng mảng JSON."
                );
            }
            return records;
        } catch (BadRequestException ex) {
            throw ex;
        } catch (Exception e) {
            log.warn("[DataCollector] Failed to parse {}: {}", jsonPath, e.getMessage());
            throw new BadRequestException(
                    "Tệp dữ liệu đã làm sạch (cleaned_scam_phones.json) bị lỗi định dạng JSON hoặc không thể đọc."
            );
        }
    }

    private List<CleanedRecord> readCleanedFileOptional(Path collectorDir) {
        Path jsonPath = collectorDir.resolve("output").resolve("cleaned").resolve("cleaned_scam_phones.json");
        if (!Files.exists(jsonPath) || !Files.isRegularFile(jsonPath)) {
            return Collections.emptyList();
        }
        try {
            List<CleanedRecord> records = objectMapper.readValue(jsonPath.toFile(), new TypeReference<>() {});
            return records != null ? records : Collections.emptyList();
        } catch (Exception e) {
            log.warn("[DataCollector] Could not read preview from {}: {}", jsonPath, e.getMessage());
            return Collections.emptyList();
        }
    }

    private int countCleanedRecords() {
        return readCleanedFileOptional(resolveCollectorDir()).size();
    }

    private List<CollectedIndicatorPreview> readCleanedPreviews(int limit) {
        Map<String, String> taxonomyNames = loadTaxonomyCategoryNames();
        return readCleanedFileOptional(resolveCollectorDir()).stream()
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

    @Data
    @JsonIgnoreProperties(ignoreUnknown = true)
    private static class CleanedRecord {
        private String indicatorType;
        private String normalizedPhone;
        private String displayPhone;
        private String primaryCategory;
        private String verdict;
        private String phoneRole;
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
