package com.be.scamshield.external;

import com.be.scamshield.config.AudioRecordingProperties;
import com.be.scamshield.exception.AudioPayloadTooLargeException;
import com.be.scamshield.exception.BadRequestException;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Component;
import org.springframework.util.StringUtils;
import org.springframework.web.multipart.MultipartFile;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.HexFormat;
import java.util.List;
import java.util.Locale;
import java.util.concurrent.TimeUnit;

/**
 * Stages uploaded audio into a bounded temp file, computes SHA-256, and verifies container,
 * audio stream codec, size, and duration via ffprobe with a strict timeout.
 */
@Component
@Slf4j
public class AudioMediaInspector {

    public record ProbeMetadata(String canonicalExtension, String canonicalMimeType, int durationSeconds) { }

    public static final class InspectedAudio implements AutoCloseable {
        private final Path tempFile;
        private final String originalFilename;
        private final String canonicalExtension;
        private final String canonicalMimeType;
        private final long sizeBytes;
        private final int durationSeconds;
        private final String sha256Checksum;

        public InspectedAudio(Path tempFile, String originalFilename, String canonicalExtension,
                              String canonicalMimeType, long sizeBytes, int durationSeconds,
                              String sha256Checksum) {
            this.tempFile = tempFile;
            this.originalFilename = originalFilename;
            this.canonicalExtension = canonicalExtension;
            this.canonicalMimeType = canonicalMimeType;
            this.sizeBytes = sizeBytes;
            this.durationSeconds = durationSeconds;
            this.sha256Checksum = sha256Checksum;
        }

        public Path tempFile() {
            return tempFile;
        }

        public String originalFilename() {
            return originalFilename;
        }

        public String canonicalExtension() {
            return canonicalExtension;
        }

        public String canonicalMimeType() {
            return canonicalMimeType;
        }

        public long sizeBytes() {
            return sizeBytes;
        }

        public int durationSeconds() {
            return durationSeconds;
        }

        public String sha256Checksum() {
            return sha256Checksum;
        }

        @Override
        public void close() {
            if (tempFile != null) {
                try {
                    Files.deleteIfExists(tempFile);
                } catch (IOException ex) {
                    log.warn("Could not delete temporary audio file: {}", ex.getMessage());
                }
            }
        }
    }

    private final AudioRecordingProperties properties;
    private final ObjectMapper json;

    public AudioMediaInspector(AudioRecordingProperties properties, ObjectMapper json) {
        this.properties = properties;
        this.json = json;
    }

    public InspectedAudio stageAndInspect(MultipartFile file) {
        if (file == null || file.isEmpty()) {
            throw new BadRequestException("Tệp ghi âm không được để trống");
        }
        long maxBytes = properties.getMaxFileBytes();
        if (file.getSize() > maxBytes) {
            throw new AudioPayloadTooLargeException("Tệp ghi âm vượt quá giới hạn 100 MB (100,000,000 bytes)");
        }

        Path tempFile = null;
        boolean handoffSucceeded = false;
        try {
            tempFile = Files.createTempFile("scamshield-audio-", ".tmp");
            StagedFile staged = copyWithBoundedDigest(file, tempFile, maxBytes);
            if (staged.sizeBytes() <= 0L) {
                throw new BadRequestException("Tệp ghi âm không được để trống");
            }
            String probeJson = runFfprobe(tempFile);
            ProbeMetadata meta = parseAndValidateProbeJson(
                    probeJson, staged.sizeBytes(), maxBytes, properties.getMaxDurationSeconds());

            String safeOriginal = sanitizeOriginalFilename(file.getOriginalFilename(), meta.canonicalExtension());
            InspectedAudio inspected = new InspectedAudio(
                    tempFile,
                    safeOriginal,
                    meta.canonicalExtension(),
                    meta.canonicalMimeType(),
                    staged.sizeBytes(),
                    meta.durationSeconds(),
                    staged.sha256Hex()
            );
            handoffSucceeded = true;
            return inspected;
        } catch (IOException ex) {
            throw new BadRequestException("Không thể đọc tệp ghi âm tải lên");
        } finally {
            if (!handoffSucceeded && tempFile != null) {
                try {
                    Files.deleteIfExists(tempFile);
                } catch (IOException cleanupEx) {
                    log.warn("Could not delete temporary audio file after validation failure: {}",
                            cleanupEx.getMessage());
                }
            }
        }
    }

    /** Pure validation logic over ffprobe JSON output, unit-testable without spawning processes. */
    public ProbeMetadata parseAndValidateProbeJson(String probeJson, long sizeBytes,
                                                   long maxBytes, int maxDurationSeconds) {
        if (sizeBytes <= 0L) {
            throw new BadRequestException("Tệp ghi âm không được để trống");
        }
        if (sizeBytes > maxBytes) {
            throw new AudioPayloadTooLargeException("Tệp ghi âm vượt quá giới hạn 100 MB (100,000,000 bytes)");
        }
        if (!StringUtils.hasText(probeJson)) {
            throw new BadRequestException("Tệp ghi âm bị lỗi hoặc không đọc được thông tin media");
        }
        JsonNode root;
        try {
            root = json.readTree(probeJson);
        } catch (Exception ex) {
            throw new BadRequestException("Tệp ghi âm bị lỗi hoặc không đúng định dạng media");
        }

        JsonNode streams = root.path("streams");
        if (!streams.isArray() || streams.isEmpty()) {
            throw new BadRequestException("Tệp không chứa luồng âm thanh hợp lệ");
        }

        JsonNode audioStream = null;
        for (JsonNode stream : streams) {
            if ("audio".equalsIgnoreCase(stream.path("codec_type").asText(""))) {
                audioStream = stream;
                break;
            }
        }
        if (audioStream == null) {
            throw new BadRequestException("Tệp không có track âm thanh");
        }

        String formatNames = root.path("format").path("format_name").asText("").toLowerCase(Locale.ROOT);
        String codecName = audioStream.path("codec_name").asText("").toLowerCase(Locale.ROOT);

        FormatMatch matched = matchSupportedFormat(formatNames, codecName);
        if (matched == null) {
            throw new BadRequestException("Định dạng âm thanh không được hỗ trợ; chỉ chấp nhận M4A, MP3 hoặc WAV");
        }

        Double durationSec = parseDurationSeconds(root.path("format").path("duration"), audioStream.path("duration"));
        if (durationSec == null || !Double.isFinite(durationSec) || durationSec <= 0.0) {
            throw new BadRequestException("Không xác định được thời lượng hợp lệ của tệp âm thanh");
        }
        if (durationSec > maxDurationSeconds) {
            throw new BadRequestException("Thời lượng tệp ghi âm vượt quá giới hạn 60 phút (3,600 giây)");
        }

        int roundedSeconds = Math.min(maxDurationSeconds, Math.max(1, (int) Math.round(durationSec)));
        return new ProbeMetadata(matched.extension(), matched.mimeType(), roundedSeconds);
    }

    private FormatMatch matchSupportedFormat(String formatNames, String codecName) {
        List<String> formats = List.of(formatNames.split(","));
        boolean isWav = formats.stream().anyMatch(f -> f.trim().equals("wav"))
                && (codecName.startsWith("pcm_") || codecName.equals("adpcm_ms") || codecName.equals("mp3"));
        if (isWav) {
            return new FormatMatch("wav", "audio/wav");
        }

        boolean isMp3 = formats.stream().anyMatch(f -> f.trim().equals("mp3"))
                && (codecName.equals("mp3") || codecName.equals("mp3float"));
        if (isMp3) {
            return new FormatMatch("mp3", "audio/mpeg");
        }

        boolean isMp4Container = formats.stream().anyMatch(f -> {
            String trimmed = f.trim();
            return trimmed.equals("m4a") || trimmed.equals("mp4") || trimmed.equals("mov") || trimmed.equals("aac");
        });
        boolean isM4aCodec = codecName.equals("aac") || codecName.equals("alac") || codecName.equals("mp4a");
        if (isMp4Container && isM4aCodec) {
            return new FormatMatch("m4a", "audio/mp4");
        }

        return null;
    }

    private Double parseDurationSeconds(JsonNode formatDuration, JsonNode streamDuration) {
        Double parsed = tryParsePositiveDouble(formatDuration);
        if (parsed != null) return parsed;
        return tryParsePositiveDouble(streamDuration);
    }

    private Double tryParsePositiveDouble(JsonNode node) {
        if (node == null || node.isMissingNode() || node.isNull()) return null;
        String text = node.asText("").trim();
        if (text.isEmpty() || "N/A".equalsIgnoreCase(text)) return null;
        try {
            return Double.parseDouble(text);
        } catch (NumberFormatException ex) {
            return null;
        }
    }

    protected String runFfprobe(Path file) {
        ProcessBuilder pb = new ProcessBuilder(
                properties.getFfprobeExecutable(),
                "-v", "error",
                "-show_format",
                "-show_streams",
                "-of", "json",
                file.toAbsolutePath().toString()
        );
        pb.redirectErrorStream(false);
        Process proc = null;
        try {
            final Process startedProc = pb.start();
            proc = startedProc;
            ByteArrayOutputStream stdout = new ByteArrayOutputStream();
            Thread reader = Thread.ofVirtual().start(() -> {
                try (InputStream in = startedProc.getInputStream()) {
                    in.transferTo(stdout);
                } catch (IOException ignored) {
                }
            });
            boolean finished = startedProc.waitFor(Math.max(1, properties.getFfprobeTimeoutSeconds()), TimeUnit.SECONDS);
            if (!finished) {
                startedProc.destroyForcibly();
                throw new BadRequestException("Kiểm tra tệp âm thanh quá thời gian cho phép");
            }
            reader.join(2_000);
            if (startedProc.exitValue() != 0) {
                throw new BadRequestException("Tệp ghi âm bị hỏng hoặc không phải tệp âm thanh hợp lệ");
            }
            return stdout.toString(StandardCharsets.UTF_8);
        } catch (BadRequestException ex) {
            throw ex;
        } catch (InterruptedException ex) {
            Thread.currentThread().interrupt();
            if (proc != null) proc.destroyForcibly();
            throw new BadRequestException("Quá trình kiểm tra tệp âm thanh bị gián đoạn");
        } catch (IOException ex) {
            log.error("Media inspector executable '{}' failed to start: {}",
                    properties.getFfprobeExecutable(), ex.getMessage());
            throw new IllegalStateException("Công cụ kiểm định media (ffprobe) chưa sẵn sàng trên máy chủ");
        }
    }

    private StagedFile copyWithBoundedDigest(MultipartFile file, Path target, long maxBytes) throws IOException {
        MessageDigest digest;
        try {
            digest = MessageDigest.getInstance("SHA-256");
        } catch (NoSuchAlgorithmException ex) {
            throw new IllegalStateException("SHA-256 unavailable", ex);
        }
        long total = 0L;
        byte[] buffer = new byte[16 * 1024];
        try (InputStream in = file.getInputStream(); OutputStream out = Files.newOutputStream(target)) {
            int read;
            while ((read = in.read(buffer)) != -1) {
                total += read;
                if (total > maxBytes) {
                    throw new AudioPayloadTooLargeException("Tệp ghi âm vượt quá giới hạn 100 MB (100,000,000 bytes)");
                }
                digest.update(buffer, 0, read);
                out.write(buffer, 0, read);
            }
        }
        return new StagedFile(total, HexFormat.of().formatHex(digest.digest()));
    }

    private String sanitizeOriginalFilename(String raw, String fallbackExt) {
        String candidate = StringUtils.hasText(raw) ? Path.of(raw).getFileName().toString() : "recording." + fallbackExt;
        String cleaned = candidate.replaceAll("[\\r\\n\\\"\\\\/]", "_").trim();
        if (cleaned.isEmpty()) cleaned = "recording." + fallbackExt;
        return cleaned.length() > 255 ? cleaned.substring(0, 255) : cleaned;
    }

    private record StagedFile(long sizeBytes, String sha256Hex) { }
    private record FormatMatch(String extension, String mimeType) { }
}
