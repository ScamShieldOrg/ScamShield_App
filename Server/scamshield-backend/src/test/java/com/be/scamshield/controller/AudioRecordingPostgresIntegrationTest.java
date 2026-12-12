package com.be.scamshield.controller;

import com.be.scamshield.config.AudioRecordingProperties;
import com.be.scamshield.config.SupabaseStorageProperties;
import com.be.scamshield.constant.AudioRecordingStatus;
import com.be.scamshield.dto.response.ScamCheckAiDetails;
import com.be.scamshield.entity.AudioRecording;
import com.be.scamshield.exception.AudioTranscriptionException;
import com.be.scamshield.external.AudioRecordingStorageService;
import com.be.scamshield.external.GeminiAudioTranscriber;
import com.be.scamshield.external.ScamCheckAiClient;
import com.be.scamshield.external.SupabaseStorageClientFactory;
import com.be.scamshield.repository.AudioRecordingRepository;
import com.be.scamshield.security.UserPrincipal;
import com.be.scamshield.support.PostgresIntegrationTest;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import software.amazon.awssdk.core.sync.RequestBody;
import software.amazon.awssdk.services.s3.S3Client;
import software.amazon.awssdk.services.s3.model.HeadObjectRequest;
import software.amazon.awssdk.services.s3.model.HeadObjectResponse;
import software.amazon.awssdk.services.s3.model.ListObjectsV2Request;
import software.amazon.awssdk.services.s3.model.ListObjectsV2Response;
import software.amazon.awssdk.services.s3.model.PutObjectRequest;
import software.amazon.awssdk.services.s3.presigner.S3Presigner;
import software.amazon.awssdk.services.s3.presigner.model.GetObjectPresignRequest;
import software.amazon.awssdk.services.s3.presigner.model.PresignedGetObjectRequest;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

import java.io.ByteArrayOutputStream;
import java.math.BigDecimal;
import java.net.URI;
import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.sql.Timestamp;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.HexFormat;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.CyclicBarrier;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import java.util.function.Consumer;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyBoolean;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.user;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class AudioRecordingPostgresIntegrationTest extends PostgresIntegrationTest {

    @Autowired private MockMvc mvc;
    @Autowired private ObjectMapper json;
    @Autowired private AudioRecordingRepository repository;
    @Autowired private AudioRecordingProperties properties;
    @Autowired private SupabaseStorageProperties storageProperties;
    @Autowired private AudioRecordingStorageService storageService;
    @Autowired private JdbcTemplate jdbcTemplate;

    @MockitoBean private SupabaseStorageClientFactory storageClients;
    @MockitoBean private GeminiAudioTranscriber geminiTranscriber;
    @MockitoBean private ScamCheckAiClient scamCheckAiClient;

    private S3Client s3Client;
    private S3Presigner s3Presigner;
    private UserPrincipal owner;
    private UserPrincipal otherUser;

    @BeforeEach
    void setUp() throws Exception {
        repository.deleteAll();
        s3Client = mock(S3Client.class);
        s3Presigner = mock(S3Presigner.class);
        var presigned = mock(PresignedGetObjectRequest.class);

        when(storageClients.createClient(anyString(), anyString(), anyString(), anyString())).thenReturn(s3Client);
        when(storageClients.createPresigner(anyString(), anyString(), anyString(), anyString(), eq(true)))
                .thenReturn(s3Presigner);
        when(presigned.url()).thenReturn(URI.create("https://storage.test.invalid/evidences/audio-recordings/101/signed.wav?sig=ok").toURL());
        when(s3Presigner.presignGetObject(any(GetObjectPresignRequest.class))).thenReturn(presigned);

        owner = UserPrincipal.builder()
                .id(101L)
                .username("owner101")
                .email("owner101@example.com")
                .role("REGISTERED_USER")
                .build();
        otherUser = UserPrincipal.builder()
                .id(202L)
                .username("other202")
                .email("other202@example.com")
                .role("REGISTERED_USER")
                .build();
    }

    @Test
    void inheritsExistingSupabaseStorageBucketAndRequiresAuthentication() throws Exception {
        assertThat(storageProperties.getBucketName()).isEqualTo("evidences");
        assertThat(storageProperties.getAudioFolderPrefix()).isEqualTo("audio-recordings");
        assertThat(storageProperties.getAccessKeyId()).isEqualTo("test-access-key");
        assertThat(storageProperties.getEndpointOverride()).isEqualTo("https://storage.test.invalid");

        mvc.perform(get("/api/audio/recordings")).andExpect(status().isUnauthorized());
    }

    @Test
    void storesAudioInSharedSupabaseBucketDedicatedFolderPreservesVietnameseTextAndEnforcesOwnerIsolation() throws Exception {
        String transcript = "A: Alo, công an phường gọi xác minh tài khoản.\nB: Dạ để tôi kiểm tra lại nhé, không chuyển khoản đâu ạ.";
        byte[] wav = generateSilentWavBytes(2);

        String body = mvc.perform(multipart("/api/audio/recordings")
                        .file(new MockMultipartFile("audio", "call_test.wav", "audio/wav", wav))
                        .file(new MockMultipartFile("transcript", "", MediaType.TEXT_PLAIN_VALUE,
                                transcript.getBytes(StandardCharsets.UTF_8)))
                        .file(new MockMultipartFile("metadata", "", MediaType.APPLICATION_JSON_VALUE,
                                """
                                {"clientRecordingId":"pg-call-1","callerNumber":"0947979716","callDirection":"INCOMING","callStartedAt":"2026-12-11T07:00:00Z"}
                                """.getBytes(StandardCharsets.UTF_8)))
                        .with(user(owner)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.isSuccess").value(true))
                .andExpect(jsonPath("$.data.status").value("READY"))
                .andExpect(jsonPath("$.data.transcript").value(transcript))
                .andReturn().getResponse().getContentAsString(StandardCharsets.UTF_8);

        UUID recordingId = UUID.fromString(json.readTree(body).path("data").path("recordingId").asText());

        // Verified S3 PutObject went to existing shared Supabase bucket under dedicated audio-recordings/ folder
        ArgumentCaptor<PutObjectRequest> putCaptor = ArgumentCaptor.forClass(PutObjectRequest.class);
        verify(s3Client, times(1)).putObject(putCaptor.capture(), any(RequestBody.class));
        assertThat(putCaptor.getValue().bucket()).isEqualTo("evidences");
        assertThat(putCaptor.getValue().key()).isEqualTo("audio-recordings/101/" + recordingId + ".wav");
        verifyNoInteractions(geminiTranscriber, scamCheckAiClient);

        // Verified real PostgreSQL row
        AudioRecording persisted = repository.findById(recordingId).orElseThrow();
        assertThat(persisted.getStatus()).isEqualTo(AudioRecordingStatus.READY);
        assertThat(persisted.getTranscript()).isEqualTo(transcript);
        assertThat(persisted.getDurationSeconds()).isEqualTo(2);
        assertThat(persisted.getStorageKey()).isEqualTo("audio-recordings/101/" + recordingId + ".wav");

        // Owner reads metadata & playback URL
        mvc.perform(get("/api/audio/recordings/{id}", recordingId).with(user(owner)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.transcript").value(transcript));
        mvc.perform(get("/api/audio/recordings/{id}/playback-url", recordingId).with(user(owner)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.playbackUrl").value("https://storage.test.invalid/evidences/audio-recordings/101/signed.wav?sig=ok"))
                .andExpect(jsonPath("$.data.expiresInSeconds").value(900));

        // Another user cannot read, obtain playback URL, or delete
        mvc.perform(get("/api/audio/recordings/{id}", recordingId).with(user(otherUser)))
                .andExpect(status().isNotFound());
        mvc.perform(get("/api/audio/recordings/{id}/playback-url", recordingId).with(user(otherUser)))
                .andExpect(status().isNotFound());
        mvc.perform(delete("/api/audio/recordings/{id}", recordingId).with(user(otherUser)))
                .andExpect(status().isNotFound());
    }

    @Test
    void separatesTwoCallsFromSameNumberAndHandlesIdempotentRetryAndConflictInPostgres() throws Exception {
        byte[] wav1 = generateSilentWavBytes(1);
        byte[] wav2 = generateSilentWavBytes(2);

        String resp1 = mvc.perform(multipart("/api/audio/recordings")
                        .file(new MockMultipartFile("audio", "call1.wav", "audio/wav", wav1))
                        .file(new MockMultipartFile("transcript", "", MediaType.TEXT_PLAIN_VALUE,
                                "A: Cuộc gọi thứ nhất".getBytes(StandardCharsets.UTF_8)))
                        .file(new MockMultipartFile("metadata", "", MediaType.APPLICATION_JSON_VALUE,
                                "{\"clientRecordingId\":\"same-num-1\",\"callerNumber\":\"0947979716\"}".getBytes(StandardCharsets.UTF_8)))
                        .with(user(owner)))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString(StandardCharsets.UTF_8);

        String resp2 = mvc.perform(multipart("/api/audio/recordings")
                        .file(new MockMultipartFile("audio", "call2.wav", "audio/wav", wav2))
                        .file(new MockMultipartFile("transcript", "", MediaType.TEXT_PLAIN_VALUE,
                                "A: Cuộc gọi thứ hai".getBytes(StandardCharsets.UTF_8)))
                        .file(new MockMultipartFile("metadata", "", MediaType.APPLICATION_JSON_VALUE,
                                "{\"clientRecordingId\":\"same-num-2\",\"callerNumber\":\"0947979716\"}".getBytes(StandardCharsets.UTF_8)))
                        .with(user(owner)))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString(StandardCharsets.UTF_8);

        String id1 = json.readTree(resp1).path("data").path("recordingId").asText();
        String id2 = json.readTree(resp2).path("data").path("recordingId").asText();
        assertThat(id1).isNotEqualTo(id2);
        assertThat(repository.count()).isEqualTo(2);

        // Retry call 1 with identical clientRecordingId + content -> idempotent, still 2 rows & 2 S3 puts
        String retryResp = mvc.perform(multipart("/api/audio/recordings")
                        .file(new MockMultipartFile("audio", "call1.wav", "audio/wav", wav1))
                        .file(new MockMultipartFile("transcript", "", MediaType.TEXT_PLAIN_VALUE,
                                "A: Cuộc gọi thứ nhất".getBytes(StandardCharsets.UTF_8)))
                        .file(new MockMultipartFile("metadata", "", MediaType.APPLICATION_JSON_VALUE,
                                "{\"clientRecordingId\":\"same-num-1\",\"callerNumber\":\"0947979716\"}".getBytes(StandardCharsets.UTF_8)))
                        .with(user(owner)))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString(StandardCharsets.UTF_8);
        assertThat(json.readTree(retryResp).path("data").path("recordingId").asText()).isEqualTo(id1);
        assertThat(repository.count()).isEqualTo(2);
        verify(s3Client, times(2)).putObject(any(PutObjectRequest.class), any(RequestBody.class));

        // Same clientRecordingId with different content -> 409 Conflict
        mvc.perform(multipart("/api/audio/recordings")
                        .file(new MockMultipartFile("audio", "call1.wav", "audio/wav", wav1))
                        .file(new MockMultipartFile("transcript", "", MediaType.TEXT_PLAIN_VALUE,
                                "A: Nội dung khác hẳn".getBytes(StandardCharsets.UTF_8)))
                        .file(new MockMultipartFile("metadata", "", MediaType.APPLICATION_JSON_VALUE,
                                "{\"clientRecordingId\":\"same-num-1\",\"callerNumber\":\"0947979716\"}".getBytes(StandardCharsets.UTF_8)))
                        .with(user(owner)))
                .andExpect(status().isConflict());
    }

    @Test
    void rejectsCorruptAudioAndPersistsFullAnalyzeFlowToPostgres() throws Exception {
        // Corrupt file must be rejected cleanly with zero DB rows or S3 writes
        mvc.perform(multipart("/api/audio/recordings")
                        .file(new MockMultipartFile("audio", "bad.wav", "audio/wav", "not-a-wav".getBytes(StandardCharsets.UTF_8)))
                        .file(new MockMultipartFile("transcript", "", MediaType.TEXT_PLAIN_VALUE,
                                "A: Alo".getBytes(StandardCharsets.UTF_8)))
                        .file(new MockMultipartFile("metadata", "", MediaType.APPLICATION_JSON_VALUE,
                                "{\"clientRecordingId\":\"corrupt-1\"}".getBytes(StandardCharsets.UTF_8)))
                        .with(user(owner)))
                .andExpect(status().isBadRequest());
        assertThat(repository.count()).isZero();
        verify(s3Client, times(0)).putObject(any(PutObjectRequest.class), any(RequestBody.class));

        // Full analyze flow: S3 + Gemini STT + 2-Tier AI + PostgreSQL READY
        when(geminiTranscriber.transcribe(any(), eq("audio/wav"))).thenReturn(
                new GeminiAudioTranscriber.TranscriptionResult(
                        "A: Tôi là công an yêu cầu chuyển khoản để xác minh.\nB: Không được đâu nha.",
                        "gemini", "gemini-3-flash-preview", "audio/wav", 2150.0));
        when(scamCheckAiClient.scan(eq(null), eq("MESSAGE"), anyString(), anyBoolean())).thenReturn(
                new ScamCheckAiClient.Result(
                        "SCAM_RISK", "LLM", BigDecimal.valueOf(0.95),
                        "Giả danh công an yêu cầu chuyển khoản.", "Cúp máy ngay.", null, "SC-PG-1",
                        new ScamCheckAiDetails("SC-PG-1", "2026-12-11T00:00:00Z", 2,
                                new ScamCheckAiDetails.AiVerdict("SCAM_RISK", BigDecimal.valueOf(95), "Giả danh công an",
                                        BigDecimal.valueOf(0.95), "Giả danh công an."),
                                null, List.of(), null)
                )
        );

        String analyzedBody = mvc.perform(multipart("/api/audio/recordings/analyze")
                        .file(new MockMultipartFile("audio", "scam.wav", "audio/wav", generateSilentWavBytes(2)))
                        .file(new MockMultipartFile("metadata", "", MediaType.APPLICATION_JSON_VALUE,
                                "{\"clientRecordingId\":\"analyze-pg-1\",\"callerNumber\":\"0947979716\"}".getBytes(StandardCharsets.UTF_8)))
                        .with(user(owner)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.isSuccess").value(true))
                .andExpect(jsonPath("$.data.status").value("READY"))
                .andExpect(jsonPath("$.data.verdict").value("SCAM_RISK"))
                .andExpect(jsonPath("$.data.tierExecuted").value(2))
                .andReturn().getResponse().getContentAsString(StandardCharsets.UTF_8);

        JsonNode data = json.readTree(analyzedBody).path("data");
        assertThat(data.path("transcript").asText()).startsWith("A: Tôi là công an");
        assertThat(repository.count()).isEqualTo(1);
    }

    @Test
    @SuppressWarnings("unchecked")
    void concurrentRetriesOnFailedRecordingAllowOnlyOneWinnerUnderPostgresDefaultIsolation() throws Exception {
        byte[] wav = generateSilentWavBytes(2);
        String sha256 = HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(wav));
        UUID failedId = UUID.randomUUID();
        String deadKey = "audio-recordings/101/" + failedId + ".wav";
        Instant past = Instant.now().minus(5, ChronoUnit.MINUTES);
        repository.saveAndFlush(AudioRecording.builder()
                .id(failedId)
                .userId(101L)
                .clientRecordingId("concurrent-failed-1")
                .storageKey(deadKey)
                .originalFilename("retry.wav")
                .mimeType("audio/wav")
                .sizeBytes((long) wav.length)
                .durationSeconds(2)
                .checksum(sha256)
                .status(AudioRecordingStatus.FAILED)
                .createdAt(past)
                .updatedAt(past)
                .build());

        CountDownLatch winnerInsideStt = new CountDownLatch(1);
        CountDownLatch allowWinnerFinish = new CountDownLatch(1);
        when(geminiTranscriber.transcribe(any(), eq("audio/wav"))).thenAnswer(inv -> {
            winnerInsideStt.countDown();
            allowWinnerFinish.await(5, TimeUnit.SECONDS);
            return new GeminiAudioTranscriber.TranscriptionResult(
                    "A: Xin chào anh nhé.", "gemini", "gemini-3-flash-preview", "audio/wav", 210.0);
        });
        when(scamCheckAiClient.scan(eq(null), eq("MESSAGE"), anyString(), anyBoolean())).thenReturn(
                new ScamCheckAiClient.Result(
                        "LOW_RISK", "VISOBERT", BigDecimal.valueOf(0.94),
                        "Bình thường", "An toàn", null, "SC-CONC",
                        new ScamCheckAiDetails("SC-CONC", "2026-12-11T00:00:00Z", 1,
                                new ScamCheckAiDetails.AiVerdict("LOW_RISK", BigDecimal.valueOf(5), "Không phải lừa đảo",
                                        BigDecimal.valueOf(0.94), "Bình thường"),
                                null, List.of(), null)
                )
        );

        ExecutorService pool = Executors.newFixedThreadPool(2);
        try {
            CyclicBarrier startTogether = new CyclicBarrier(2);
            CompletableFuture<Integer> req1 = CompletableFuture.supplyAsync(() -> {
                try {
                    startTogether.await(5, TimeUnit.SECONDS);
                    return mvc.perform(multipart("/api/audio/recordings/analyze")
                                    .file(new MockMultipartFile("audio", "retry.wav", "audio/wav", wav))
                                    .file(new MockMultipartFile("metadata", "", MediaType.APPLICATION_JSON_VALUE,
                                            "{\"clientRecordingId\":\"concurrent-failed-1\"}".getBytes(StandardCharsets.UTF_8)))
                                    .with(user(owner)))
                            .andReturn().getResponse().getStatus();
                } catch (Exception ex) {
                    throw new RuntimeException(ex);
                }
            }, pool);
            CompletableFuture<Integer> req2 = CompletableFuture.supplyAsync(() -> {
                try {
                    startTogether.await(5, TimeUnit.SECONDS);
                    return mvc.perform(multipart("/api/audio/recordings/analyze")
                                    .file(new MockMultipartFile("audio", "retry.wav", "audio/wav", wav))
                                    .file(new MockMultipartFile("metadata", "", MediaType.APPLICATION_JSON_VALUE,
                                            "{\"clientRecordingId\":\"concurrent-failed-1\"}".getBytes(StandardCharsets.UTF_8)))
                                    .with(user(owner)))
                            .andReturn().getResponse().getStatus();
                } catch (Exception ex) {
                    throw new RuntimeException(ex);
                }
            }, pool);

            // Winner holds UPLOADING while blocked in STT; the losing concurrent retry must fail fast with 409
            assertThat(winnerInsideStt.await(10, TimeUnit.SECONDS)).isTrue();
            Object firstFinishedStatus = CompletableFuture.anyOf(req1, req2).get(10, TimeUnit.SECONDS);
            assertThat(firstFinishedStatus).isEqualTo(409);

            allowWinnerFinish.countDown();
            List<Integer> statuses = List.of(req1.get(15, TimeUnit.SECONDS), req2.get(15, TimeUnit.SECONDS));
            assertThat(statuses).containsExactlyInAnyOrder(200, 409);

            AudioRecording persisted = repository.findById(failedId).orElseThrow();
            assertThat(persisted.getStatus()).isEqualTo(AudioRecordingStatus.READY);
            assertThat(persisted.getStorageKey()).isNotEqualTo(deadKey);
            verify(s3Client, times(1)).putObject(any(PutObjectRequest.class), any(RequestBody.class));
            verify(s3Client, never()).deleteObject(any(Consumer.class));
        } finally {
            pool.shutdownNow();
        }
    }

    @Test
    @SuppressWarnings("unchecked")
    void upgradeFailurePreservesReadyRecordingAndReconciliationClaimBlocksStaleFinalizationInPostgres() throws Exception {
        byte[] wav = generateSilentWavBytes(2);

        // 1. Upload with transcript -> READY
        String uploadedBody = mvc.perform(multipart("/api/audio/recordings")
                        .file(new MockMultipartFile("audio", "keep.wav", "audio/wav", wav))
                        .file(new MockMultipartFile("transcript", "", MediaType.TEXT_PLAIN_VALUE,
                                "A: Bản ghi cần giữ nguyên".getBytes(StandardCharsets.UTF_8)))
                        .file(new MockMultipartFile("metadata", "", MediaType.APPLICATION_JSON_VALUE,
                                "{\"clientRecordingId\":\"pg-upgrade-preserve\"}".getBytes(StandardCharsets.UTF_8)))
                        .with(user(owner)))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString(StandardCharsets.UTF_8);
        UUID upgradeId = UUID.fromString(json.readTree(uploadedBody).path("data").path("recordingId").asText());

        // 2. Analyze upgrade fails -> 502, S3 object untouched, row stays READY, playback still works
        when(geminiTranscriber.transcribe(any(), eq("audio/wav")))
                .thenThrow(new AudioTranscriptionException("Gemini blocked"));
        mvc.perform(multipart("/api/audio/recordings/analyze")
                        .file(new MockMultipartFile("audio", "keep.wav", "audio/wav", wav))
                        .file(new MockMultipartFile("metadata", "", MediaType.APPLICATION_JSON_VALUE,
                                "{\"clientRecordingId\":\"pg-upgrade-preserve\"}".getBytes(StandardCharsets.UTF_8)))
                        .with(user(owner)))
                .andExpect(status().isBadGateway());

        verify(s3Client, never()).deleteObject(any(Consumer.class));
        AudioRecording preserved = repository.findById(upgradeId).orElseThrow();
        assertThat(preserved.getStatus()).isEqualTo(AudioRecordingStatus.READY);
        assertThat(preserved.getTranscript()).isEqualTo("A: Bản ghi cần giữ nguyên");
        mvc.perform(get("/api/audio/recordings/{id}/playback-url", upgradeId).with(user(owner)))
                .andExpect(status().isOk());

        // 3. Reconciliation claiming a stale UPLOADING row mid-STT prevents finalization from marking READY
        when(s3Client.headObject(any(HeadObjectRequest.class))).thenReturn(HeadObjectResponse.builder().build());
        when(s3Client.listObjectsV2(any(ListObjectsV2Request.class)))
                .thenReturn(ListObjectsV2Response.builder().contents(List.of()).isTruncated(false).build());

        boolean prevEnabled = properties.getReconciliation().isEnabled();
        long prevGrace = properties.getReconciliation().getGracePeriodMinutes();
        properties.getReconciliation().setEnabled(true);
        properties.getReconciliation().setGracePeriodMinutes(1L);
        try {
            ExecutorService scheduler = Executors.newSingleThreadExecutor();
            try {
                when(geminiTranscriber.transcribe(any(), eq("audio/wav"))).thenAnswer(inv -> {
                    // Run reconciliation on a separate scheduler thread (matching @Scheduled under Spring OSIV)
                    scheduler.submit(() -> {
                        AudioRecording uploading = repository.findByUserIdAndClientRecordingId(101L, "pg-reconcile-race").orElseThrow();
                        jdbcTemplate.update(
                                "UPDATE audio_recordings SET updated_at = ? WHERE id = ?",
                                Timestamp.from(Instant.now().minus(5, ChronoUnit.MINUTES)),
                                uploading.getId()
                        );
                        storageService.reconcileStaleUploads();
                    }).get(10, TimeUnit.SECONDS);
                    return new GeminiAudioTranscriber.TranscriptionResult("", "gemini", "gemini-3-flash-preview", "audio/wav", 90.0);
                });

                mvc.perform(multipart("/api/audio/recordings/analyze")
                                .file(new MockMultipartFile("audio", "slow.wav", "audio/wav", wav))
                                .file(new MockMultipartFile("metadata", "", MediaType.APPLICATION_JSON_VALUE,
                                        "{\"clientRecordingId\":\"pg-reconcile-race\"}".getBytes(StandardCharsets.UTF_8)))
                                .with(user(owner)))
                        .andExpect(status().isConflict());

                AudioRecording afterRace = repository.findByUserIdAndClientRecordingId(101L, "pg-reconcile-race").orElseThrow();
                assertThat(afterRace.getStatus()).isEqualTo(AudioRecordingStatus.FAILED);
                verify(s3Client, times(1)).deleteObject(any(Consumer.class));
            } finally {
                scheduler.shutdownNow();
            }
        } finally {
            properties.getReconciliation().setEnabled(prevEnabled);
            properties.getReconciliation().setGracePeriodMinutes(prevGrace);
        }

        // 4. Analyze rejects files over maxSttInlineBytes with HTTP 413 before DB reservation or S3 upload
        long prevInlineLimit = properties.getMaxSttInlineBytes();
        properties.setMaxSttInlineBytes(1_000L);
        try {
            long rowsBefore = repository.count();
            mvc.perform(multipart("/api/audio/recordings/analyze")
                            .file(new MockMultipartFile("audio", "too-big.wav", "audio/wav", wav))
                            .file(new MockMultipartFile("metadata", "", MediaType.APPLICATION_JSON_VALUE,
                                    "{\"clientRecordingId\":\"pg-too-large\"}".getBytes(StandardCharsets.UTF_8)))
                            .with(user(owner)))
                    .andExpect(status().isPayloadTooLarge());
            assertThat(repository.count()).isEqualTo(rowsBefore);
        } finally {
            properties.setMaxSttInlineBytes(prevInlineLimit);
        }
    }

    private static byte[] generateSilentWavBytes(int durationSeconds) {
        int sampleRate = 8000;
        int numSamples = sampleRate * durationSeconds;
        int dataSize = numSamples * 2;
        ByteArrayOutputStream out = new ByteArrayOutputStream(44 + dataSize);
        ByteBuffer header = ByteBuffer.allocate(44).order(ByteOrder.LITTLE_ENDIAN);
        header.put("RIFF".getBytes(StandardCharsets.US_ASCII));
        header.putInt(36 + dataSize);
        header.put("WAVE".getBytes(StandardCharsets.US_ASCII));
        header.put("fmt ".getBytes(StandardCharsets.US_ASCII));
        header.putInt(16);
        header.putShort((short) 1);
        header.putShort((short) 1);
        header.putInt(sampleRate);
        header.putInt(sampleRate * 2);
        header.putShort((short) 2);
        header.putShort((short) 16);
        header.put("data".getBytes(StandardCharsets.US_ASCII));
        header.putInt(dataSize);
        out.writeBytes(header.array());
        out.writeBytes(new byte[dataSize]);
        return out.toByteArray();
    }
}
