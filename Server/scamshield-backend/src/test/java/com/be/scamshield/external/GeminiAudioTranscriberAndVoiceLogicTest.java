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
import java.util.Map;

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

    @Test
    void voiceAnalysisLogicKeepsLowRiskCallsSafeWhenTier2ReturnsInfoHighlights() {
        String bankSupportCall = "A: Tổng đài hỗ trợ kiểm tra số tài khoản, anh tuyệt đối không chia sẻ mã OTP cho bất kỳ ai nhé.\nB: Cảm ơn em.";
        Map<String, Object> deliberation = Map.of(
                "consensus_ratio", "3/3",
                "sensitive_highlights", List.of(
                        Map.of(
                                "phrase", "mã OTP",
                                "category", "credential",
                                "severity", "info",
                                "reason", "Nhân viên nhắc khách hàng không chia sẻ mã OTP.",
                                "source_role", "ROLE_PUBLIC_DEFENDER"
                        ),
                        Map.of(
                                "phrase", "số tài khoản",
                                "category", "financial",
                                "severity", "INFO",
                                "reason", "Ngữ cảnh tra soát hỗ trợ hợp lệ.",
                                "source_role", "ROLE_CYBER_BANKING"
                        )
                )
        );
        var tier2LowRisk = new ScamCheckAiClient.Result(
                "LOW_RISK", "LLM", BigDecimal.valueOf(0.94),
                "Cuộc gọi hỗ trợ hợp lệ, nhắc nhở bảo mật.", "An toàn.", null, "SC-LOW-2",
                new ScamCheckAiDetails(
                        "SC-LOW-2", "2026-12-12T00:00:00Z", 2,
                        new ScamCheckAiDetails.AiVerdict("LOW_RISK", BigDecimal.valueOf(8), "Không phải lừa đảo", BigDecimal.valueOf(0.94), "Hợp lệ."),
                        null, List.of(), null, deliberation, null
                )
        );

        var mappedWithSingleCue = VoiceAnalysisLogic.mapAiResult(tier2LowRisk, bankSupportCall);
        assertThat(mappedWithSingleCue.verdict()).isEqualTo("LOW_RISK");
        assertThat(mappedWithSingleCue.evidence()).containsExactly("mã otp");
        assertThat(mappedWithSingleCue.evidence()).doesNotContain("số tài khoản", "mã OTP");

        String noCueCall = "A: Anh kiểm tra giúp em số tài khoản nhận lương và hạn mức chuyển tiền hôm nay nhé.\nB: Để anh xem.";
        Map<String, Object> noCueDeliberation = Map.of(
                "sensitive_highlights", List.of(
                        Map.of("phrase", "số tài khoản", "category", "financial", "severity", "info", "reason", "Trao đổi thông thường", "source_role", "ROLE_CYBER_BANKING"),
                        Map.of("phrase", "hạn mức chuyển tiền", "category", "financial", "severity", "warning", "reason", "Lưu ý giao dịch", "source_role", "ROLE_CYBER_BANKING")
                )
        );
        var tier2LowRiskNoCue = new ScamCheckAiClient.Result(
                "LOW_RISK", "LLM", BigDecimal.valueOf(0.92),
                "Cuộc gọi bình thường.", "An toàn.", null, "SC-LOW-3",
                new ScamCheckAiDetails(
                        "SC-LOW-3", "2026-12-12T00:00:00Z", 2,
                        new ScamCheckAiDetails.AiVerdict("LOW_RISK", BigDecimal.valueOf(10), "Không phải lừa đảo", BigDecimal.valueOf(0.92), "Bình thường."),
                        null, List.of(), null, noCueDeliberation, null
                )
        );
        var mappedNoCue = VoiceAnalysisLogic.mapAiResult(tier2LowRiskNoCue, noCueCall);
        assertThat(mappedNoCue.verdict()).isEqualTo("LOW_RISK");
        assertThat(mappedNoCue.evidence()).isEmpty();
    }

    @Test
    void voiceAnalysisLogicMergesVerbatimRiskyTier2HighlightsForScamAndUnknownCallsOnly() {
        String scamTranscript = "A: Tôi là công an điều tra, anh Chuyển khoản ngay và kết bạn Zalo riêng để bảo mật hồ sơ.\nB: Để tôi kiểm tra lại.";
        Map<String, Object> scamDeliberation = Map.of(
                "sensitive_highlights", List.of(
                        Map.of("phrase", "Chuyển khoản ngay", "category", "urgency", "severity", "danger", "reason", "Thúc ép chuyển tiền.", "source_role", "ROLE_PSYCHO_TEENCODE"),
                        Map.of("phrase", "kết bạn Zalo riêng", "category", "link_or_contact", "severity", "warning", "reason", "Kéo sang kênh liên hệ không chính thức.", "source_role", "ROLE_CYBER_BANKING"),
                        Map.of("phrase", "bảo mật hồ sơ", "category", "manipulation", "severity", "danger", "reason", "Cô lập nạn nhân.", "source_role", "ROLE_PSYCHO_TEENCODE"),
                        Map.of("phrase", "cụm từ AI tự bịa không có trong thoại", "category", "impersonation", "severity", "danger", "reason", "Hallucination.", "source_role", "ROLE_CYBER_BANKING"),
                        Map.of("phrase", "kiểm tra lại", "category", "manipulation", "severity", "info", "reason", "Phản hồi thông thường.", "source_role", "ROLE_PUBLIC_DEFENDER")
                )
        );
        var tier2Scam = new ScamCheckAiClient.Result(
                "SCAM_RISK", "LLM", BigDecimal.valueOf(0.97),
                "Giả mạo công an yêu cầu chuyển khoản.", "Cúp máy ngay.", null, "SC-SCAM-2",
                new ScamCheckAiDetails(
                        "SC-SCAM-2", "2026-12-12T00:00:00Z", 2,
                        new ScamCheckAiDetails.AiVerdict("SCAM_RISK", BigDecimal.valueOf(96), "Giả mạo công an", BigDecimal.valueOf(0.97), "Giả mạo công an."),
                        null, List.of(), null, scamDeliberation, null
                )
        );

        var mappedScam = VoiceAnalysisLogic.mapAiResult(tier2Scam, scamTranscript);
        assertThat(mappedScam.verdict()).isEqualTo("SCAM_RISK");
        assertThat(mappedScam.evidence()).containsExactly(
                "công an",
                "chuyển khoản ngay",
                "kết bạn Zalo riêng",
                "bảo mật hồ sơ"
        );

        String unknownTranscript = "A: Anh gửi ảnh CCCD qua Telegram riêng để bên em hỗ trợ hồ sơ nhanh hơn nhé.\nB: Để tôi suy nghĩ.";
        Map<String, Object> unknownDeliberation = Map.of(
                "sensitive_highlights", List.of(
                        Map.of("phrase", "gửi ảnh CCCD", "category", "credential", "severity", "warning", "reason", "Yêu cầu giấy tờ định danh.", "source_role", "ROLE_CYBER_BANKING"),
                        Map.of("phrase", "Telegram riêng", "category", "link_or_contact", "severity", "warning", "reason", "Chuyển sang kênh nhắn tin riêng.", "source_role", "ROLE_PSYCHO_TEENCODE"),
                        Map.of("phrase", "không tồn tại trong hội thoại", "category", "urgency", "severity", "danger", "reason", "Hallucination.", "source_role", "ROLE_CYBER_BANKING"),
                        Map.of("phrase", "hỗ trợ hồ sơ", "category", "manipulation", "severity", "info", "reason", "Ngữ cảnh chung.", "source_role", "ROLE_PUBLIC_DEFENDER")
                )
        );
        var tier2Unknown = new ScamCheckAiClient.Result(
                "UNKNOWN", "LLM", BigDecimal.valueOf(0.58),
                "Cần xác minh danh tính người gọi.", "Không gửi giấy tờ tùy thân.", "AI_UNCERTAIN", "SC-UNK-2",
                new ScamCheckAiDetails(
                        "SC-UNK-2", "2026-12-12T00:00:00Z", 2,
                        new ScamCheckAiDetails.AiVerdict("UNKNOWN", null, "Chưa phân loại", BigDecimal.valueOf(0.58), "Cần xác minh."),
                        null, List.of(), null, unknownDeliberation, null
                )
        );

        var mappedUnknown = VoiceAnalysisLogic.mapAiResult(tier2Unknown, unknownTranscript);
        assertThat(mappedUnknown.verdict()).isEqualTo("UNKNOWN");
        assertThat(mappedUnknown.evidence()).containsExactly("gửi ảnh CCCD", "Telegram riêng");
    }
}
