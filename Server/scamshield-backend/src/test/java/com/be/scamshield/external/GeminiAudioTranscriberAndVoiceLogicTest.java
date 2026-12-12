package com.be.scamshield.external;

import com.be.scamshield.config.AudioRecordingProperties;
import com.be.scamshield.dto.response.ScamCheckAiDetails;
import com.be.scamshield.exception.AudioTranscriptionException;
import com.be.scamshield.util.VoiceAnalysisLogic;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.ObjectMapper;

import java.math.BigDecimal;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class GeminiAudioTranscriberAndVoiceLogicTest {

    @Test
    @SuppressWarnings("unchecked")
    void geminiTranscriberFallsBackAcrossModelsAndStripsMarkdownFences() throws Exception {
        var props = new AudioRecordingProperties();
        props.getStt().setGeminiApiKey("fake-key");
        props.getStt().setGeminiModels(List.of("gemini-3-flash-preview", "gemini-3.1-flash-lite"));

        HttpClient http = mock(HttpClient.class);
        HttpResponse<String> failResp = mock(HttpResponse.class);
        when(failResp.statusCode()).thenReturn(503);
        HttpResponse<String> okResp = mock(HttpResponse.class);
        when(okResp.statusCode()).thenReturn(200);
        when(okResp.body()).thenReturn("""
                {
                  "candidates": [
                    {
                      "content": {
                        "parts": [
                          {
                            "text": "```\\nA: Alo, tôi là công an Thủ Đức.\\nB: Tôi không tin đâu.\\n```"
                          }
                        ]
                      }
                    }
                  ]
                }
                """);
        when(http.send(any(HttpRequest.class), any(HttpResponse.BodyHandler.class)))
                .thenReturn(failResp, okResp);

        var transcriber = new GeminiAudioTranscriber(props, new ObjectMapper(), http);
        Path tmp = Files.createTempFile("voice-", ".m4a");
        try {
            Files.write(tmp, new byte[]{1, 2, 3, 4});
            var result = transcriber.transcribe(tmp, "audio/mp4");
            assertThat(result.provider()).isEqualTo("gemini");
            assertThat(result.model()).isEqualTo("gemini-3.1-flash-lite");
            assertThat(result.transcript()).isEqualTo("A: Alo, tôi là công an Thủ Đức.\nB: Tôi không tin đâu.");
        } finally {
            Files.deleteIfExists(tmp);
        }
    }

    @Test
    void voiceAnalysisLogicStripsSpeakerLabelsAndPreventsTier1SmsFalsePositives() {
        String dialogue = "A: Alo anh ơi, khoảng ba giờ chiều em giao đơn sách tới cổng chung cư nhé.\nB: Ok cảm ơn em.";
        String stripped = VoiceAnalysisLogic.stripSpeakerLabels(dialogue);
        assertThat(stripped).doesNotContain("A:").doesNotContain("B:").contains("giao đơn sách");

        var tier1FalsePositive = new ScamCheckAiClient.Result(
                "SCAM_RISK", "VISOBERT", BigDecimal.valueOf(0.95),
                "SMS classifier alert", "Be careful", null, "SC-1",
                new ScamCheckAiDetails("SC-1", "2026-12-11T00:00:00Z", 1,
                        new ScamCheckAiDetails.AiVerdict("SCAM_RISK", BigDecimal.valueOf(95), "Lừa đảo", BigDecimal.valueOf(0.95), "SMS alert"),
                        null, List.of(), null)
        );
        var benignMapped = VoiceAnalysisLogic.mapAiResult(tier1FalsePositive, dialogue);
        assertThat(benignMapped.verdict()).isEqualTo("LOW_RISK");
        assertThat(benignMapped.evidence()).isEmpty();

        String scamDialogue = "A: Tôi là công an điều tra rửa tiền, đọc mã OTP ngay.\nB: Không được đâu.";
        var scamMapped = VoiceAnalysisLogic.mapAiResult(tier1FalsePositive, scamDialogue);
        assertThat(scamMapped.verdict()).isEqualTo("SCAM_RISK");
        assertThat(scamMapped.evidence()).contains("công an", "rửa tiền", "mã otp");
    }

    @Test
    @SuppressWarnings("unchecked")
    void geminiTranscriberRejectsBlockedAndTruncatedResponsesAndFallsBackToNextModel() throws Exception {
        var props = new AudioRecordingProperties();
        assertThat(props.getMaxSttInlineBytes()).isEqualTo(14_000_000L);
        props.getStt().setGeminiApiKey("fake-key");
        props.getStt().setGeminiModels(List.of("gemini-model-1", "gemini-model-2"));

        var transcriber = new GeminiAudioTranscriber(props, new ObjectMapper(), mock(HttpClient.class));

        // Blocked promptFeedback must fail instead of returning empty silence
        assertThatThrownBy(() -> transcriber.parseGeminiTranscript("""
                {"promptFeedback": {"blockReason": "SAFETY"}}
                """)).isInstanceOf(AudioTranscriptionException.class);

        // Missing or empty candidates must fail
        assertThatThrownBy(() -> transcriber.parseGeminiTranscript("""
                {"candidates": []}
                """)).isInstanceOf(AudioTranscriptionException.class);

        // SAFETY finishReason must fail
        assertThatThrownBy(() -> transcriber.parseGeminiTranscript("""
                {"candidates": [{"finishReason": "SAFETY"}]}
                """)).isInstanceOf(AudioTranscriptionException.class);

        // MAX_TOKENS truncated transcript must fail rather than persisting a partial transcript as complete
        assertThatThrownBy(() -> transcriber.parseGeminiTranscript("""
                {
                  "candidates": [
                    {
                      "finishReason": "MAX_TOKENS",
                      "content": {"parts": [{"text": "A: Alo phần bị cắt dở..."}]}
                    }
                  ]
                }
                """)).isInstanceOf(AudioTranscriptionException.class);

        // STOP with no parts is genuine silence and returns ""
        assertThat(transcriber.parseGeminiTranscript("""
                {"candidates": [{"finishReason": "STOP"}]}
                """)).isEmpty();

        // Full loop: model 1 blocked by SAFETY -> falls back to model 2 which succeeds
        HttpClient http = mock(HttpClient.class);
        HttpResponse<String> blockedResp = mock(HttpResponse.class);
        when(blockedResp.statusCode()).thenReturn(200);
        when(blockedResp.body()).thenReturn("""
                {"promptFeedback": {"blockReason": "SAFETY"}}
                """);
        HttpResponse<String> okResp = mock(HttpResponse.class);
        when(okResp.statusCode()).thenReturn(200);
        when(okResp.body()).thenReturn("""
                {
                  "candidates": [
                    {
                      "finishReason": "STOP",
                      "content": {"parts": [{"text": "A: Chào bạn"}]}
                    }
                  ]
                }
                """);
        when(http.send(any(HttpRequest.class), any(HttpResponse.BodyHandler.class)))
                .thenReturn(blockedResp, okResp);

        var fallbackTranscriber = new GeminiAudioTranscriber(props, new ObjectMapper(), http);
        Path tmp = Files.createTempFile("voice-block-", ".m4a");
        try {
            Files.write(tmp, new byte[]{1, 2, 3});
            var res = fallbackTranscriber.transcribe(tmp, "audio/mp4");
            assertThat(res.model()).isEqualTo("gemini-model-2");
            assertThat(res.transcript()).isEqualTo("A: Chào bạn");
        } finally {
            Files.deleteIfExists(tmp);
        }
    }

    @Test
    @SuppressWarnings("unchecked")
    void geminiTranscriberRestoresInterruptFlagAndStopsTryingFallbackModels() throws Exception {
        var props = new AudioRecordingProperties();
        props.getStt().setGeminiApiKey("fake-key");
        props.getStt().setGeminiModels(List.of("gemini-model-1", "gemini-model-2"));

        HttpClient http = mock(HttpClient.class);
        when(http.send(any(HttpRequest.class), any(HttpResponse.BodyHandler.class)))
                .thenThrow(new InterruptedException("shutdown"));

        var transcriber = new GeminiAudioTranscriber(props, new ObjectMapper(), http);
        Path tmp = Files.createTempFile("voice-int-", ".m4a");
        try {
            Files.write(tmp, new byte[]{1, 2, 3});
            assertThatThrownBy(() -> transcriber.transcribe(tmp, "audio/mp4"))
                    .isInstanceOf(AudioTranscriptionException.class);
            assertThat(Thread.currentThread().isInterrupted()).isTrue();
            verify(http, times(1)).send(any(HttpRequest.class), any(HttpResponse.BodyHandler.class));
        } finally {
            Thread.interrupted();
            Files.deleteIfExists(tmp);
        }
    }

    @Test
    void voiceAnalysisLogicPreservesExecutedTierWhenAiVerdictIsUnknown() {
        var tier2Unknown = new ScamCheckAiClient.Result(
                "UNKNOWN", "LLM", BigDecimal.valueOf(0.55),
                "Chưa đủ thông tin xác nhận.", "Cẩn trọng.", "AI_UNCERTAIN", "SC-U2",
                new ScamCheckAiDetails("SC-U2", "2026-12-11T00:00:00Z", 2,
                        new ScamCheckAiDetails.AiVerdict("UNKNOWN", null, "Chưa phân loại", BigDecimal.valueOf(0.55), "Chưa đủ thông tin."),
                        null, List.of(), null)
        );

        var unknownNoCues = VoiceAnalysisLogic.mapAiResult(tier2Unknown, "A: Alo có ai ở nhà không?");
        assertThat(unknownNoCues.verdict()).isEqualTo("UNKNOWN");
        assertThat(unknownNoCues.tierExecuted()).isEqualTo(2);

        var tier1Unknown = new ScamCheckAiClient.Result(
                "UNKNOWN", "VISOBERT", BigDecimal.valueOf(0.52),
                "Cần xem thêm.", "Cẩn trọng.", "AI_UNCERTAIN", "SC-U1",
                new ScamCheckAiDetails("SC-U1", "2026-12-11T00:00:00Z", 1,
                        new ScamCheckAiDetails.AiVerdict("UNKNOWN", null, "Chưa phân loại", BigDecimal.valueOf(0.52), "Cần xem thêm."),
                        null, List.of(), null)
        );
        var upgradedFromCues = VoiceAnalysisLogic.mapAiResult(
                tier1Unknown, "A: Tôi là công an, anh đọc mã otp ngay nhé.");
        assertThat(upgradedFromCues.verdict()).isEqualTo("SCAM_RISK");
        assertThat(upgradedFromCues.tierExecuted()).isEqualTo(1);

        var aiUnavailable = VoiceAnalysisLogic.mapAiResult(
                ScamCheckAiClient.Result.failure("AI_UNAVAILABLE"), "A: Alo");
        assertThat(aiUnavailable.verdict()).isEqualTo("UNKNOWN");
        assertThat(aiUnavailable.tierExecuted()).isEqualTo(0);

        var nullAi = VoiceAnalysisLogic.mapAiResult(null, "A: Alo");
        assertThat(nullAi.tierExecuted()).isEqualTo(0);
    }
}
