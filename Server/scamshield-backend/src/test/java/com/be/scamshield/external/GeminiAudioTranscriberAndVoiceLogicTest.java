package com.be.scamshield.external;

import com.be.scamshield.config.AudioRecordingProperties;
import com.be.scamshield.dto.response.ScamCheckAiDetails;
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
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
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
}
