package com.be.scamshield.external;

import com.be.scamshield.config.AudioRecordingProperties;
import com.be.scamshield.exception.AudioTranscriptionException;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Component;
import org.springframework.util.StringUtils;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

import java.io.IOException;
import java.net.URI;
import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Duration;
import java.util.ArrayList;
import java.util.Base64;
import java.util.List;
import java.util.Map;

/**
 * Gemini multimodal STT adapter migrated from proto_voice/audio_transcriber.py.
 * Never logs audio payloads, transcripts, or API keys.
 */
@Component
@Slf4j
public class GeminiAudioTranscriber {

    public static final String TRANSCRIBE_PROMPT =
            "Chuyển chính xác toàn bộ lời nói trong đoạn ghi âm cuộc gọi này thành văn bản tiếng Việt có dấu. "
                    + "Trình bày hội thoại theo từng lượt nói với định dạng chính xác ở đầu mỗi dòng là 'A: ...' và 'B: ...', "
                    + "trong đó A là người nói trước và B là người đối thoại còn lại. "
                    + "Mỗi lượt nói viết trên một dòng riêng. "
                    + "Nếu đoạn ghi âm chỉ nghe rõ một người nói thì chỉ dùng nhãn 'A:', tuyệt đối không tự bịa lời của 'B:'. "
                    + "Không giải thích, không nhận xét, không thêm tiêu đề, dấu ngoặc kép bao ngoài hay markdown. "
                    + "Nếu đoạn ghi âm hoàn toàn im lặng hoặc không có lời nói rõ ràng, trả về đúng chuỗi rỗng.";

    public record TranscriptionResult(
            String transcript,
            String provider,
            String model,
            String mimeType,
            double latencyMs
    ) { }

    private final AudioRecordingProperties properties;
    private final ObjectMapper json;
    private final HttpClient http;

    @Autowired
    public GeminiAudioTranscriber(AudioRecordingProperties properties, ObjectMapper json) {
        this(properties, json, HttpClient.newBuilder()
                .version(HttpClient.Version.HTTP_1_1)
                .connectTimeout(Duration.ofSeconds(10))
                .build());
    }

    GeminiAudioTranscriber(AudioRecordingProperties properties, ObjectMapper json, HttpClient http) {
        this.properties = properties;
        this.json = json;
        this.http = http;
    }

    public TranscriptionResult transcribe(Path audioFile, String mimeType) {
        String apiKey = properties.getStt().getGeminiApiKey();
        if (!StringUtils.hasText(apiKey)) {
            throw new AudioTranscriptionException("Dịch vụ chuyển giọng nói thành văn bản (GEMINI_API_KEY) chưa được cấu hình");
        }
        long size;
        byte[] bytes;
        try {
            size = Files.size(audioFile);
            if (size <= 0L) {
                throw new AudioTranscriptionException("Tệp âm thanh trống không thể chuyển đổi lời thoại");
            }
            if (size > properties.getMaxSttInlineBytes()) {
                throw new AudioTranscriptionException("Tệp âm thanh vượt quá giới hạn chuyển lời thoại trực tiếp ("
                        + properties.getMaxSttInlineBytes() + " bytes)");
            }
            bytes = Files.readAllBytes(audioFile);
        } catch (IOException ex) {
            throw new AudioTranscriptionException("Không thể đọc tệp âm thanh để chuyển lời thoại", ex);
        }

        long startedNs = System.nanoTime();
        String base64Audio = Base64.getEncoder().encodeToString(bytes);
        List<String> models = properties.getStt().getGeminiModels();
        if (models == null || models.isEmpty()) {
            models = List.of("gemini-3-flash-preview", "gemini-3.1-flash-lite", "gemini-flash-latest");
        }

        List<String> failures = new ArrayList<>();
        for (String model : models) {
            if (!StringUtils.hasText(model)) continue;
            try {
                String text = callGeminiModel(model.trim(), apiKey.trim(), mimeType, base64Audio);
                double latencyMs = Math.round(((System.nanoTime() - startedNs) / 1_000_000.0) * 100.0) / 100.0;
                log.info("Gemini STT completed: model={}, mimeType={}, sizeBytes={}, latencyMs={}",
                        model.trim(), mimeType, size, latencyMs);
                return new TranscriptionResult(text, "gemini", model.trim(), mimeType, latencyMs);
            } catch (InterruptedException ex) {
                Thread.currentThread().interrupt();
                log.warn("Gemini STT interrupted: model={}", model.trim());
                throw new AudioTranscriptionException("Quá trình chuyển giọng nói thành văn bản bị gián đoạn", ex);
            } catch (Exception ex) {
                failures.add(model.trim() + ":" + ex.getClass().getSimpleName());
                log.warn("Gemini STT model failed: model={}, errorType={}", model.trim(), ex.getClass().getSimpleName());
            }
        }
        throw new AudioTranscriptionException("Không thể chuyển giọng nói thành văn bản (" + String.join(", ", failures) + ")");
    }

    private String callGeminiModel(String model, String apiKey, String mimeType, String base64Audio)
            throws IOException, InterruptedException {
        String base = properties.getStt().getGeminiBaseUrl().replaceAll("/+$", "");
        URI uri = URI.create(base + "/v1beta/models/"
                + URLEncoder.encode(model, StandardCharsets.UTF_8)
                + ":generateContent?key="
                + URLEncoder.encode(apiKey, StandardCharsets.UTF_8));

        Map<String, Object> payload = Map.of(
                "contents", List.of(
                        Map.of(
                                "parts", List.of(
                                        Map.of("text", TRANSCRIBE_PROMPT),
                                        Map.of("inline_data", Map.of(
                                                "mime_type", mimeType,
                                                "data", base64Audio
                                        ))
                                )
                        )
                ),
                "generationConfig", Map.of("temperature", 0.0)
        );

        HttpRequest request = HttpRequest.newBuilder(uri)
                .timeout(Duration.ofSeconds(Math.max(5, properties.getStt().getTimeoutSeconds())))
                .header("Content-Type", "application/json")
                .POST(HttpRequest.BodyPublishers.ofString(json.writeValueAsString(payload)))
                .build();

        HttpResponse<String> response = http.send(request, HttpResponse.BodyHandlers.ofString(StandardCharsets.UTF_8));
        if (response.statusCode() < 200 || response.statusCode() >= 300) {
            throw new IOException("HTTP " + response.statusCode());
        }
        return parseGeminiTranscript(response.body());
    }

    String parseGeminiTranscript(String responseBody) {
        JsonNode root = json.readTree(responseBody);
        String blockReason = root.path("promptFeedback").path("blockReason").asText("").trim();
        if (!blockReason.isEmpty()) {
            throw new AudioTranscriptionException("Gemini từ chối xử lý âm thanh: " + blockReason);
        }
        JsonNode candidates = root.path("candidates");
        if (!candidates.isArray() || candidates.isEmpty()) {
            throw new AudioTranscriptionException("Gemini không trả về kết quả chuyển lời thoại");
        }
        String finishReason = candidates.get(0).path("finishReason").asText("").trim();
        if (!finishReason.isEmpty() && !"STOP".equalsIgnoreCase(finishReason)) {
            throw new AudioTranscriptionException("Gemini dừng bất thường khi chuyển lời thoại: " + finishReason);
        }
        JsonNode parts = candidates.get(0).path("content").path("parts");
        if (!parts.isArray() || parts.isEmpty()) return "";

        StringBuilder sb = new StringBuilder();
        for (JsonNode part : parts) {
            String piece = part.path("text").asText("").trim();
            if (!piece.isEmpty()) {
                if (!sb.isEmpty()) sb.append('\n');
                sb.append(piece);
            }
        }
        String text = sb.toString().trim();
        if (text.startsWith("```")) {
            StringBuilder cleaned = new StringBuilder();
            for (String line : text.split("\\R")) {
                if (!line.trim().startsWith("```")) {
                    if (!cleaned.isEmpty()) cleaned.append('\n');
                    cleaned.append(line);
                }
            }
            text = cleaned.toString().trim();
        }
        return text;
    }
}
