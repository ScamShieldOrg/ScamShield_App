package com.be.scamshield.serviceImpl;

import com.be.scamshield.config.AudioRecordingProperties;
import com.be.scamshield.constant.AudioRecordingStatus;
import com.be.scamshield.dto.request.AudioRecordingUploadMetadata;
import com.be.scamshield.dto.response.AudioPlaybackUrlResponse;
import com.be.scamshield.dto.response.AudioRecordingResponse;
import com.be.scamshield.dto.response.ScamCheckAiDetails;
import com.be.scamshield.entity.AudioRecording;
import com.be.scamshield.exception.AudioPayloadTooLargeException;
import com.be.scamshield.exception.AudioRecordingConflictException;
import com.be.scamshield.exception.BadRequestException;
import com.be.scamshield.exception.ResourceNotFoundException;
import com.be.scamshield.exception.UnauthorizedException;
import com.be.scamshield.external.AudioMediaInspector;
import com.be.scamshield.external.AudioRecordingStorageService;
import com.be.scamshield.external.GeminiAudioTranscriber;
import com.be.scamshield.external.ScamCheckAiClient;
import com.be.scamshield.repository.AudioRecordingRepository;
import com.be.scamshield.service.IAudioRecordingService;
import com.be.scamshield.util.VoiceAnalysisLogic;
import jakarta.persistence.OptimisticLockException;
import lombok.extern.slf4j.Slf4j;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.data.domain.PageRequest;
import org.springframework.orm.ObjectOptimisticLockingFailureException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.util.StringUtils;
import org.springframework.web.multipart.MultipartFile;
import tools.jackson.core.type.TypeReference;
import tools.jackson.databind.ObjectMapper;

import java.time.Instant;
import java.util.List;
import java.util.Locale;
import java.util.Objects;
import java.util.UUID;

@Service
@Slf4j
public class AudioRecordingServiceImpl implements IAudioRecordingService {

    private final AudioRecordingRepository repository;
    private final AudioMediaInspector mediaInspector;
    private final AudioRecordingStorageService storage;
    private final GeminiAudioTranscriber transcriber;
    private final ScamCheckAiClient aiClient;
    private final AudioRecordingProperties properties;
    private final ObjectMapper json;
    private final TransactionTemplate transactions;

    public AudioRecordingServiceImpl(
            AudioRecordingRepository repository,
            AudioMediaInspector mediaInspector,
            AudioRecordingStorageService storage,
            GeminiAudioTranscriber transcriber,
            ScamCheckAiClient aiClient,
            AudioRecordingProperties properties,
            ObjectMapper json,
            PlatformTransactionManager transactionManager
    ) {
        this.repository = repository;
        this.mediaInspector = mediaInspector;
        this.storage = storage;
        this.transcriber = transcriber;
        this.aiClient = aiClient;
        this.properties = properties;
        this.json = json;
        this.transactions = new TransactionTemplate(transactionManager);
    }

    @Override
    public AudioRecordingResponse uploadWithTranscript(
            Long userId,
            MultipartFile audio,
            String transcript,
            AudioRecordingUploadMetadata metadata
    ) {
        requireOwner(userId);
        ValidatedMetadata meta = validateMetadata(metadata);
        String validatedTranscript = validateExistingTranscript(transcript);

        try (AudioMediaInspector.InspectedAudio inspected = mediaInspector.stageAndInspect(audio)) {
            Reservation reservation = reserveOrResolveIdempotency(
                    userId, meta, inspected, validatedTranscript, false);
            if (reservation.alreadyReady() != null) {
                return toResponse(reservation.alreadyReady());
            }

            AudioRecording active = reservation.uploadingRecord();
            uploadToS3OrRelease(reservation, inspected);

            try {
                AudioRecording finalized = transactions.execute(status -> {
                    AudioRecording managed = loadOwnedUploadingRecord(active.getId(), reservation.reservedVersion());
                    managed.setTranscript(validatedTranscript);
                    managed.setStatus(AudioRecordingStatus.READY);
                    managed.setUpdatedAt(Instant.now());
                    return repository.saveAndFlush(managed);
                });
                log.info("Audio recording stored READY: recordingId={}, userId={}, sizeBytes={}, durationSec={}",
                        finalized.getId(), userId, finalized.getSizeBytes(), finalized.getDurationSeconds());
                return toResponse(finalized);
            } catch (ObjectOptimisticLockingFailureException | OptimisticLockException lockEx) {
                log.warn("Audio recording finalization lost ownership: recordingId={}", active.getId());
                throw reservationLostConflict();
            } catch (AudioRecordingConflictException conflictEx) {
                log.warn("Audio recording finalization rejected due to lost ownership: recordingId={}", active.getId());
                throw conflictEx;
            } catch (RuntimeException dbEx) {
                cleanupAfterFailure(reservation);
                log.error("PostgreSQL finalization failed after S3 upload: recordingId={}, errorType={}",
                        active.getId(), dbEx.getClass().getSimpleName());
                throw dbEx;
            }
        }
    }

    @Override
    public AudioRecordingResponse uploadAndAnalyze(
            Long userId,
            MultipartFile audio,
            AudioRecordingUploadMetadata metadata
    ) {
        requireOwner(userId);
        ValidatedMetadata meta = validateMetadata(metadata);
        long maxSttInlineBytes = properties.getMaxSttInlineBytes();
        if (audio != null && audio.getSize() > maxSttInlineBytes) {
            throw sttInlineTooLarge(maxSttInlineBytes);
        }

        try (AudioMediaInspector.InspectedAudio inspected = mediaInspector.stageAndInspect(audio)) {
            if (inspected.sizeBytes() > maxSttInlineBytes) {
                throw sttInlineTooLarge(maxSttInlineBytes);
            }
            Reservation reservation = reserveOrResolveIdempotency(
                    userId, meta, inspected, null, true);
            if (reservation.alreadyReady() != null) {
                return toResponse(reservation.alreadyReady());
            }

            AudioRecording active = reservation.uploadingRecord();
            if (!reservation.upgradingExistingReady()) {
                uploadToS3OrRelease(reservation, inspected);
            }

            GeminiAudioTranscriber.TranscriptionResult stt;
            String transcript;
            VoiceAnalysisLogic.MappedVerdict mapped;
            ScamCheckAiDetails aiDetails = null;
            double aiLatencyMs = 0.0;
            try {
                stt = transcriber.transcribe(inspected.tempFile(), inspected.canonicalMimeType());
                transcript = stt.transcript() == null ? "" : stt.transcript().trim();
                if (transcript.isEmpty()) {
                    mapped = new VoiceAnalysisLogic.MappedVerdict(
                            "UNKNOWN",
                            0.0,
                            0,
                            "Không có lời thoại",
                            "Không nhận diện được lời nói tiếng Việt trong file ghi âm.",
                            List.of()
                    );
                } else {
                    String classifierInput = VoiceAnalysisLogic.stripSpeakerLabels(transcript);
                    if (classifierInput.isBlank()) classifierInput = transcript;
                    long aiStart = System.nanoTime();
                    ScamCheckAiClient.Result aiResult = aiClient.scan(null, "MESSAGE", classifierInput, meta.forceTier2());
                    aiLatencyMs = Math.round(((System.nanoTime() - aiStart) / 1_000_000.0) * 100.0) / 100.0;
                    aiDetails = aiResult != null ? aiResult.aiDetails() : null;
                    mapped = VoiceAnalysisLogic.mapAiResult(aiResult, transcript);
                }
            } catch (RuntimeException analysisEx) {
                cleanupAfterFailure(reservation);
                throw analysisEx;
            }

            final double finalAiLatencyMs = aiLatencyMs;
            final String evidenceJson = serializeEvidence(mapped.evidence());
            final String aiDetailsJson = serializeAiDetails(aiDetails);
            final String finalTranscript = transcript;
            final VoiceAnalysisLogic.MappedVerdict finalMapped = mapped;
            final GeminiAudioTranscriber.TranscriptionResult finalStt = stt;
            try {
                AudioRecording finalized = transactions.execute(status -> {
                    AudioRecording managed = loadOwnedUploadingRecord(active.getId(), reservation.reservedVersion());
                    if (Boolean.TRUE.equals(managed.getResultErased())) throw new IllegalStateException("Analysis removed");
                    if (managed.getCallerNumber() == null && meta.callerNumber() != null) {
                        managed.setCallerNumber(meta.callerNumber());
                    }
                    if (managed.getCallDirection() == null && meta.callDirection() != null) {
                        managed.setCallDirection(meta.callDirection());
                    }
                    if (managed.getCallStartedAt() == null && meta.callStartedAt() != null) {
                        managed.setCallStartedAt(meta.callStartedAt());
                    }
                    managed.setTranscript(finalTranscript);
                    managed.setStatus(AudioRecordingStatus.READY);
                    managed.setVerdict(finalMapped.verdict());
                    managed.setRiskScore(finalMapped.riskScore());
                    managed.setTierExecuted(finalMapped.tierExecuted());
                    managed.setScamType(finalMapped.scamType());
                    managed.setSummary(finalMapped.summary());
                    managed.setEvidenceJson(evidenceJson);
                    managed.setAiDetailsJson(aiDetailsJson);
                    managed.setSttProvider(finalStt.provider());
                    managed.setSttModel(finalStt.model());
                    managed.setSttLatencyMs(finalStt.latencyMs());
                    managed.setAiLatencyMs(finalAiLatencyMs);
                    managed.setUpdatedAt(Instant.now());
                    return repository.saveAndFlush(managed);
                });
                log.info("Audio recording analyzed READY: recordingId={}, userId={}, verdict={}, tier={}, sttMs={}, aiMs={}",
                        finalized.getId(), userId, finalized.getVerdict(), finalized.getTierExecuted(),
                        finalized.getSttLatencyMs(), finalized.getAiLatencyMs());
                return toResponse(finalized);
            } catch (ObjectOptimisticLockingFailureException | OptimisticLockException lockEx) {
                log.warn("Audio analysis finalization lost ownership: recordingId={}", active.getId());
                throw reservationLostConflict();
            } catch (AudioRecordingConflictException conflictEx) {
                log.warn("Audio analysis finalization rejected due to lost ownership: recordingId={}", active.getId());
                throw conflictEx;
            } catch (RuntimeException dbEx) {
                cleanupAfterFailure(reservation);
                log.error("PostgreSQL finalization failed after audio analysis: recordingId={}, errorType={}",
                        active.getId(), dbEx.getClass().getSimpleName());
                throw dbEx;
            }
        }
    }

    @Override
    public List<AudioRecordingResponse> listMine(Long userId, int limit) {
        requireOwner(userId);
        int bounded = Math.max(1, Math.min(limit, 100));
        return repository.findByUserIdOrderByCreatedAtDesc(userId, PageRequest.of(0, bounded))
                .stream()
                .map(this::toResponse)
                .toList();
    }

    @Override
    public AudioRecordingResponse getById(Long userId, UUID recordingId) {
        requireOwner(userId);
        AudioRecording rec = repository.findByIdAndUserId(recordingId, userId)
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy bản ghi âm"));
        return toResponse(rec);
    }

    @Override
    public AudioPlaybackUrlResponse createPlaybackUrl(Long userId, UUID recordingId) {
        requireOwner(userId);
        AudioRecording rec = repository.findByIdAndUserId(recordingId, userId)
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy bản ghi âm"));
        if (rec.getStatus() != AudioRecordingStatus.READY) {
            throw new BadRequestException("Bản ghi âm chưa ở trạng thái sẵn sàng phát lại");
        }
        AudioRecordingStorageService.PlaybackUrl playback = storage.createPlaybackUrl(
                rec.getStorageKey(), rec.getOriginalFilename());
        return AudioPlaybackUrlResponse.builder()
                .recordingId(rec.getId())
                .playbackUrl(playback.url())
                .expiresInSeconds(playback.expiresInSeconds())
                .build();
    }

    @Override
    public void delete(Long userId, UUID recordingId) {
        requireOwner(userId);
        AudioRecording rec = transactions.execute(status -> {
            AudioRecording found = repository.findLockedByIdAndUserId(recordingId, userId)
                    .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy bản ghi âm"));
            if (repository.isAttachedToReport(recordingId)) {
                throw new AudioRecordingConflictException("Bản ghi âm đang được dùng làm minh chứng cho báo cáo");
            }
            repository.delete(found);
            return found;
        });
        if (rec != null) {
            storage.deleteQuietly(rec.getStorageKey());
        }
    }

    private Reservation reserveOrResolveIdempotency(
            Long userId,
            ValidatedMetadata meta,
            AudioMediaInspector.InspectedAudio inspected,
            String providedTranscript,
            boolean requireAnalysisResult
    ) {
        try {
            try {
                return transactions.execute(status -> reserveInsideTx(
                        userId, meta, inspected, providedTranscript, requireAnalysisResult));
            } catch (DataIntegrityViolationException race) {
                return transactions.execute(status -> reserveInsideTx(
                        userId, meta, inspected, providedTranscript, requireAnalysisResult));
            }
        } catch (ObjectOptimisticLockingFailureException | OptimisticLockException lockRace) {
            throw new AudioRecordingConflictException(
                    "Bản ghi âm với clientRecordingId này đang được xử lý");
        }
    }

    private Reservation reserveInsideTx(
            Long userId,
            ValidatedMetadata meta,
            AudioMediaInspector.InspectedAudio inspected,
            String providedTranscript,
            boolean requireAnalysisResult
    ) {
        var existingOpt = repository.findLockedByUserIdAndClientRecordingId(userId, meta.clientRecordingId());
        if (existingOpt.isPresent()) {
            AudioRecording existing = existingOpt.get();
            if (Boolean.TRUE.equals(existing.getResultErased()) && requireAnalysisResult) {
                throw new AudioRecordingConflictException("Kết quả phân tích đã bị xóa.");
            }
            boolean sameAudio = Objects.equals(existing.getChecksum(), inspected.sha256Checksum());
            boolean sameTranscript = providedTranscript == null
                    || Objects.equals(existing.getTranscript(), providedTranscript);

            if (!sameAudio || (existing.getStatus() == AudioRecordingStatus.READY && !sameTranscript)) {
                throw new AudioRecordingConflictException(
                        "clientRecordingId đã tồn tại với nội dung khác; hãy dùng mã mới cho cuộc gọi khác");
            }
            if (existing.getStatus() == AudioRecordingStatus.READY) {
                if (!requireAnalysisResult || StringUtils.hasText(existing.getVerdict())) {
                    return Reservation.alreadyReady(existing);
                }
                existing.setStatus(AudioRecordingStatus.UPLOADING);
                existing.setUpdatedAt(Instant.now());
                AudioRecording upgraded = repository.saveAndFlush(existing);
                return Reservation.uploading(upgraded, upgraded.getVersion(), true);
            }
            if (existing.getStatus() == AudioRecordingStatus.UPLOADING) {
                throw new AudioRecordingConflictException(
                        "Bản ghi âm với clientRecordingId này đang được xử lý");
            }

            // Retry path for FAILED: allocate a distinct object key so stale reconciliation deletes cannot touch this attempt.
            String retryKey = storage.buildRetryStorageKey(userId, existing.getId(), inspected.canonicalExtension());
            existing.setStorageKey(retryKey);
            existing.setTranscript(null);
            existing.setVerdict(null);
            existing.setRiskScore(null);
            existing.setTierExecuted(null);
            existing.setScamType(null);
            existing.setSummary(null);
            existing.setEvidenceJson(null);
            existing.setAiDetailsJson(null);
            existing.setSttProvider(null);
            existing.setSttModel(null);
            existing.setSttLatencyMs(null);
            existing.setAiLatencyMs(null);
            existing.setOriginalFilename(inspected.originalFilename());
            existing.setMimeType(inspected.canonicalMimeType());
            existing.setSizeBytes(inspected.sizeBytes());
            existing.setDurationSeconds(inspected.durationSeconds());
            existing.setChecksum(inspected.sha256Checksum());
            existing.setCallerNumber(meta.callerNumber());
            existing.setCallDirection(meta.callDirection());
            existing.setCallStartedAt(meta.callStartedAt());
            existing.setStatus(AudioRecordingStatus.UPLOADING);
            existing.setUpdatedAt(Instant.now());
            AudioRecording retried = repository.saveAndFlush(existing);
            return Reservation.uploading(retried, retried.getVersion(), false);
        }

        UUID id = UUID.randomUUID();
        String storageKey = storage.buildSystemStorageKey(userId, id, inspected.canonicalExtension());
        Instant now = Instant.now();
        AudioRecording created = AudioRecording.builder()
                .id(id)
                .userId(userId)
                .clientRecordingId(meta.clientRecordingId())
                .storageKey(storageKey)
                .originalFilename(inspected.originalFilename())
                .mimeType(inspected.canonicalMimeType())
                .sizeBytes(inspected.sizeBytes())
                .durationSeconds(inspected.durationSeconds())
                .transcript(null)
                .callerNumber(meta.callerNumber())
                .callDirection(meta.callDirection())
                .callStartedAt(meta.callStartedAt())
                .checksum(inspected.sha256Checksum())
                .status(AudioRecordingStatus.UPLOADING)
                .createdAt(now)
                .updatedAt(now)
                .build();
        AudioRecording saved = repository.saveAndFlush(created);
        return Reservation.uploading(saved, saved.getVersion(), false);
    }

    private AudioRecording loadOwnedUploadingRecord(UUID id, long expectedVersion) {
        AudioRecording managed = repository.findLockedById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy bản ghi âm"));
        if (managed.getStatus() != AudioRecordingStatus.UPLOADING
                || managed.getVersion() != expectedVersion) {
            throw reservationLostConflict();
        }
        return managed;
    }

    private AudioRecordingConflictException reservationLostConflict() {
        return new AudioRecordingConflictException(
                "Phiên xử lý bản ghi âm đã hết hạn hoặc bị thay đổi bởi tiến trình khác; vui lòng thử lại");
    }

    private AudioPayloadTooLargeException sttInlineTooLarge(long maxSttInlineBytes) {
        return new AudioPayloadTooLargeException(
                "Tệp âm thanh vượt quá giới hạn phân tích lời thoại trực tiếp (" + maxSttInlineBytes + " bytes)");
    }

    private void uploadToS3OrRelease(Reservation reservation, AudioMediaInspector.InspectedAudio inspected) {
        AudioRecording active = reservation.uploadingRecord();
        try {
            storage.uploadFile(
                    active.getStorageKey(),
                    inspected.tempFile(),
                    inspected.canonicalMimeType(),
                    inspected.sha256Checksum()
            );
        } catch (RuntimeException ex) {
            releaseReservationQuietly(active.getId(), reservation.reservedVersion(), reservation.upgradingExistingReady());
            throw ex;
        }
    }

    private void cleanupAfterFailure(Reservation reservation) {
        AudioRecording active = reservation.uploadingRecord();
        ReleaseOutcome outcome = releaseReservationQuietly(
                active.getId(),
                reservation.reservedVersion(),
                reservation.upgradingExistingReady()
        );
        if (!reservation.upgradingExistingReady() && outcome != ReleaseOutcome.OWNERSHIP_LOST) {
            storage.deleteQuietly(active.getStorageKey());
        }
    }

    private ReleaseOutcome releaseReservationQuietly(UUID id, long expectedVersion, boolean restoreReady) {
        try {
            AudioRecordingStatus target = restoreReady ? AudioRecordingStatus.READY : AudioRecordingStatus.FAILED;
            ReleaseOutcome result = transactions.execute(status -> {
                int updated = repository.transitionFromUploadingIfOwned(id, expectedVersion, target, Instant.now());
                if (updated > 0) {
                    return ReleaseOutcome.RELEASED;
                }
                return repository.existsById(id)
                        ? ReleaseOutcome.OWNERSHIP_LOST
                        : ReleaseOutcome.MISSING_OR_DB_ERROR;
            });
            return result == null ? ReleaseOutcome.MISSING_OR_DB_ERROR : result;
        } catch (Exception ex) {
            log.warn("Could not release audio recording reservation (restoreReady={}): recordingId={}",
                    restoreReady, id);
            return ReleaseOutcome.MISSING_OR_DB_ERROR;
        }
    }

    private void requireOwner(Long userId) {
        if (userId == null) {
            throw new UnauthorizedException("Vui lòng đăng nhập để sử dụng tính năng bản ghi âm cuộc gọi");
        }
    }

    private ValidatedMetadata validateMetadata(AudioRecordingUploadMetadata metadata) {
        if (metadata == null || !StringUtils.hasText(metadata.getClientRecordingId())) {
            throw new BadRequestException("clientRecordingId là bắt buộc");
        }
        String clientId = metadata.getClientRecordingId().trim();
        if (clientId.length() > 128) {
            throw new BadRequestException("clientRecordingId không được vượt quá 128 ký tự");
        }
        String caller = StringUtils.hasText(metadata.getCallerNumber())
                ? metadata.getCallerNumber().trim()
                : null;
        if (caller != null && caller.length() > 32) {
            throw new BadRequestException("callerNumber không được vượt quá 32 ký tự");
        }
        String dir = null;
        if (StringUtils.hasText(metadata.getCallDirection())) {
            String upper = metadata.getCallDirection().trim().toUpperCase(Locale.ROOT);
            if ("INCOMING".equals(upper) || "OUTGOING".equals(upper)) {
                dir = upper;
            }
        }
        return new ValidatedMetadata(clientId, caller, dir, metadata.getCallStartedAt(),
                Boolean.TRUE.equals(metadata.getForceTier2()));
    }

    private String validateExistingTranscript(String transcript) {
        if (transcript == null || transcript.trim().isEmpty()) {
            throw new BadRequestException("Lời thoại (transcript) không được để trống");
        }
        if (transcript.length() > properties.getMaxTranscriptChars()) {
            throw new BadRequestException("Lời thoại vượt quá giới hạn độ dài cho phép");
        }
        return transcript;
    }

    private String serializeEvidence(List<String> evidence) {
        if (evidence == null || evidence.isEmpty()) return "[]";
        try {
            return json.writeValueAsString(evidence);
        } catch (Exception ex) {
            return "[]";
        }
    }

    private List<String> parseEvidence(String raw) {
        if (!StringUtils.hasText(raw)) return List.of();
        try {
            return json.readValue(raw, new TypeReference<List<String>>() { });
        } catch (Exception ex) {
            return List.of();
        }
    }

    private String serializeAiDetails(ScamCheckAiDetails aiDetails) {
        if (aiDetails == null) return null;
        try {
            return json.writeValueAsString(aiDetails);
        } catch (Exception ex) {
            log.warn("Could not serialize audio aiDetails: errorType={}", ex.getClass().getSimpleName());
            return null;
        }
    }

    private ScamCheckAiDetails parseAiDetails(String raw) {
        if (!StringUtils.hasText(raw)) return null;
        try {
            return json.readValue(raw, ScamCheckAiDetails.class);
        } catch (Exception ex) {
            log.warn("Could not parse persisted audio aiDetails: errorType={}", ex.getClass().getSimpleName());
            return null;
        }
    }

    private AudioRecordingResponse toResponse(AudioRecording rec) {
        return AudioRecordingResponse.builder()
                .recordingId(rec.getId())
                .clientRecordingId(rec.getClientRecordingId())
                .status(rec.getStatus())
                .originalFilename(rec.getOriginalFilename())
                .mimeType(rec.getMimeType())
                .sizeBytes(rec.getSizeBytes())
                .durationSeconds(rec.getDurationSeconds())
                .callerNumber(rec.getCallerNumber())
                .callDirection(rec.getCallDirection())
                .callStartedAt(rec.getCallStartedAt())
                .checksum(rec.getChecksum())
                .transcript(rec.getTranscript())
                .verdict(rec.getVerdict())
                .riskScore(rec.getRiskScore())
                .tierExecuted(rec.getTierExecuted())
                .scamType(rec.getScamType())
                .summary(rec.getSummary())
                .evidence(parseEvidence(rec.getEvidenceJson()))
                .aiDetails(parseAiDetails(rec.getAiDetailsJson()))
                .sttProvider(rec.getSttProvider())
                .sttModel(rec.getSttModel())
                .sttLatencyMs(rec.getSttLatencyMs())
                .aiLatencyMs(rec.getAiLatencyMs())
                .createdAt(rec.getCreatedAt())
                .updatedAt(rec.getUpdatedAt())
                .build();
    }

    private record ValidatedMetadata(
            String clientRecordingId,
            String callerNumber,
            String callDirection,
            Instant callStartedAt,
            boolean forceTier2
    ) { }

    private enum ReleaseOutcome {
        RELEASED,
        OWNERSHIP_LOST,
        MISSING_OR_DB_ERROR
    }

    private record Reservation(
            AudioRecording uploadingRecord,
            AudioRecording alreadyReady,
            long reservedVersion,
            boolean upgradingExistingReady
    ) {
        static Reservation uploading(AudioRecording rec, long reservedVersion, boolean upgradingExistingReady) {
            return new Reservation(rec, null, reservedVersion, upgradingExistingReady);
        }

        static Reservation alreadyReady(AudioRecording rec) {
            return new Reservation(null, rec, -1L, false);
        }
    }
}
