package com.be.scamshield.controller;

import com.be.scamshield.constant.AudioRecordingStatus;
import com.be.scamshield.dto.response.AudioPlaybackUrlResponse;
import com.be.scamshield.dto.response.AudioRecordingResponse;
import com.be.scamshield.dto.response.ScamCheckAiDetails;
import com.be.scamshield.exception.AudioPayloadTooLargeException;
import com.be.scamshield.exception.AudioRecordingConflictException;
import com.be.scamshield.exception.GlobalExceptionHandler;
import com.be.scamshield.exception.ResourceNotFoundException;
import com.be.scamshield.exception.UnauthorizedException;
import com.be.scamshield.security.UserPrincipal;
import com.be.scamshield.service.IAudioRecordingService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.core.MethodParameter;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.bind.support.WebDataBinderFactory;
import org.springframework.web.context.request.NativeWebRequest;
import org.springframework.web.method.support.HandlerMethodArgumentResolver;
import org.springframework.web.method.support.ModelAndViewContainer;

import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

class AudioRecordingControllerTest {

    private IAudioRecordingService service;
    private MockMvc mvc;
    private UserPrincipal currentPrincipal;

    @BeforeEach
    void setUp() {
        service = mock(IAudioRecordingService.class);
        currentPrincipal = new UserPrincipal(42L, "user", "user@scamshield.vn", "0900000000", "pw", List.of());

        mvc = MockMvcBuilders.standaloneSetup(new AudioRecordingController(service))
                .setControllerAdvice(new GlobalExceptionHandler())
                .setCustomArgumentResolvers(new HandlerMethodArgumentResolver() {
                    @Override
                    public boolean supportsParameter(MethodParameter parameter) {
                        return parameter.hasParameterAnnotation(AuthenticationPrincipal.class);
                    }

                    @Override
                    public Object resolveArgument(MethodParameter parameter, ModelAndViewContainer mavContainer,
                                                  NativeWebRequest webRequest, WebDataBinderFactory binderFactory) {
                        return currentPrincipal;
                    }
                })
                .build();
    }

    @Test
    void multipartUploadWithTranscriptReturnsBaseResponseReady() throws Exception {
        UUID recId = UUID.randomUUID();
        when(service.uploadWithTranscript(eq(42L), any(), eq("A: Xin chào\nB: Vâng"), any()))
                .thenReturn(AudioRecordingResponse.builder()
                        .recordingId(recId)
                        .clientRecordingId("req-1")
                        .status(AudioRecordingStatus.READY)
                        .transcript("A: Xin chào\nB: Vâng")
                        .build());

        MockMultipartFile audio = new MockMultipartFile("audio", "call.m4a", "audio/mp4", new byte[]{1, 2, 3});
        MockMultipartFile transcript = new MockMultipartFile(
                "transcript", "", MediaType.TEXT_PLAIN_VALUE, "A: Xin chào\nB: Vâng".getBytes(StandardCharsets.UTF_8));
        MockMultipartFile metadata = new MockMultipartFile(
                "metadata", "", MediaType.APPLICATION_JSON_VALUE,
                "{\"clientRecordingId\":\"req-1\",\"callerNumber\":\"0947979716\"}".getBytes(StandardCharsets.UTF_8));

        mvc.perform(multipart("/api/audio/recordings").file(audio).file(transcript).file(metadata))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.isSuccess").value(true))
                .andExpect(jsonPath("$.data.recordingId").value(recId.toString()))
                .andExpect(jsonPath("$.data.status").value("READY"));
    }

    @Test
    void mapsConflictTooLargeNotFoundAndUnauthorizedToExpectedHttpStatuses() throws Exception {
        UUID recId = UUID.randomUUID();
        when(service.uploadAndAnalyze(eq(42L), any(), any()))
                .thenThrow(new AudioRecordingConflictException("Trùng clientRecordingId"));

        MockMultipartFile audio = new MockMultipartFile("audio", "call.m4a", "audio/mp4", new byte[]{1});
        MockMultipartFile metadata = new MockMultipartFile(
                "metadata", "", MediaType.APPLICATION_JSON_VALUE,
                "{\"clientRecordingId\":\"dup\"}".getBytes(StandardCharsets.UTF_8));

        mvc.perform(multipart("/api/audio/recordings/analyze").file(audio).file(metadata))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.isSuccess").value(false));

        when(service.uploadAndAnalyze(eq(42L), any(), any()))
                .thenThrow(new AudioPayloadTooLargeException("Quá 100 MB"));
        mvc.perform(multipart("/api/audio/recordings/analyze").file(audio).file(metadata))
                .andExpect(status().isPayloadTooLarge());

        when(service.getById(42L, recId)).thenThrow(new ResourceNotFoundException("Không tìm thấy"));
        mvc.perform(get("/api/audio/recordings/" + recId))
                .andExpect(status().isNotFound());

        when(service.createPlaybackUrl(42L, recId))
                .thenReturn(AudioPlaybackUrlResponse.builder()
                        .recordingId(recId)
                        .playbackUrl("https://s3.example/presigned")
                        .expiresInSeconds(900)
                        .build());
        mvc.perform(get("/api/audio/recordings/" + recId + "/playback-url"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.playbackUrl").value("https://s3.example/presigned"));

        currentPrincipal = null;
        when(service.getById(null, recId)).thenThrow(new UnauthorizedException("Chưa đăng nhập"));
        mvc.perform(get("/api/audio/recordings/" + recId))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void getByIdSerializesStructuredAiDetailsAndSensitiveHighlights() throws Exception {
        UUID recId = UUID.randomUUID();
        var aiDetails = new ScamCheckAiDetails(
                "SC-CTRL-1", "2026-12-12T06:00:00Z", 2,
                new ScamCheckAiDetails.AiVerdict("SCAM_RISK", BigDecimal.valueOf(92), "Giả mạo công an", BigDecimal.valueOf(0.95), "Cảnh báo."),
                null, List.of("Cúp máy ngay."),
                new ScamCheckAiDetails.CouncilAudit("2/3", "gpt-6.1-sol", false, true, List.of()),
                Map.of(
                        "consensus_ratio", "2/3",
                        "sensitive_highlights", List.of(Map.of(
                                "phrase", "chuyển khoản ngay",
                                "category", "urgency",
                                "severity", "danger",
                                "reason", "Thúc ép chuyển tiền ngay lập tức.",
                                "source_role", "ROLE_PSYCHO_TEENCODE"
                        ))
                ),
                null
        );
        when(service.getById(42L, recId)).thenReturn(AudioRecordingResponse.builder()
                .recordingId(recId)
                .clientRecordingId("rec-hl-1")
                .status(AudioRecordingStatus.READY)
                .verdict("SCAM_RISK")
                .evidence(List.of("chuyển khoản ngay"))
                .aiDetails(aiDetails)
                .build());

        mvc.perform(get("/api/audio/recordings/" + recId))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.aiDetails.scanId").value("SC-CTRL-1"))
                .andExpect(jsonPath("$.data.aiDetails.councilAudit.consensusRatio").value("2/3"))
                .andExpect(jsonPath("$.data.aiDetails.councilDeliberation.sensitive_highlights[0].phrase").value("chuyển khoản ngay"))
                .andExpect(jsonPath("$.data.aiDetails.councilDeliberation.sensitive_highlights[0].severity").value("danger"));
    }
}
