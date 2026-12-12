package com.be.scamshield.external;

import com.be.scamshield.config.AudioRecordingProperties;
import com.be.scamshield.constant.AudioRecordingStatus;
import com.be.scamshield.entity.AudioRecording;
import com.be.scamshield.exception.AudioStorageException;
import com.be.scamshield.repository.AudioRecordingRepository;
import lombok.extern.slf4j.Slf4j;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.util.StringUtils;
import software.amazon.awssdk.core.sync.RequestBody;
import software.amazon.awssdk.services.s3.model.GetObjectRequest;
import software.amazon.awssdk.services.s3.model.HeadObjectRequest;
import software.amazon.awssdk.services.s3.model.ListObjectsV2Request;
import software.amazon.awssdk.services.s3.model.NoSuchKeyException;
import software.amazon.awssdk.services.s3.model.PutObjectRequest;
import software.amazon.awssdk.services.s3.model.S3Exception;
import software.amazon.awssdk.services.s3.presigner.model.GetObjectPresignRequest;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardCopyOption;
import java.time.Duration;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.Map;
import java.util.UUID;

/**
 * Private S3 storage operations for call recordings: system-ID keys, streaming file upload,
 * expiring playback URLs (never persisted or logged), rollback deletion, and reconciliation.
 */
@Service
@Slf4j
public class AudioRecordingStorageService {

    public record PlaybackUrl(String url, long expiresInSeconds) { }

    private final SupabaseStorageClientFactory clients;
    private final AudioRecordingProperties properties;
    private final AudioRecordingRepository repository;
    private final TransactionTemplate transactions;

    public AudioRecordingStorageService(SupabaseStorageClientFactory clients,
                                        AudioRecordingProperties properties,
                                        AudioRecordingRepository repository,
                                        PlatformTransactionManager transactionManager) {
        this.clients = clients;
        this.properties = properties;
        this.repository = repository;
        this.transactions = new TransactionTemplate(transactionManager);
    }

    public String normalizedFolderPrefix() {
        String raw = properties.getStorage().getFolderPrefix();
        String trimmed = raw == null ? "" : raw.trim().replaceAll("^/+|/+$", "");
        if (!StringUtils.hasText(trimmed)) {
            return "audio-recordings";
        }
        if (trimmed.contains("..") || !trimmed.matches("[A-Za-z0-9_-]+(/[A-Za-z0-9_-]+)*")) {
            throw new IllegalStateException("Thư mục lưu trữ âm thanh (folder-prefix) không hợp lệ");
        }
        return trimmed;
    }

    public String buildSystemStorageKey(Long userId, UUID recordingId, String canonicalExtension) {
        String safeExt = StringUtils.hasText(canonicalExtension)
                ? canonicalExtension.replaceAll("[^a-zA-Z0-9]", "").toLowerCase()
                : "m4a";
        return normalizedFolderPrefix() + "/" + userId + "/" + recordingId + "." + safeExt;
    }

    public String buildRetryStorageKey(Long userId, UUID recordingId, String canonicalExtension) {
        String safeExt = StringUtils.hasText(canonicalExtension)
                ? canonicalExtension.replaceAll("[^a-zA-Z0-9]", "").toLowerCase()
                : "m4a";
        String attemptSuffix = UUID.randomUUID().toString().substring(0, 8);
        return normalizedFolderPrefix() + "/" + userId + "/" + recordingId + "-" + attemptSuffix + "." + safeExt;
    }

    public void uploadFile(String storageKey, Path filePath, String mimeType, String sha256Checksum) {
        requireValidAudioKey(storageKey);
        if (isS3Configured()) {
            var s3Cfg = properties.getStorage();
            try (var client = clients.createClient(
                    s3Cfg.getRegion(), s3Cfg.getAccessKeyId(), s3Cfg.getSecretAccessKey(), s3Cfg.getEndpointOverride())) {
                PutObjectRequest put = PutObjectRequest.builder()
                        .bucket(s3Cfg.getBucketName())
                        .key(storageKey)
                        .contentType(mimeType)
                        .metadata(Map.of("sha256", sha256Checksum))
                        .build();
                client.putObject(put, RequestBody.fromFile(filePath));
                return;
            } catch (Exception ex) {
                log.error("S3 audio upload failed for key={}: {}", storageKey, ex.getClass().getSimpleName());
                throw new AudioStorageException("Không thể lưu tệp ghi âm lên kho lưu trữ", ex);
            }
        }
        if (properties.getStorage().isLocalFallbackEnabled()) {
            uploadToLocalFallback(storageKey, filePath);
            return;
        }
        throw new AudioStorageException("Kho lưu trữ S3 cho bản ghi âm chưa được cấu hình");
    }

    public boolean objectExists(String storageKey) {
        requireValidAudioKey(storageKey);
        if (isS3Configured()) {
            var s3Cfg = properties.getStorage();
            try (var client = clients.createClient(
                    s3Cfg.getRegion(), s3Cfg.getAccessKeyId(), s3Cfg.getSecretAccessKey(), s3Cfg.getEndpointOverride())) {
                client.headObject(HeadObjectRequest.builder()
                        .bucket(s3Cfg.getBucketName())
                        .key(storageKey)
                        .build());
                return true;
            } catch (NoSuchKeyException ex) {
                return false;
            } catch (S3Exception ex) {
                if (ex.statusCode() == 404) return false;
                throw new AudioStorageException("Không thể kiểm tra đối tượng âm thanh trên S3", ex);
            }
        }
        if (properties.getStorage().isLocalFallbackEnabled()) {
            return Files.isRegularFile(resolveLocalPath(storageKey));
        }
        return false;
    }

    public void deleteQuietly(String storageKey) {
        if (!StringUtils.hasText(storageKey)) return;
        try {
            requireValidAudioKey(storageKey);
            if (isS3Configured()) {
                var s3Cfg = properties.getStorage();
                try (var client = clients.createClient(
                        s3Cfg.getRegion(), s3Cfg.getAccessKeyId(), s3Cfg.getSecretAccessKey(), s3Cfg.getEndpointOverride())) {
                    client.deleteObject(builder -> builder.bucket(s3Cfg.getBucketName()).key(storageKey));
                }
                return;
            }
            if (properties.getStorage().isLocalFallbackEnabled()) {
                Files.deleteIfExists(resolveLocalPath(storageKey));
            }
        } catch (Exception ex) {
            log.warn("Best-effort cleanup failed for audio key={}: {}", storageKey, ex.getClass().getSimpleName());
        }
    }

    public PlaybackUrl createPlaybackUrl(String storageKey, String originalFilename) {
        requireValidAudioKey(storageKey);
        var s3Cfg = properties.getStorage();
        long expires = s3Cfg.getPlaybackUrlExpirationSeconds();
        if (expires <= 0 || expires > 900) {
            throw new IllegalStateException("Thời hạn URL phát lại âm thanh phải từ 1 đến 900 giây");
        }
        if (!isS3Configured()) {
            throw new AudioStorageException("Kho lưu trữ S3 chưa được cấu hình để cấp URL phát lại");
        }
        var get = GetObjectRequest.builder()
                .bucket(s3Cfg.getBucketName())
                .key(storageKey)
                .responseContentDisposition("inline; filename=\"" + safeFileName(originalFilename) + "\"")
                .build();
        try (var presigner = clients.createPresigner(
                s3Cfg.getRegion(), s3Cfg.getAccessKeyId(), s3Cfg.getSecretAccessKey(),
                s3Cfg.getEndpointOverride(), true)) {
            String url = presigner.presignGetObject(GetObjectPresignRequest.builder()
                    .signatureDuration(Duration.ofSeconds(expires))
                    .getObjectRequest(get)
                    .build()).url().toString();
            return new PlaybackUrl(enforceHttps(url), expires);
        } catch (Exception ex) {
            log.error("Failed to generate playback URL for key={}: {}", storageKey, ex.getClass().getSimpleName());
            throw new AudioStorageException("Không thể tạo đường dẫn phát lại bản ghi âm", ex);
        }
    }

    /**
     * Reconciliation loop: resolves stale UPLOADING records and cleans up orphaned S3 objects
     * older than the configured grace period. Never deletes READY records.
     */
    @Scheduled(fixedDelayString = "${AUDIO_RECONCILIATION_INTERVAL_MS:900000}")
    public void reconcileStaleUploads() {
        if (!properties.getReconciliation().isEnabled()) return;
        Instant cutoff = Instant.now().minus(
                Math.max(1L, properties.getReconciliation().getGracePeriodMinutes()), ChronoUnit.MINUTES);

        List<AudioRecording> staleUploading = repository.findByStatusAndUpdatedAtBefore(
                AudioRecordingStatus.UPLOADING, cutoff);
        for (AudioRecording rec : staleUploading) {
            try {
                reconcileSingleStaleUpload(rec, cutoff);
            } catch (Exception ex) {
                log.warn("Reconciliation skipped for recordingId={}: {}", rec.getId(), ex.getClass().getSimpleName());
            }
        }

        cleanupOrphanedS3Objects(cutoff);
    }

    private void reconcileSingleStaleUpload(AudioRecording candidate, Instant cutoff) {
        UUID recordingId = candidate.getId();
        long expectedVersion = candidate.getVersion();
        String storageKey = candidate.getStorageKey();

        if (StringUtils.hasText(candidate.getTranscript())) {
            boolean exists = objectExists(storageKey);
            AudioRecordingStatus target = exists ? AudioRecordingStatus.READY : AudioRecordingStatus.FAILED;
            Integer updated = transactions.execute(status -> repository.claimStaleWithTranscript(
                    recordingId, expectedVersion, cutoff, target, Instant.now()));
            if (updated != null && updated > 0) {
                log.info("Reconciled stale audio upload to {}: recordingId={}", target, recordingId);
            }
            return;
        }

        Integer claimed = transactions.execute(status -> repository.claimStaleIncompleteForCleanup(
                recordingId, expectedVersion, cutoff, Instant.now()));
        if (claimed == null || claimed <= 0) {
            return;
        }
        log.info("Claimed stale audio upload for cleanup (FAILED): recordingId={}", recordingId);
        if (objectExists(storageKey)) {
            deleteQuietly(storageKey);
        }
    }

    private void cleanupOrphanedS3Objects(Instant cutoff) {
        if (!isS3Configured()) return;
        var s3Cfg = properties.getStorage();
        String folderPrefix = normalizedFolderPrefix() + "/";
        try (var client = clients.createClient(
                s3Cfg.getRegion(), s3Cfg.getAccessKeyId(), s3Cfg.getSecretAccessKey(), s3Cfg.getEndpointOverride())) {
            String continuation = null;
            do {
                var page = client.listObjectsV2(ListObjectsV2Request.builder()
                        .bucket(s3Cfg.getBucketName())
                        .prefix(folderPrefix)
                        .continuationToken(continuation)
                        .build());
                for (var object : page.contents()) {
                    if (object.key() != null
                            && object.key().startsWith(folderPrefix)
                            && object.lastModified() != null
                            && object.lastModified().isBefore(cutoff)
                            && !repository.existsByStorageKey(object.key())) {
                        client.deleteObject(builder -> builder.bucket(s3Cfg.getBucketName()).key(object.key()));
                        log.info("Removed orphaned audio object key={}", object.key());
                    }
                }
                continuation = Boolean.TRUE.equals(page.isTruncated()) ? page.nextContinuationToken() : null;
            } while (continuation != null);
        } catch (Exception ex) {
            log.warn("Orphaned S3 audio cleanup failed: {}", ex.getClass().getSimpleName());
        }
    }

    public boolean isS3Configured() {
        var s3Cfg = properties.getStorage();
        return StringUtils.hasText(s3Cfg.getAccessKeyId())
                && StringUtils.hasText(s3Cfg.getSecretAccessKey())
                && StringUtils.hasText(s3Cfg.getBucketName());
    }

    private void uploadToLocalFallback(String storageKey, Path filePath) {
        try {
            Path destination = resolveLocalPath(storageKey);
            Files.createDirectories(destination.getParent());
            Files.copy(filePath, destination, StandardCopyOption.REPLACE_EXISTING);
        } catch (IOException ex) {
            throw new AudioStorageException("Không thể lưu bản ghi âm vào thư mục cục bộ", ex);
        }
    }

    private Path resolveLocalPath(String storageKey) {
        String configuredDir = properties.getStorage().getLocalFallbackDir();
        Path root = StringUtils.hasText(configuredDir)
                ? Path.of(configuredDir).toAbsolutePath().normalize()
                : Path.of(System.getProperty("java.io.tmpdir"), "scamshield-audio-store").toAbsolutePath().normalize();
        Path resolved = root.resolve(storageKey).normalize();
        if (!resolved.startsWith(root)) {
            throw new IllegalArgumentException("Đường dẫn tệp ghi âm không hợp lệ");
        }
        return resolved;
    }

    private void requireValidAudioKey(String key) {
        String folderPrefix = normalizedFolderPrefix() + "/";
        if (!StringUtils.hasText(key) || !key.startsWith(folderPrefix) || key.contains("..")
                || !key.substring(folderPrefix.length()).matches("[0-9]+/[A-Za-z0-9._-]+")) {
            throw new IllegalArgumentException("Object key bản ghi âm không hợp lệ");
        }
    }

    private String safeFileName(String name) {
        String safe = name == null ? "recording.m4a" : name.replaceAll("[\\r\\n\\\"]", "_");
        return safe.length() > 255 ? safe.substring(0, 255) : safe;
    }

    private String enforceHttps(String url) {
        return url.startsWith("http://") && !url.contains("://localhost") && !url.contains("://127.0.0.1")
                ? "https://" + url.substring("http://".length()) : url;
    }
}
