package com.be.scamshield.external;

import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

import java.io.IOException;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.net.http.HttpTimeoutException;
import java.time.Duration;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.regex.Pattern;

/**
 * Sends PII-masked community scam scenario documents to the AI Service RAG ingestion endpoint
 * ({@code POST /api/v1/rag/ingest}) for pgvector indexing.
 */
@Component
@Slf4j
public class CommunityRagIngestClient {

    private static final Pattern EMAIL_PATTERN =
            Pattern.compile("\\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\\.[A-Za-z]{2,}\\b");
    private static final Pattern VN_PHONE_PATTERN =
            Pattern.compile("(?<!\\d)(?:\\+?84|0)(?:[.\\s-]?\\d){8,10}(?!\\d)|(?<!\\d)1[89]00(?:[.\\s-]?\\d){4,6}(?!\\d)");
    private static final Pattern BANK_ACCOUNT_PATTERN =
            Pattern.compile("(?<!\\d)\\d{8,19}(?!\\d)");

    private final ObjectMapper json;
    private final HttpClient http;
    private final URI endpoint;
    private final Duration timeout;
    private final boolean enabled;
    private final String token;

    public CommunityRagIngestClient(
            ObjectMapper json,
            @Value("${app.scam-check.ai.base-url:http://localhost:8000}") String baseUrl,
            @Value("${app.scam-check.ai.connect-timeout-ms:2000}") long connectTimeout,
            @Value("${app.scam-check.ai.request-timeout-ms:15000}") long requestTimeout,
            @Value("${app.scam-check.ai.enabled:true}") boolean enabled,
            @Value("${app.scam-check.ai.token:}") String token
    ) {
        this.json = json;
        this.enabled = enabled;
        this.token = token == null ? "" : token.trim();
        URI base = URI.create(baseUrl);
        String scheme = base.getScheme();
        String host = base.getHost();
        boolean loopback = host != null && (host.equalsIgnoreCase("localhost")
                || host.equals("127.0.0.1") || host.equals("::1") || host.equals("[::1]"));
        if (host == null || base.getUserInfo() != null || base.getQuery() != null || base.getFragment() != null
                || !("https".equalsIgnoreCase(scheme) || ("http".equalsIgnoreCase(scheme) && loopback))) {
            throw new IllegalArgumentException("AI base URL must use HTTPS or loopback HTTP");
        }
        this.http = HttpClient.newBuilder()
                .version(HttpClient.Version.HTTP_1_1)
                .connectTimeout(Duration.ofMillis(connectTimeout))
                .build();
        this.endpoint = URI.create(base.toString().replaceAll("/+$", "") + "/api/v1/rag/ingest");
        this.timeout = Duration.ofMillis(Math.min(Math.max(requestTimeout, 15_000), 60_000));
    }

    public record IngestPayload(
            String documentId,
            String source,
            String sourceUrl,
            String categoryCode,
            String indicatorType,
            int riskScore,
            String reportedAt,
            String maskedText
    ) {}

    public record IngestResult(boolean success, String externalId, String errorCode, String message) {
        public static IngestResult ok(String externalId) {
            return new IngestResult(true, externalId, null, "Đã đồng bộ tri thức vào AI RAG (pgvector)");
        }

        public static IngestResult failure(String errorCode, String message) {
            return new IngestResult(false, null, errorCode, message);
        }
    }

    public static String maskPii(String rawText) {
        if (rawText == null || rawText.isBlank()) {
            return "";
        }
        String masked = EMAIL_PATTERN.matcher(rawText).replaceAll("[EMAIL]");
        masked = VN_PHONE_PATTERN.matcher(masked).replaceAll("[PHONE]");
        masked = BANK_ACCOUNT_PATTERN.matcher(masked).replaceAll("[ACCOUNT]");
        return masked.trim();
    }

    public IngestResult ingest(IngestPayload payload) {
        if (!enabled) {
            return IngestResult.failure("AI_DISABLED", "AI Service đang tắt (app.scam-check.ai.enabled=false)");
        }
        if (token.isBlank()) {
            return IngestResult.failure("AI_TOKEN_MISSING", "Thiếu SCAM_CHECK_AI_TOKEN để đồng bộ tới AI RAG");
        }
        if (payload == null || payload.maskedText() == null || payload.maskedText().isBlank()) {
            return IngestResult.failure("EMPTY_CONTENT", "Không có nội dung kịch bản để nạp vào AI RAG");
        }

        try {
            String safeSource = (payload.source() != null && !payload.source().isBlank())
                    ? payload.source().trim()
                    : "community";
            if (safeSource.length() > 100) {
                safeSource = safeSource.substring(0, 100);
            }

            Map<String, Object> body = new LinkedHashMap<>();
            body.put("document_id", payload.documentId());
            body.put("source", safeSource);
            body.put("source_url", payload.sourceUrl());
            body.put("category_code", payload.categoryCode());
            body.put("indicator_type", payload.indicatorType());
            body.put("risk_score", Math.max(0, Math.min(100, payload.riskScore())));
            body.put("reported_at", payload.reportedAt());
            body.put("masked_text", payload.maskedText());

            HttpRequest request = HttpRequest.newBuilder(endpoint)
                    .timeout(timeout)
                    .header("Content-Type", "application/json")
                    .header("Authorization", "Bearer " + token)
                    .POST(HttpRequest.BodyPublishers.ofString(json.writeValueAsString(body)))
                    .build();

            HttpResponse<String> response = http.send(request, HttpResponse.BodyHandlers.ofString());
            if (response.statusCode() != 200 && response.statusCode() != 201) {
                String detail = extractErrorDetail(response.body());
                log.warn("[CommunityRAG] Ingest HTTP failure: docId={}, status={}, detail={}",
                        payload.documentId(), response.statusCode(), detail);
                String message = detail.isBlank()
                        ? "AI Service trả về mã lỗi HTTP " + response.statusCode()
                        : "AI Service trả về mã lỗi HTTP " + response.statusCode() + " (" + detail + ")";
                return IngestResult.failure("HTTP_" + response.statusCode(), message);
            }

            try {
                JsonNode root = json.readTree(response.body());
                String statusText = root.path("status").asText("");
                String returnedId = root.path("data").path("document_id").asText("");
                if (returnedId.isBlank()) {
                    returnedId = root.path("document_id").asText("");
                }
                if (!"success".equalsIgnoreCase(statusText) || returnedId.isBlank()) {
                    return IngestResult.failure(
                            "INVALID_RAG_RECEIPT",
                            "AI Service không trả về xác nhận nạp tài liệu hợp lệ"
                    );
                }
                return IngestResult.ok(returnedId);
            } catch (Exception parseEx) {
                return IngestResult.failure(
                        "INVALID_RAG_RECEIPT",
                        "Phản hồi xác nhận từ AI Service không đúng định dạng JSON"
                );
            }
        } catch (HttpTimeoutException ex) {
            log.warn("[CommunityRAG] Ingest timed out: docId={}", payload.documentId());
            return IngestResult.failure("AI_TIMEOUT", "Kết nối tới AI Service vượt quá thời gian chờ");
        } catch (InterruptedException ex) {
            Thread.currentThread().interrupt();
            return IngestResult.failure("INTERRUPTED", "Tiến trình đồng bộ RAG bị gián đoạn");
        } catch (IOException ex) {
            log.warn("[CommunityRAG] Ingest network error: docId={}, error={}", payload.documentId(), ex.getMessage());
            return IngestResult.failure("AI_UNREACHABLE", "Không thể kết nối tới AI Service (" + endpoint.getHost() + ":" + endpoint.getPort() + ")");
        } catch (Exception ex) {
            log.warn("[CommunityRAG] Ingest unexpected error: docId={}, error={}", payload.documentId(), ex.getMessage());
            return IngestResult.failure("RAG_INGEST_ERROR", "Lỗi đồng bộ RAG: " + ex.getMessage());
        }
    }

    private String extractErrorDetail(String responseBody) {
        if (responseBody == null || responseBody.isBlank()) {
            return "";
        }
        try {
            JsonNode root = json.readTree(responseBody);
            String detail = root.path("detail").asText("");
            if (detail.isBlank()) {
                JsonNode errNode = root.path("error");
                if (errNode.isTextual()) {
                    detail = errNode.asText("");
                } else if (errNode.isObject()) {
                    detail = errNode.path("message").asText("");
                    if (detail.isBlank()) {
                        detail = errNode.path("code").asText("");
                    }
                }
            }
            if (detail.isBlank() && root.path("detail").isArray() && !root.path("detail").isEmpty()) {
                detail = root.path("detail").get(0).path("msg").asText("");
            }
            detail = detail.replaceAll("\\s+", " ").trim();
            return detail.length() > 240 ? detail.substring(0, 240) : detail;
        } catch (Exception ignored) {
            return "";
        }
    }
}
