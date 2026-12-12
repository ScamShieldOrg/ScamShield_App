package com.be.scamshield.serviceImpl;

import com.be.scamshield.config.AudioRecordingProperties;
import com.be.scamshield.constant.AudioRecordingStatus;
import com.be.scamshield.dto.request.AudioRecordingUploadMetadata;
import com.be.scamshield.dto.response.ScamCheckAiDetails;
import com.be.scamshield.entity.AudioRecording;
import com.be.scamshield.exception.AudioPayloadTooLargeException;
import com.be.scamshield.exception.AudioRecordingConflictException;
import com.be.scamshield.exception.AudioStorageException;
import com.be.scamshield.exception.AudioTranscriptionException;
import com.be.scamshield.exception.ResourceNotFoundException;
import com.be.scamshield.external.AudioMediaInspector;
import com.be.scamshield.external.AudioRecordingStorageService;
import com.be.scamshield.external.GeminiAudioTranscriber;
import com.be.scamshield.external.ScamCheckAiClient;
import com.be.scamshield.repository.AudioRecordingRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.TransactionStatus;
import org.springframework.transaction.support.SimpleTransactionStatus;
import tools.jackson.databind.ObjectMapper;

import java.math.BigDecimal;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Instant;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import java.util.concurrent.atomic.AtomicInteger;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyBoolean;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

class AudioRecordingServiceImplTest {

    private AudioRecordingRepository repository;
    private AudioMediaInspector mediaInspector;
    private AudioRecordingStorageService storage;
    private GeminiAudioTranscriber transcriber;
    private ScamCheckAiClient aiClient;
    private AudioRecordingServiceImpl service;

    private final Map<UUID, AudioRecording> store = new HashMap<>();

    @BeforeEach
    void setUp() {
        store.clear();
        repository = mock(AudioRecordingRepository.class);
        mediaInspector = mock(AudioMediaInspector.class);
        storage = mock(AudioRecordingStorageService.class);
        transcriber = mock(GeminiAudioTranscriber.class);
        aiClient = mock(ScamCheckAiClient.class);

        AtomicInteger retrySeq = new AtomicInteger();
        when(storage.buildSystemStorageKey(any(), any(), any())).thenAnswer(inv ->
                "audio/" + inv.getArgument(0) + "/" + inv.getArgument(1) + "." + inv.getArgument(2));
        when(storage.buildRetryStorageKey(any(), any(), any())).thenAnswer(inv ->
                "audio/" + inv.getArgument(0) + "/" + inv.getArgument(1) + "-r" + retrySeq.incrementAndGet()
                        + "." + inv.getArgument(2));
        when(repository.saveAndFlush(any(AudioRecording.class))).thenAnswer(inv -> persistToStore(inv.getArgument(0)));
        when(repository.findById(any(UUID.class))).thenAnswer(inv ->
                Optional.ofNullable(store.get(inv.getArgument(0))).map(AudioRecordingServiceImplTest::copyOf));
        when(repository.findLockedById(any(UUID.class))).thenAnswer(inv ->
                Optional.ofNullable(store.get(inv.getArgument(0))).map(AudioRecordingServiceImplTest::copyOf));
        when(repository.findByIdAndUserId(any(UUID.class), any(Long.class))).thenAnswer(inv -> {
            AudioRecording rec = store.get(inv.getArgument(0));
            return rec != null && rec.getUserId().equals(inv.getArgument(1))
                    ? Optional.of(copyOf(rec))
                    : Optional.empty();
        });
        when(repository.findByUserIdAndClientRecordingId(any(Long.class), anyString())).thenAnswer(inv ->
                store.values().stream()
                        .filter(r -> r.getUserId().equals(inv.getArgument(0))
                                && r.getClientRecordingId().equals(inv.getArgument(1)))
                        .findFirst()
                        .map(AudioRecordingServiceImplTest::copyOf));
        when(repository.findLockedByUserIdAndClientRecordingId(any(Long.class), anyString())).thenAnswer(inv ->
                store.values().stream()
                        .filter(r -> r.getUserId().equals(inv.getArgument(0))
                                && r.getClientRecordingId().equals(inv.getArgument(1)))
                        .findFirst()
                        .map(AudioRecordingServiceImplTest::copyOf));
        when(repository.existsById(any(UUID.class))).thenAnswer(inv -> store.containsKey(inv.getArgument(0)));
        when(repository.transitionFromUploadingIfOwned(any(UUID.class), anyLong(), any(AudioRecordingStatus.class), any(Instant.class)))
                .thenAnswer(inv -> {
                    UUID id = inv.getArgument(0);
                    long expectedVersion = inv.getArgument(1);
                    AudioRecordingStatus target = inv.getArgument(2);
                    Instant now = inv.getArgument(3);
                    AudioRecording current = store.get(id);
                    if (current == null || current.getStatus() != AudioRecordingStatus.UPLOADING
                            || current.getVersion() != expectedVersion) {
                        return 0;
                    }
                    current.setStatus(target);
                    current.setUpdatedAt(now);
                    current.setVersion(current.getVersion() + 1L);
                    return 1;
                });

        PlatformTransactionManager txManager = new PlatformTransactionManager() {
            @Override
            public TransactionStatus getTransaction(TransactionDefinition definition) {
                return new SimpleTransactionStatus();
            }

            @Override
            public void commit(TransactionStatus status) { }

            @Override
            public void rollback(TransactionStatus status) { }
        };

        service = new AudioRecordingServiceImpl(
                repository,
                mediaInspector,
                storage,
                transcriber,
                aiClient,
                new AudioRecordingProperties(),
                new ObjectMapper(),
                txManager
        );
    }

    @Test
    void uploadWithTranscriptPersistsVerbatimVietnameseTextWithoutCallingSttOrAi() throws Exception {
        Path tmp = Files.createTempFile("a1-", ".m4a");
        when(mediaInspector.stageAndInspect(any())).thenReturn(new AudioMediaInspector.InspectedAudio(
                tmp, "call.m4a", "m4a", "audio/mp4", 120_000L, 300, "sha256-aaa"));

        String transcript = "A: Xin chào anh.\nB: Có việc gì không anh?\nA: Kiểm tra dấu tiếng Việt đẫm đà.";
        var meta = AudioRecordingUploadMetadata.builder()
                .clientRecordingId("client-req-1")
                .callerNumber("0947979716")
                .callDirection("INCOMING")
                .callStartedAt(Instant.parse("2026-12-11T07:00:00Z"))
                .build();

        var response = service.uploadWithTranscript(
                10L, new MockMultipartFile("audio", "call.m4a", "audio/mp4", new byte[]{1}), transcript, meta);

        assertThat(response.getStatus()).isEqualTo(AudioRecordingStatus.READY);
        assertThat(response.getRecordingId()).isNotNull();
        assertThat(response.getTranscript()).isEqualTo(transcript);
        verify(storage, times(1)).uploadFile(anyString(), eq(tmp), eq("audio/mp4"), eq("sha256-aaa"));
        verifyNoInteractions(transcriber, aiClient);
    }

    @Test
    void twoCallsFromSamePhoneNumberCreateTwoIndependentRecordsAndKeys() throws Exception {
        Path tmp1 = Files.createTempFile("c5-", ".m4a");
        Path tmp2 = Files.createTempFile("c7-", ".m4a");
        when(mediaInspector.stageAndInspect(any()))
                .thenReturn(new AudioMediaInspector.InspectedAudio(tmp1, "c1.m4a", "m4a", "audio/mp4", 50_000L, 300, "sha-5min"))
                .thenReturn(new AudioMediaInspector.InspectedAudio(tmp2, "c2.m4a", "m4a", "audio/mp4", 70_000L, 420, "sha-7min"));

        var call1 = service.uploadWithTranscript(10L,
                new MockMultipartFile("audio", "c1.m4a", "audio/mp4", new byte[]{1}),
                "A: Cuộc gọi 5 phút",
                AudioRecordingUploadMetadata.builder()
                        .clientRecordingId("call-5m")
                        .callerNumber("0947979716")
                        .callStartedAt(Instant.parse("2026-12-11T07:00:00Z"))
                        .build());

        var call2 = service.uploadWithTranscript(10L,
                new MockMultipartFile("audio", "c2.m4a", "audio/mp4", new byte[]{2}),
                "A: Cuộc gọi 7 phút",
                AudioRecordingUploadMetadata.builder()
                        .clientRecordingId("call-7m")
                        .callerNumber("0947979716")
                        .callStartedAt(Instant.parse("2026-12-11T07:07:00Z"))
                        .build());

        assertThat(call1.getRecordingId()).isNotEqualTo(call2.getRecordingId());
        assertThat(store).hasSize(2);
        assertThat(store.get(call1.getRecordingId()).getStorageKey())
                .isNotEqualTo(store.get(call2.getRecordingId()).getStorageKey());
    }

    @Test
    void retryAfterLostResponseIsIdempotentAndDifferentContentReturnsConflict() throws Exception {
        Path tmp1 = Files.createTempFile("r1-", ".m4a");
        Path tmp2 = Files.createTempFile("r2-", ".m4a");
        Path tmp3 = Files.createTempFile("r3-", ".m4a");
        when(mediaInspector.stageAndInspect(any()))
                .thenReturn(new AudioMediaInspector.InspectedAudio(tmp1, "c.m4a", "m4a", "audio/mp4", 1000L, 15, "same-sha"))
                .thenReturn(new AudioMediaInspector.InspectedAudio(tmp2, "c.m4a", "m4a", "audio/mp4", 1000L, 15, "same-sha"))
                .thenReturn(new AudioMediaInspector.InspectedAudio(tmp3, "c.m4a", "m4a", "audio/mp4", 2000L, 20, "different-sha"));

        var meta = AudioRecordingUploadMetadata.builder().clientRecordingId("idem-1").build();
        var file = new MockMultipartFile("audio", "c.m4a", "audio/mp4", new byte[]{1});

        var first = service.uploadWithTranscript(10L, file, "A: Xin chào", meta);
        var retry = service.uploadWithTranscript(10L, file, "A: Xin chào", meta);

        assertThat(retry.getRecordingId()).isEqualTo(first.getRecordingId());
        verify(storage, times(1)).uploadFile(anyString(), any(), anyString(), anyString());

        assertThatThrownBy(() -> service.uploadWithTranscript(10L, file, "A: Nội dung khác", meta))
                .isInstanceOf(AudioRecordingConflictException.class);
    }

    @Test
    void s3FailureMarksRecordFailedAndAllowsRetryWithSameId() throws Exception {
        Path tmp1 = Files.createTempFile("f1-", ".m4a");
        Path tmp2 = Files.createTempFile("f2-", ".m4a");
        when(mediaInspector.stageAndInspect(any()))
                .thenReturn(new AudioMediaInspector.InspectedAudio(tmp1, "c.m4a", "m4a", "audio/mp4", 1000L, 15, "sha-retry"))
                .thenReturn(new AudioMediaInspector.InspectedAudio(tmp2, "c.m4a", "m4a", "audio/mp4", 1000L, 15, "sha-retry"));

        doThrow(new AudioStorageException("S3 timeout")).doNothing()
                .when(storage).uploadFile(anyString(), any(), anyString(), anyString());

        var meta = AudioRecordingUploadMetadata.builder().clientRecordingId("retry-key").build();
        var file = new MockMultipartFile("audio", "c.m4a", "audio/mp4", new byte[]{1});

        assertThatThrownBy(() -> service.uploadWithTranscript(10L, file, "A: Alo", meta))
                .isInstanceOf(AudioStorageException.class);
        assertThat(store.values()).singleElement()
                .extracting(AudioRecording::getStatus)
                .isEqualTo(AudioRecordingStatus.FAILED);

        var retried = service.uploadWithTranscript(10L, file, "A: Alo", meta);
        assertThat(retried.getStatus()).isEqualTo(AudioRecordingStatus.READY);
        assertThat(store).hasSize(1);
    }

    @Test
    void postgresFailureAfterS3UploadAttemptsS3CleanupReleasesReservationAndAllowsImmediateRetry() throws Exception {
        Path tmp1 = Files.createTempFile("db-fail-1-", ".m4a");
        Path tmp2 = Files.createTempFile("db-fail-2-", ".m4a");
        when(mediaInspector.stageAndInspect(any()))
                .thenReturn(new AudioMediaInspector.InspectedAudio(tmp1, "c.m4a", "m4a", "audio/mp4", 1000L, 15, "sha-db-fail"))
                .thenReturn(new AudioMediaInspector.InspectedAudio(tmp2, "c.m4a", "m4a", "audio/mp4", 1000L, 15, "sha-db-fail"));

        AtomicInteger readyAttempts = new AtomicInteger();
        when(repository.saveAndFlush(any(AudioRecording.class))).thenAnswer(inv -> {
            AudioRecording rec = inv.getArgument(0);
            if (rec.getStatus() == AudioRecordingStatus.READY && readyAttempts.incrementAndGet() == 1) {
                throw new RuntimeException("DB connection dropped");
            }
            return persistToStore(rec);
        });

        var file = new MockMultipartFile("audio", "c.m4a", "audio/mp4", new byte[]{1});
        var meta = AudioRecordingUploadMetadata.builder().clientRecordingId("db-fail-id").build();

        assertThatThrownBy(() -> service.uploadWithTranscript(10L, file, "A: Alo", meta))
                .isInstanceOf(RuntimeException.class);

        verify(storage, times(1)).deleteQuietly(anyString());
        assertThat(store.values()).singleElement()
                .extracting(AudioRecording::getStatus)
                .isEqualTo(AudioRecordingStatus.FAILED);

        // Immediate retry succeeds instead of returning 409 Conflict
        var retried = service.uploadWithTranscript(10L, file, "A: Alo", meta);
        assertThat(retried.getStatus()).isEqualTo(AudioRecordingStatus.READY);
    }

    @Test
    void enforcesStrictOwnerIsolationForReadAndPlaybackUrl() throws Exception {
        Path tmp = Files.createTempFile("own-", ".m4a");
        when(mediaInspector.stageAndInspect(any())).thenReturn(new AudioMediaInspector.InspectedAudio(
                tmp, "c.m4a", "m4a", "audio/mp4", 1000L, 15, "sha-owner"));
        when(storage.createPlaybackUrl(anyString(), anyString()))
                .thenReturn(new AudioRecordingStorageService.PlaybackUrl("https://s3.example/signed", 900));

        var created = service.uploadWithTranscript(
                10L,
                new MockMultipartFile("audio", "c.m4a", "audio/mp4", new byte[]{1}),
                "A: Riêng tư",
                AudioRecordingUploadMetadata.builder().clientRecordingId("owner-1").build()
        );

        assertThat(service.getById(10L, created.getRecordingId()).getTranscript()).isEqualTo("A: Riêng tư");
        assertThat(service.createPlaybackUrl(10L, created.getRecordingId()).getPlaybackUrl())
                .isEqualTo("https://s3.example/signed");

        assertThatThrownBy(() -> service.getById(99L, created.getRecordingId()))
                .isInstanceOf(ResourceNotFoundException.class);
        assertThatThrownBy(() -> service.createPlaybackUrl(99L, created.getRecordingId()))
                .isInstanceOf(ResourceNotFoundException.class);
        verify(storage, times(1)).createPlaybackUrl(anyString(), anyString());
    }

    @Test
    void uploadAndAnalyzeRunsGeminiSttStripsSpeakerLabelsCallsAiPipelineAndStoresReadyRecord() throws Exception {
        Path tmp = Files.createTempFile("an-", ".m4a");
        when(mediaInspector.stageAndInspect(any())).thenReturn(new AudioMediaInspector.InspectedAudio(
                tmp, "scam.m4a", "m4a", "audio/mp4", 134_000L, 16, "sha-scam"));
        when(transcriber.transcribe(eq(tmp), eq("audio/mp4"))).thenReturn(
                new GeminiAudioTranscriber.TranscriptionResult(
                        "A: Tôi là công an Thủ Đức, đọc mã OTP ngay.\nB: Không được đâu.",
                        "gemini", "gemini-3-flash-preview", "audio/mp4", 4120.5));
        when(aiClient.scan(eq(null), eq("MESSAGE"), anyString(), anyBoolean())).thenReturn(
                new ScamCheckAiClient.Result(
                        "SCAM_RISK", "LLM", BigDecimal.valueOf(0.96),
                        "Giả danh công an yêu cầu đọc mã OTP.", "Cúp máy ngay.", null, "SC-99",
                        new ScamCheckAiDetails("SC-99", "2026-12-11T00:00:00Z", 2,
                                new ScamCheckAiDetails.AiVerdict("SCAM_RISK", BigDecimal.valueOf(96), "Giả mạo công an", BigDecimal.valueOf(0.96), "Giả danh công an."),
                                null, List.of(), null)
                )
        );

        var res = service.uploadAndAnalyze(
                10L,
                new MockMultipartFile("audio", "scam.m4a", "audio/mp4", new byte[]{1}),
                AudioRecordingUploadMetadata.builder()
                        .clientRecordingId("analyze-1")
                        .callerNumber("0947979716")
                        .callDirection("INCOMING")
                        .build()
        );

        ArgumentCaptor<String> aiContentCaptor = ArgumentCaptor.forClass(String.class);
        verify(aiClient).scan(eq(null), eq("MESSAGE"), aiContentCaptor.capture(), eq(false));
        assertThat(aiContentCaptor.getValue()).doesNotContain("A:").doesNotContain("B:").contains("công an");

        assertThat(res.getStatus()).isEqualTo(AudioRecordingStatus.READY);
        assertThat(res.getVerdict()).isEqualTo("SCAM_RISK");
        assertThat(res.getTierExecuted()).isEqualTo(2);
        assertThat(res.getTranscript()).startsWith("A: Tôi là công an");
        assertThat(res.getEvidence()).contains("công an", "mã otp");
    }

    @Test
    void uploadAndAnalyzeRejectsOversizedAudioBeforeReservationOrS3UploadWhileUploadWithTranscriptAcceptsUpTo100Mb() throws Exception {
        Path tmp1 = Files.createTempFile("large-an-", ".wav");
        Path tmp2 = Files.createTempFile("large-up-", ".wav");
        when(mediaInspector.stageAndInspect(any()))
                .thenReturn(new AudioMediaInspector.InspectedAudio(tmp1, "big.wav", "wav", "audio/wav", 20_000_000L, 600, "sha-20mb"))
                .thenReturn(new AudioMediaInspector.InspectedAudio(tmp2, "big.wav", "wav", "audio/wav", 20_000_000L, 600, "sha-20mb"));

        var file = new MockMultipartFile("audio", "big.wav", "audio/wav", new byte[]{1});
        var meta = AudioRecordingUploadMetadata.builder().clientRecordingId("big-20mb").build();

        assertThatThrownBy(() -> service.uploadAndAnalyze(10L, file, meta))
                .isInstanceOf(AudioPayloadTooLargeException.class);
        assertThat(store).isEmpty();
        verifyNoInteractions(storage, transcriber, aiClient);

        // Storage-only upload still accepts files up to 100 MB
        var stored = service.uploadWithTranscript(10L, file, "A: Nội dung dài", meta);
        assertThat(stored.getStatus()).isEqualTo(AudioRecordingStatus.READY);
        verify(storage, times(1)).uploadFile(anyString(), eq(tmp2), eq("audio/wav"), eq("sha-20mb"));
    }

    @Test
    void failedAnalysisUpgradePreservesExistingReadyRecordingAndS3Object() throws Exception {
        Path tmp1 = Files.createTempFile("upg-1-", ".m4a");
        Path tmp2 = Files.createTempFile("upg-2-", ".m4a");
        Path tmp3 = Files.createTempFile("upg-3-", ".m4a");
        when(mediaInspector.stageAndInspect(any()))
                .thenReturn(new AudioMediaInspector.InspectedAudio(tmp1, "call.m4a", "m4a", "audio/mp4", 10_000L, 30, "sha-upg"))
                .thenReturn(new AudioMediaInspector.InspectedAudio(tmp2, "call.m4a", "m4a", "audio/mp4", 10_000L, 30, "sha-upg"))
                .thenReturn(new AudioMediaInspector.InspectedAudio(tmp3, "call.m4a", "m4a", "audio/mp4", 10_000L, 30, "sha-upg"));
        when(storage.createPlaybackUrl(anyString(), anyString()))
                .thenReturn(new AudioRecordingStorageService.PlaybackUrl("https://s3.example/upg", 900));

        var file = new MockMultipartFile("audio", "call.m4a", "audio/mp4", new byte[]{1});
        var meta = AudioRecordingUploadMetadata.builder().clientRecordingId("upg-call").build();

        // 1. Storage-only upload succeeds -> READY without verdict
        var uploaded = service.uploadWithTranscript(10L, file, "A: Lời thoại ban đầu", meta);
        String originalKey = store.get(uploaded.getRecordingId()).getStorageKey();

        // 2. Analyze upgrade fails in Gemini STT -> must NOT delete S3 object and must restore READY
        when(transcriber.transcribe(eq(tmp2), eq("audio/mp4")))
                .thenThrow(new AudioTranscriptionException("Gemini 503"));
        assertThatThrownBy(() -> service.uploadAndAnalyze(10L, file, meta))
                .isInstanceOf(AudioTranscriptionException.class);

        verify(storage, never()).deleteQuietly(anyString());
        verify(storage, times(1)).uploadFile(anyString(), any(), anyString(), anyString());
        AudioRecording afterFail = store.get(uploaded.getRecordingId());
        assertThat(afterFail.getStatus()).isEqualTo(AudioRecordingStatus.READY);
        assertThat(afterFail.getStorageKey()).isEqualTo(originalKey);
        assertThat(afterFail.getTranscript()).isEqualTo("A: Lời thoại ban đầu");
        assertThat(service.createPlaybackUrl(10L, uploaded.getRecordingId()).getPlaybackUrl())
                .isEqualTo("https://s3.example/upg");

        // 3. Subsequent analyze retry succeeds and upgrades the recording with verdict
        when(transcriber.transcribe(eq(tmp3), eq("audio/mp4"))).thenReturn(
                new GeminiAudioTranscriber.TranscriptionResult("A: Xin chào bạn.", "gemini", "gemini-3-flash-preview", "audio/mp4", 300.0));
        when(aiClient.scan(eq(null), eq("MESSAGE"), anyString(), anyBoolean())).thenReturn(
                new ScamCheckAiClient.Result("LOW_RISK", "VISOBERT", BigDecimal.valueOf(0.95),
                        "Bình thường", "An toàn", null, "SC-OK",
                        new ScamCheckAiDetails("SC-OK", "2026-12-11T00:00:00Z", 1,
                                new ScamCheckAiDetails.AiVerdict("LOW_RISK", BigDecimal.valueOf(5), "Không phải lừa đảo", BigDecimal.valueOf(0.95), "Bình thường"),
                                null, List.of(), null)));

        var upgraded = service.uploadAndAnalyze(10L, file, meta);
        assertThat(upgraded.getRecordingId()).isEqualTo(uploaded.getRecordingId());
        assertThat(upgraded.getStatus()).isEqualTo(AudioRecordingStatus.READY);
        assertThat(upgraded.getVerdict()).isEqualTo("LOW_RISK");
        verify(storage, times(1)).uploadFile(anyString(), any(), anyString(), anyString());
    }

    @Test
    void finalizationFailureOnAnalyzeReleasesReservationAndAllowsImmediateRetryWithFreshStorageKey() throws Exception {
        Path tmp1 = Files.createTempFile("an-fail-1-", ".m4a");
        Path tmp2 = Files.createTempFile("an-fail-2-", ".m4a");
        when(mediaInspector.stageAndInspect(any()))
                .thenReturn(new AudioMediaInspector.InspectedAudio(tmp1, "c.m4a", "m4a", "audio/mp4", 10_000L, 12, "sha-an-fail"))
                .thenReturn(new AudioMediaInspector.InspectedAudio(tmp2, "c.m4a", "m4a", "audio/mp4", 10_000L, 12, "sha-an-fail"));
        when(transcriber.transcribe(any(), eq("audio/mp4"))).thenReturn(
                new GeminiAudioTranscriber.TranscriptionResult("", "gemini", "gemini-3-flash-preview", "audio/mp4", 100.0));

        AtomicInteger readyAttempts = new AtomicInteger();
        when(repository.saveAndFlush(any(AudioRecording.class))).thenAnswer(inv -> {
            AudioRecording rec = inv.getArgument(0);
            if (rec.getStatus() == AudioRecordingStatus.READY && readyAttempts.incrementAndGet() == 1) {
                throw new RuntimeException("DB commit failed");
            }
            return persistToStore(rec);
        });

        var file = new MockMultipartFile("audio", "c.m4a", "audio/mp4", new byte[]{1});
        var meta = AudioRecordingUploadMetadata.builder().clientRecordingId("an-db-fail").build();

        assertThatThrownBy(() -> service.uploadAndAnalyze(10L, file, meta))
                .isInstanceOf(RuntimeException.class);

        AudioRecording afterFail = store.values().iterator().next();
        String firstKey = afterFail.getStorageKey();
        assertThat(afterFail.getStatus()).isEqualTo(AudioRecordingStatus.FAILED);
        verify(storage, times(1)).deleteQuietly(firstKey);

        var retried = service.uploadAndAnalyze(10L, file, meta);
        assertThat(retried.getStatus()).isEqualTo(AudioRecordingStatus.READY);
        assertThat(store.get(retried.getRecordingId()).getStorageKey()).isNotEqualTo(firstKey);
    }

    @Test
    void finalizationAbortsWithoutDeletingS3WhenReconciliationAlreadyClaimedRow() throws Exception {
        Path tmp = Files.createTempFile("reconciled-", ".m4a");
        when(mediaInspector.stageAndInspect(any())).thenReturn(
                new AudioMediaInspector.InspectedAudio(tmp, "slow.m4a", "m4a", "audio/mp4", 10_000L, 12, "sha-slow"));
        when(transcriber.transcribe(eq(tmp), eq("audio/mp4"))).thenAnswer(inv -> {
            // Simulate reconciliation claiming the stale UPLOADING row mid-STT
            AudioRecording rec = store.values().iterator().next();
            rec.setStatus(AudioRecordingStatus.FAILED);
            rec.setVersion(rec.getVersion() + 1L);
            return new GeminiAudioTranscriber.TranscriptionResult("", "gemini", "gemini-3-flash-preview", "audio/mp4", 100.0);
        });

        assertThatThrownBy(() -> service.uploadAndAnalyze(
                10L,
                new MockMultipartFile("audio", "slow.m4a", "audio/mp4", new byte[]{1}),
                AudioRecordingUploadMetadata.builder().clientRecordingId("slow-claimed").build()
        )).isInstanceOf(AudioRecordingConflictException.class);

        assertThat(store.values()).singleElement()
                .extracting(AudioRecording::getStatus)
                .isEqualTo(AudioRecordingStatus.FAILED);
        verify(storage, never()).deleteQuietly(anyString());
    }

    @Test
    void uploadAndAnalyzePersistsAiDetailsJsonAndReturnsStructuredCouncilDetailsOnRead() throws Exception {
        Path tmp = Files.createTempFile("ai-details-", ".m4a");
        when(mediaInspector.stageAndInspect(any())).thenReturn(new AudioMediaInspector.InspectedAudio(
                tmp, "council.m4a", "m4a", "audio/mp4", 95_000L, 25, "sha-council"));
        when(transcriber.transcribe(eq(tmp), eq("audio/mp4"))).thenReturn(
                new GeminiAudioTranscriber.TranscriptionResult(
                        "A: Tôi là công an, anh chuyển khoản ngay và gửi qua Zalo riêng để bảo mật.\nB: Tôi sẽ kiểm tra lại.",
                        "gemini", "gemini-3-flash-preview", "audio/mp4", 2100.0));

        Map<String, Object> deliberation = Map.of(
                "cyber_banking_specialist", Map.of(
                        "stance", "SCAM",
                        "rationale", "Yêu cầu chuyển khoản khẩn cấp.",
                        "model_used", "gpt-6.1-sol"
                ),
                "psycho_teencode_specialist", Map.of(
                        "stance", "SCAM",
                        "manipulation_tactic", "Tạo áp lực thời gian",
                        "rationale", "Thúc ép nạn nhân không kiểm chứng.",
                        "model_used", "gpt-6.1-sol"
                ),
                "public_defender", Map.of(
                        "stance", "BENIGN",
                        "exculpatory_evidence", "Chưa có đường link.",
                        "rationale", "Cần đối chiếu thêm.",
                        "model_used", "gemini-3.8-flash"
                ),
                "final_synthesis", "Cuộc gọi có dấu hiệu giả mạo cơ quan chức năng.",
                "consensus_ratio", "2/3",
                "sensitive_highlights", List.of(
                        Map.of(
                                "phrase", "chuyển khoản ngay",
                                "category", "urgency",
                                "severity", "danger",
                                "reason", "Thúc ép chuyển tiền ngay lập tức.",
                                "source_role", "ROLE_PSYCHO_TEENCODE"
                        ),
                        Map.of(
                                "phrase", "gửi qua Zalo riêng",
                                "category", "link_or_contact",
                                "severity", "warning",
                                "reason", "Chuyển sang kênh liên hệ không chính thức.",
                                "source_role", "ROLE_CYBER_BANKING"
                        ),
                        Map.of(
                                "phrase", "kiểm tra lại",
                                "category", "manipulation",
                                "severity", "info",
                                "reason", "Phản hồi của người nghe.",
                                "source_role", "ROLE_PUBLIC_DEFENDER"
                        )
                )
        );
        var councilAudit = new ScamCheckAiDetails.CouncilAudit(
                "2/3", "gpt-6.1-sol", false, true,
                List.of(
                        new ScamCheckAiDetails.AgentFinding("ROLE_CYBER_BANKING", "SCAM_RISK", BigDecimal.valueOf(95)),
                        new ScamCheckAiDetails.AgentFinding("ROLE_PUBLIC_DEFENDER", "LOW_RISK", BigDecimal.valueOf(20))
                )
        );
        var aiDetails = new ScamCheckAiDetails(
                "SC-AUDIO-200", "2026-12-12T06:30:00Z", 2,
                new ScamCheckAiDetails.AiVerdict("SCAM_RISK", BigDecimal.valueOf(94), "Giả mạo công an", BigDecimal.valueOf(0.95), "Giả mạo công an."),
                null, List.of("Cúp máy ngay."), councilAudit, deliberation, null
        );
        when(aiClient.scan(eq(null), eq("MESSAGE"), anyString(), anyBoolean())).thenReturn(
                new ScamCheckAiClient.Result(
                        "SCAM_RISK", "LLM", BigDecimal.valueOf(0.95),
                        "Giả mạo công an yêu cầu chuyển khoản.", "Cúp máy ngay.", null, "SC-AUDIO-200", aiDetails
                )
        );

        var created = service.uploadAndAnalyze(
                10L,
                new MockMultipartFile("audio", "council.m4a", "audio/mp4", new byte[]{1}),
                AudioRecordingUploadMetadata.builder()
                        .clientRecordingId("analyze-ai-details")
                        .forceTier2(true)
                        .build()
        );

        AudioRecording persisted = store.get(created.getRecordingId());
        assertThat(persisted.getAiDetailsJson()).isNotBlank().contains("sensitive_highlights", "ROLE_PSYCHO_TEENCODE");

        assertThat(created.getEvidence()).containsExactly("công an", "chuyển khoản ngay", "gửi qua Zalo riêng");
        assertThat(created.getAiDetails()).isNotNull();
        assertThat(created.getAiDetails().scanId()).isEqualTo("SC-AUDIO-200");
        assertThat(created.getAiDetails().councilAudit().consensusRatio()).isEqualTo("2/3");
        assertThat(created.getAiDetails().councilAudit().leadModel()).isEqualTo("gpt-6.1-sol");

        var fetched = service.getById(10L, created.getRecordingId());
        assertThat(fetched.getAiDetails()).isNotNull();
        var fetchedDeliberation = fetched.getAiDetails().councilDeliberation();
        assertThat(fetchedDeliberation).isNotNull();
        assertThat(fetchedDeliberation.get("consensus_ratio")).isEqualTo("2/3");
        var highlights = (List<?>) fetchedDeliberation.get("sensitive_highlights");
        assertThat(highlights).hasSize(3);
        assertThat(highlights.get(0))
                .asInstanceOf(org.assertj.core.api.InstanceOfAssertFactories.MAP)
                .containsEntry("phrase", "chuyển khoản ngay")
                .containsEntry("severity", "danger");
        assertThat(highlights.get(2))
                .asInstanceOf(org.assertj.core.api.InstanceOfAssertFactories.MAP)
                .containsEntry("phrase", "kiểm tra lại")
                .containsEntry("severity", "info");
    }

    @Test
    void getByIdReturnsNullAiDetailsGracefullyForLegacyAndMalformedRowsAndEmptyTranscript() throws Exception {
        UUID legacyId = UUID.randomUUID();
        Instant now = Instant.parse("2026-12-10T00:00:00Z");
        store.put(legacyId, AudioRecording.builder()
                .id(legacyId)
                .userId(10L)
                .clientRecordingId("legacy-row")
                .storageKey("audio/10/legacy.m4a")
                .originalFilename("legacy.m4a")
                .mimeType("audio/mp4")
                .sizeBytes(10_000L)
                .durationSeconds(20)
                .checksum("sha-legacy")
                .status(AudioRecordingStatus.READY)
                .transcript("A: Xin chào")
                .verdict("LOW_RISK")
                .riskScore(5.0)
                .tierExecuted(1)
                .summary("Bình thường")
                .evidenceJson("[]")
                .aiDetailsJson(null)
                .createdAt(now)
                .updatedAt(now)
                .build());

        var legacyResponse = service.getById(10L, legacyId);
        assertThat(legacyResponse.getVerdict()).isEqualTo("LOW_RISK");
        assertThat(legacyResponse.getAiDetails()).isNull();

        UUID malformedId = UUID.randomUUID();
        store.put(malformedId, AudioRecording.builder()
                .id(malformedId)
                .userId(10L)
                .clientRecordingId("malformed-row")
                .storageKey("audio/10/malformed.m4a")
                .originalFilename("malformed.m4a")
                .mimeType("audio/mp4")
                .sizeBytes(10_000L)
                .durationSeconds(20)
                .checksum("sha-malformed")
                .status(AudioRecordingStatus.READY)
                .verdict("UNKNOWN")
                .evidenceJson("[]")
                .aiDetailsJson("{not-valid-json")
                .createdAt(now)
                .updatedAt(now)
                .build());

        var malformedResponse = service.getById(10L, malformedId);
        assertThat(malformedResponse.getVerdict()).isEqualTo("UNKNOWN");
        assertThat(malformedResponse.getAiDetails()).isNull();

        Path silentTmp = Files.createTempFile("silent-", ".m4a");
        when(mediaInspector.stageAndInspect(any())).thenReturn(new AudioMediaInspector.InspectedAudio(
                silentTmp, "silent.m4a", "m4a", "audio/mp4", 4_000L, 5, "sha-silent"));
        when(transcriber.transcribe(eq(silentTmp), eq("audio/mp4"))).thenReturn(
                new GeminiAudioTranscriber.TranscriptionResult("   ", "gemini", "gemini-3-flash-preview", "audio/mp4", 90.0));

        var silentResponse = service.uploadAndAnalyze(
                10L,
                new MockMultipartFile("audio", "silent.m4a", "audio/mp4", new byte[]{1}),
                AudioRecordingUploadMetadata.builder().clientRecordingId("silent-call").build()
        );
        assertThat(silentResponse.getAiDetails()).isNull();
        assertThat(store.get(silentResponse.getRecordingId()).getAiDetailsJson()).isNull();

        UUID failedId = UUID.randomUUID();
        store.put(failedId, AudioRecording.builder()
                .id(failedId)
                .userId(10L)
                .clientRecordingId("failed-stale-ai")
                .storageKey("audio/10/failed.m4a")
                .originalFilename("failed.m4a")
                .mimeType("audio/mp4")
                .sizeBytes(4_000L)
                .durationSeconds(5)
                .checksum("sha-failed-retry")
                .status(AudioRecordingStatus.FAILED)
                .verdict("SCAM_RISK")
                .aiDetailsJson("{\"scanId\":\"STALE\"}")
                .createdAt(now)
                .updatedAt(now)
                .build());
        Path retryTmp = Files.createTempFile("retry-failed-", ".m4a");
        when(mediaInspector.stageAndInspect(any())).thenReturn(new AudioMediaInspector.InspectedAudio(
                retryTmp, "failed.m4a", "m4a", "audio/mp4", 4_000L, 5, "sha-failed-retry"));
        var retriedResponse = service.uploadWithTranscript(
                10L,
                new MockMultipartFile("audio", "failed.m4a", "audio/mp4", new byte[]{1}),
                "A: Cuộc gọi thử lại",
                AudioRecordingUploadMetadata.builder().clientRecordingId("failed-stale-ai").build()
        );
        assertThat(retriedResponse.getStatus()).isEqualTo(AudioRecordingStatus.READY);
        assertThat(retriedResponse.getAiDetails()).isNull();
        assertThat(store.get(failedId).getAiDetailsJson()).isNull();
    }

    private AudioRecording persistToStore(AudioRecording rec) {
        if (rec.getId() == null) {
            rec.setId(UUID.randomUUID());
        } else if (store.containsKey(rec.getId())) {
            rec.setVersion(rec.getVersion() + 1L);
        }
        AudioRecording snapshot = copyOf(rec);
        store.put(snapshot.getId(), snapshot);
        return copyOf(snapshot);
    }

    private static AudioRecording copyOf(AudioRecording src) {
        return AudioRecording.builder()
                .id(src.getId())
                .userId(src.getUserId())
                .clientRecordingId(src.getClientRecordingId())
                .storageKey(src.getStorageKey())
                .originalFilename(src.getOriginalFilename())
                .mimeType(src.getMimeType())
                .sizeBytes(src.getSizeBytes())
                .durationSeconds(src.getDurationSeconds())
                .transcript(src.getTranscript())
                .callerNumber(src.getCallerNumber())
                .callDirection(src.getCallDirection())
                .callStartedAt(src.getCallStartedAt())
                .checksum(src.getChecksum())
                .status(src.getStatus())
                .verdict(src.getVerdict())
                .riskScore(src.getRiskScore())
                .tierExecuted(src.getTierExecuted())
                .scamType(src.getScamType())
                .summary(src.getSummary())
                .evidenceJson(src.getEvidenceJson())
                .aiDetailsJson(src.getAiDetailsJson())
                .sttProvider(src.getSttProvider())
                .sttModel(src.getSttModel())
                .sttLatencyMs(src.getSttLatencyMs())
                .aiLatencyMs(src.getAiLatencyMs())
                .createdAt(src.getCreatedAt())
                .updatedAt(src.getUpdatedAt())
                .version(src.getVersion())
                .build();
    }
}
