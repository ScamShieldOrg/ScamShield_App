package com.be.scamshield.serviceImpl;

import com.be.scamshield.config.AudioRecordingProperties;
import com.be.scamshield.constant.AudioRecordingStatus;
import com.be.scamshield.dto.request.AudioRecordingUploadMetadata;
import com.be.scamshield.dto.response.ScamCheckAiDetails;
import com.be.scamshield.entity.AudioRecording;
import com.be.scamshield.exception.AudioRecordingConflictException;
import com.be.scamshield.exception.AudioStorageException;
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

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyBoolean;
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

        when(storage.buildSystemStorageKey(any(), any(), any())).thenAnswer(inv ->
                "audio/" + inv.getArgument(0) + "/" + inv.getArgument(1) + "." + inv.getArgument(2));
        when(repository.saveAndFlush(any(AudioRecording.class))).thenAnswer(inv -> {
            AudioRecording rec = inv.getArgument(0);
            if (rec.getId() == null) rec.setId(UUID.randomUUID());
            store.put(rec.getId(), rec);
            return rec;
        });
        when(repository.findById(any(UUID.class))).thenAnswer(inv ->
                Optional.ofNullable(store.get(inv.getArgument(0))));
        when(repository.findByIdAndUserId(any(UUID.class), any(Long.class))).thenAnswer(inv -> {
            AudioRecording rec = store.get(inv.getArgument(0));
            return rec != null && rec.getUserId().equals(inv.getArgument(1)) ? Optional.of(rec) : Optional.empty();
        });
        when(repository.findByUserIdAndClientRecordingId(any(Long.class), anyString())).thenAnswer(inv ->
                store.values().stream()
                        .filter(r -> r.getUserId().equals(inv.getArgument(0))
                                && r.getClientRecordingId().equals(inv.getArgument(1)))
                        .findFirst());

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
    void postgresFailureAfterS3UploadAttemptsS3CleanupAndNeverReturnsReady() throws Exception {
        Path tmp = Files.createTempFile("db-fail-", ".m4a");
        when(mediaInspector.stageAndInspect(any())).thenReturn(new AudioMediaInspector.InspectedAudio(
                tmp, "c.m4a", "m4a", "audio/mp4", 1000L, 15, "sha-db-fail"));

        when(repository.saveAndFlush(any(AudioRecording.class))).thenAnswer(inv -> {
            AudioRecording rec = inv.getArgument(0);
            if (rec.getStatus() == AudioRecordingStatus.READY) {
                throw new RuntimeException("DB connection dropped");
            }
            if (rec.getId() == null) rec.setId(UUID.randomUUID());
            store.put(rec.getId(), rec);
            return rec;
        });

        assertThatThrownBy(() -> service.uploadWithTranscript(
                10L,
                new MockMultipartFile("audio", "c.m4a", "audio/mp4", new byte[]{1}),
                "A: Alo",
                AudioRecordingUploadMetadata.builder().clientRecordingId("db-fail-id").build()
        )).isInstanceOf(RuntimeException.class);

        verify(storage, times(1)).deleteQuietly(anyString());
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
}
