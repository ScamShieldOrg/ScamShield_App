package com.be.scamshield.serviceImpl;

import com.be.scamshield.config.AudioRecordingProperties;
import com.be.scamshield.constant.AudioRecordingStatus;
import com.be.scamshield.dto.request.AudioRecordingUploadMetadata;
import com.be.scamshield.dto.response.AudioPlaybackUrlResponse;
import com.be.scamshield.dto.response.AudioRecordingResponse;
import com.be.scamshield.entity.AudioRecording;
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
import lombok.extern.slf4j.Slf4j;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.data.domain.PageRequest;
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
            uploadToS3OrMarkFailed(active, inspected);

            try {
                AudioRecording finalized = transactions.execute(status -> {
                    AudioRecording managed = repository.findById(active.getId())
                            .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy bản ghi âm"));
                    managed.setTranscript(validatedTranscript);
                    managed.setStatus(AudioRecordingStatus.READY);
                    managed.setUpdatedAt(Instant.now());
                    return repository.saveAndFlush(managed);
                });
                log.info("Audio recording stored READY: recordingId={}, userId={}, sizeBytes={}, durationSec={}",
                        finalized.getId(), userId, finalized.getSizeBytes(), finalized.getDurationSeconds());
                return toResponse(finalized);
            } catch (RuntimeException dbEx) {
                storage.deleteQuietly(active.getStorageKey());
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

        try (AudioMediaInspector.InspectedAudio inspected = mediaInspector.stageAndInspect(audio)) {
            Reservation reservation = reserveOrResolveIdempotency(
                    userId, meta, inspected, null, true);
            if (reservation.alreadyReady() != null) {
                return toResponse(reservation.alreadyReady());
            }

            AudioRecording active = reservation.uploadingRecord();
            uploadToS3OrMarkFailed(active, inspected);

            GeminiAudioTranscriber.TranscriptionResult stt;
            try {
                stt = transcriber.transcribe(inspected.tempFile(), inspected.canonicalMimeType());
            } catch (RuntimeException sttEx) {
                storage.deleteQuietly(active.getStorageKey());
                markFailedQuietly(active.getId());
                throw sttEx;
            }

            String transcript = stt.transcript() == null ? "" : stt.transcript().trim();
            VoiceAnalysisLogic.MappedVerdict mapped;
            double aiLatencyMs = 0.0;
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
                mapped = VoiceAnalysisLogic.mapAiResult(aiResult, transcript);
            }

            final double finalAiLatencyMs = aiLatencyMs;
            final String evidenceJson = serializeEvidence(mapped.evidence());
            try {
                AudioRecording finalized = transactions.execute(status -> {
                    AudioRecording managed = repository.findById(active.getId())
                            .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy bản ghi âm"));
                    managed.setTranscript(transcript);
                    managed.setStatus(AudioRecordingStatus.READY);
                    managed.setVerdict(mapped.verdict());
                    managed.setRiskScore(mapped.riskScore());
                    managed.setTierExecuted(mapped.tierExecuted());
                    managed.setScamType(mapped.scamType());
                    managed.setSummary(mapped.summary());
                    managed.setEvidenceJson(evidenceJson);
                    managed.setSttProvider(stt.provider());
                    managed.setSttModel(stt.model());
                    managed.setSttLatencyMs(stt.latencyMs());
                    managed.setAiLatencyMs(finalAiLatencyMs);
                    managed.setUpdatedAt(Instant.now());
                    return repository.saveAndFlush(managed);
                });
                log.info("Audio recording analyzed READY: recordingId={}, userId={}, verdict={}, tier={}, sttMs={}, aiMs={}",
                        finalized.getId(), userId, finalized.getVerdict(), finalized.getTierExecuted(),
                        finalized.getSttLatencyMs(), finalized.getAiLatencyMs());
                return toResponse(finalized);
            } catch (RuntimeException dbEx) {
                storage.deleteQuietly(active.getStorageKey());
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
            AudioRecording found = repository.findByIdAndUserId(recordingId, userId)
                    .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy bản ghi âm"));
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
            return transactions.execute(status -> reserveInsideTx(
                    userId, meta, inspected, providedTranscript, requireAnalysisResult));
        } catch (DataIntegrityViolationException race) {
            return transactions.execute(status -> reserveInsideTx(
                    userId, meta, inspected, providedTranscript, requireAnalysisResult));
        }
    }

    private Reservation reserveInsideTx(
            Long userId,
            ValidatedMetadata meta,
            AudioMediaInspector.InspectedAudio inspected,
            String providedTranscript,
            boolean requireAnalysisResult
    ) {
        var existingOpt = repository.findByUserIdAndClientRecordingId(userId, meta.clientRecordingId());
        if (existingOpt.isPresent()) {
            AudioRecording existing = existingOpt.get();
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
            }
            if (existing.getStatus() == AudioRecordingStatus.UPLOADING) {
                throw new AudioRecordingConflictException(
                        "Bản ghi âm với clientRecordingId này đang được xử lý");
            }

            // Retry path for FAILED (or upgrading storage-only READY record via analyze)
            String key = StringUtils.hasText(existing.getStorageKey())
                    ? existing.getStorageKey()
                    : storage.buildSystemStorageKey(userId, existing.getId(), inspected.canonicalExtension());
            existing.setStorageKey(key);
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
            return Reservation.uploading(repository.saveAndFlush(existing));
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
        return Reservation.uploading(repository.saveAndFlush(created));
    }

    private void uploadToS3OrMarkFailed(AudioRecording active, AudioMediaInspector.InspectedAudio inspected) {
        try {
            storage.uploadFile(
                    active.getStorageKey(),
                    inspected.tempFile(),
                    inspected.canonicalMimeType(),
                    inspected.sha256Checksum()
            );
        } catch (RuntimeException ex) {
            markFailedQuietly(active.getId());
            throw ex;
        }
    }

    private void markFailedQuietly(UUID id) {
        try {
            transactions.executeWithoutResult(status -> repository.findById(id).ifPresent(rec -> {
                if (rec.getStatus() == AudioRecordingStatus.UPLOADING) {
                    rec.setStatus(AudioRecordingStatus.FAILED);
                    rec.setUpdatedAt(Instant.now());
                    repository.saveAndFlush(rec);
                }
            }));
        } catch (Exception ex) {
            log.warn("Could not mark audio recording FAILED: recordingId={}", id);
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

    private record Reservation(AudioRecording uploadingRecord, AudioRecording alreadyReady) {
        static Reservation uploading(AudioRecording rec) {
            return new Reservation(rec, null);
        }

        static Reservation alreadyReady(AudioRecording rec) {
            return new Reservation(null, rec);
        }
    }
}
