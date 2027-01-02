package com.be.scamshield.external;

import com.be.scamshield.dto.admin.AdminAiThresholdPreviewResponse;
import com.be.scamshield.dto.admin.AdminAiThresholdStateResponse;
import com.be.scamshield.exception.BadRequestException;
import com.be.scamshield.exception.ResourceNotFoundException;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;
import org.springframework.web.server.ResponseStatusException;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

import java.io.IOException;
import java.math.BigDecimal;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.net.http.HttpTimeoutException;
import java.time.Duration;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

@Component
@Slf4j
public class AiThresholdConfigClient {
    private static final String DISABLED_MESSAGE = "Dịch vụ AI Pipeline hiện đang tắt.";
    private static final String NOT_FOUND_MESSAGE = "Không tìm thấy phiên bản cấu hình ngưỡng được yêu cầu.";
    private static final String UNAVAILABLE_MESSAGE =
            "Không thể kết nối hoặc đồng bộ cấu hình với AI Pipeline. Vui lòng thử lại sau.";
    private static final String DEFAULT_BAD_REQUEST_MESSAGE = "Dữ liệu cấu hình ngưỡng AI không hợp lệ.";

    private final ObjectMapper json;
    private final HttpClient http;
    private final String baseEndpoint;
    private final Duration timeout;
    private final boolean enabled;
    private final String token;

    public AiThresholdConfigClient(
            ObjectMapper json,
            @Value("${app.scam-check.ai.base-url:http://localhost:8000}") String baseUrl,
            @Value("${app.scam-check.ai.connect-timeout-ms:2000}") long connectTimeout,
            @Value("${app.scam-check.ai.request-timeout-ms:60000}") long requestTimeout,
            @Value("${app.scam-check.ai.enabled:true}") boolean enabled,
            @Value("${app.scam-check.ai.token:}") String token) {
        this.json = json;
        if (enabled && (token == null || token.isBlank())) {
            throw new IllegalArgumentException("SCAM_CHECK_AI_TOKEN is required when AI scanning is enabled");
        }
        this.token = token;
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
        this.baseEndpoint = base.toString().replaceAll("/+$", "") + "/api/v1/config/thresholds";
        this.timeout = Duration.ofMillis(requestTimeout);
        this.enabled = enabled;
    }

    public AdminAiThresholdStateResponse getState() {
        String body = execute("GET", "", null, "GET_THRESHOLDS");
        return parseState(body);
    }

    public AdminAiThresholdStateResponse update(
            BigDecimal t1Low,
            BigDecimal t1High,
            BigDecimal t2Low,
            BigDecimal t2High,
            String reason,
            Long userId,
            String userName) {
        Map<String, Object> payload = new LinkedHashMap<>();
        payload.put("tier1_tau_low", t1Low);
        payload.put("tier1_tau_high", t1High);
        payload.put("tier2_low_risk_threshold", t2Low);
        payload.put("tier2_scam_risk_threshold", t2High);
        payload.put("reason", reason);
        payload.put("changed_by_user_id", userId);
        payload.put("changed_by_name", userName);
        String body = execute("PUT", "", payload, "UPDATE_THRESHOLDS");
        return parseState(body);
    }

    public AdminAiThresholdStateResponse reset(String reason, Long userId, String userName) {
        Map<String, Object> payload = new LinkedHashMap<>();
        payload.put("reason", reason);
        payload.put("changed_by_user_id", userId);
        payload.put("changed_by_name", userName);
        String body = execute("POST", "/reset", payload, "RESET_THRESHOLDS");
        return parseState(body);
    }

    public AdminAiThresholdStateResponse rollback(int version, String reason, Long userId, String userName) {
        Map<String, Object> payload = new LinkedHashMap<>();
        payload.put("reason", reason);
        payload.put("changed_by_user_id", userId);
        payload.put("changed_by_name", userName);
        String body = execute("POST", "/" + version + "/rollback", payload, "ROLLBACK_THRESHOLDS");
        return parseState(body);
    }

    public AdminAiThresholdPreviewResponse preview(String message, BigDecimal t1Low, BigDecimal t1High) {
        Map<String, Object> payload = new LinkedHashMap<>();
        payload.put("content", message);
        payload.put("tier1_tau_low", t1Low);
        payload.put("tier1_tau_high", t1High);
        String body = execute("POST", "/preview", payload, "PREVIEW_THRESHOLDS");
        return parsePreview(body);
    }

    private String execute(String method, String pathSuffix, Map<String, Object> payload, String operation) {
        if (!enabled) {
            log.warn("AI threshold config call skipped: operation={}, reason=AI_DISABLED", operation);
            throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, DISABLED_MESSAGE);
        }
        long started = System.nanoTime();
        URI target = URI.create(baseEndpoint + pathSuffix);
        try {
            HttpRequest.Builder builder = HttpRequest.newBuilder(target)
                    .timeout(timeout)
                    .header("Authorization", "Bearer " + token);
            if ("GET".equals(method)) {
                builder.GET();
            } else {
                String serialized = json.writeValueAsString(payload == null ? Map.of() : payload);
                builder.header("Content-Type", "application/json");
                HttpRequest.BodyPublisher bodyPublisher = HttpRequest.BodyPublishers.ofString(serialized);
                if ("PUT".equals(method)) {
                    builder.PUT(bodyPublisher);
                } else {
                    builder.POST(bodyPublisher);
                }
            }

            HttpResponse<String> response = http.send(builder.build(), HttpResponse.BodyHandlers.ofString());
            int status = response.statusCode();
            long elapsedMs = (System.nanoTime() - started) / 1_000_000;

            if (status >= 200 && status < 300) {
                log.info("AI threshold config request succeeded: operation={}, httpStatus={}, elapsedMs={}",
                        operation, status, elapsedMs);
                return response.body();
            }
            if (status == 400 || status == 422) {
                log.warn("AI threshold config rejected: operation={}, httpStatus={}, elapsedMs={}",
                        operation, status, elapsedMs);
                throw new BadRequestException(extractValidationDetail(response.body()));
            }
            if (status == 404) {
                log.warn("AI threshold config not found: operation={}, httpStatus={}, elapsedMs={}",
                        operation, status, elapsedMs);
                throw new ResourceNotFoundException(NOT_FOUND_MESSAGE);
            }
            log.warn("AI threshold config HTTP failure: operation={}, httpStatus={}, elapsedMs={}",
                    operation, status, elapsedMs);
            throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, UNAVAILABLE_MESSAGE);
        } catch (BadRequestException | ResourceNotFoundException | ResponseStatusException ex) {
            throw ex;
        } catch (HttpTimeoutException ex) {
            log.warn("AI threshold config timed out: operation={}, errorType={}, elapsedMs={}",
                    operation, ex.getClass().getSimpleName(), (System.nanoTime() - started) / 1_000_000);
            throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, UNAVAILABLE_MESSAGE);
        } catch (InterruptedException ex) {
            Thread.currentThread().interrupt();
            log.warn("AI threshold config interrupted: operation={}, errorType={}",
                    operation, ex.getClass().getSimpleName());
            throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, UNAVAILABLE_MESSAGE);
        } catch (IOException ex) {
            log.warn("AI threshold config network failure: operation={}, errorType={}, elapsedMs={}",
                    operation, ex.getClass().getSimpleName(), (System.nanoTime() - started) / 1_000_000);
            throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, UNAVAILABLE_MESSAGE);
        } catch (Exception ex) {
            log.warn("AI threshold config request failed: operation={}, errorType={}, elapsedMs={}",
                    operation, ex.getClass().getSimpleName(), (System.nanoTime() - started) / 1_000_000);
            throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, UNAVAILABLE_MESSAGE);
        }
    }

    AdminAiThresholdStateResponse parseState(String body) {
        try {
            JsonNode data = unwrapData(body);
            var active = parseVersionItem(requiredObject(data, "active"));
            var defaults = parseThresholdValues(requiredObject(data, "defaults"));
            var bounds = parseThresholdBounds(requiredObject(data, "bounds"));
            var locked = parseLockedCalibration(requiredObject(data, "locked_calibration"));
            String policyVersion = requiredText(data, "policy_version");
            boolean isDefault = requiredBoolean(data, "is_default");

            List<AdminAiThresholdStateResponse.VersionItem> versions = new ArrayList<>();
            JsonNode versionsNode = data.path("versions");
            if (!versionsNode.isMissingNode() && !versionsNode.isNull()) {
                if (!versionsNode.isArray()) {
                    throw new IllegalStateException("INVALID_VERSIONS_ARRAY");
                }
                for (JsonNode item : versionsNode) {
                    if (!item.isObject()) {
                        throw new IllegalStateException("INVALID_VERSION_ITEM");
                    }
                    versions.add(parseVersionItem(item));
                }
            }
            return new AdminAiThresholdStateResponse(
                    active, defaults, bounds, locked, policyVersion, isDefault, List.copyOf(versions));
        } catch (Exception ex) {
            log.warn("AI threshold state parse failed: errorType={}", ex.getClass().getSimpleName());
            throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, UNAVAILABLE_MESSAGE);
        }
    }

    AdminAiThresholdPreviewResponse parsePreview(String body) {
        try {
            JsonNode data = unwrapData(body);
            BigDecimal scamProbability = requiredDecimal(data, "scam_probability");
            BigDecimal latencyMs = requiredDecimal(data, "latency_ms");
            List<String> matchedCues = new ArrayList<>();
            JsonNode cuesNode = data.path("matched_cues");
            if (!cuesNode.isMissingNode() && !cuesNode.isNull()) {
                if (!cuesNode.isArray()) {
                    throw new IllegalStateException("INVALID_MATCHED_CUES");
                }
                for (JsonNode cue : cuesNode) {
                    if (!cue.isTextual()) {
                        throw new IllegalStateException("INVALID_MATCHED_CUE_ITEM");
                    }
                    matchedCues.add(cue.asText());
                }
            }
            boolean urlThreatMatch = requiredBoolean(data, "url_threat_match");
            var currentDecision = parseTier1Decision(requiredObject(data, "current_decision"));
            var candidateDecision = parseTier1Decision(requiredObject(data, "candidate_decision"));
            boolean routingChanged = requiredBoolean(data, "routing_changed");

            return new AdminAiThresholdPreviewResponse(
                    scamProbability, latencyMs, List.copyOf(matchedCues), urlThreatMatch,
                    currentDecision, candidateDecision, routingChanged);
        } catch (Exception ex) {
            log.warn("AI threshold preview parse failed: errorType={}", ex.getClass().getSimpleName());
            throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, UNAVAILABLE_MESSAGE);
        }
    }

    private JsonNode unwrapData(String body) {
        JsonNode root = json.readTree(body);
        if (!root.isObject()) {
            throw new IllegalStateException("RESPONSE_NOT_OBJECT");
        }
        JsonNode statusNode = root.path("status");
        if (!statusNode.isMissingNode() && !statusNode.isNull() && !"success".equals(statusNode.asText())) {
            throw new IllegalStateException("AI_STATUS_NOT_SUCCESS");
        }
        JsonNode errorNode = root.path("error");
        if (!errorNode.isMissingNode() && !errorNode.isNull()) {
            throw new IllegalStateException("AI_UNEXPECTED_ERROR");
        }
        JsonNode data = root.path("data");
        return data.isObject() ? data : root;
    }

    private AdminAiThresholdStateResponse.VersionItem parseVersionItem(JsonNode node) {
        return new AdminAiThresholdStateResponse.VersionItem(
                requiredInt(node, "version"),
                requiredDecimal(node, "tier1_tau_low"),
                requiredDecimal(node, "tier1_tau_high"),
                requiredDecimal(node, "tier2_low_risk_threshold"),
                requiredDecimal(node, "tier2_scam_risk_threshold"),
                optionalText(node, "reason"),
                optionalText(node, "action_type"),
                optionalInt(node, "source_version"),
                optionalLong(node, "changed_by_user_id"),
                optionalText(node, "changed_by_name"),
                requiredBoolean(node, "is_active"),
                optionalText(node, "created_at"));
    }

    private AdminAiThresholdStateResponse.ThresholdValues parseThresholdValues(JsonNode node) {
        return new AdminAiThresholdStateResponse.ThresholdValues(
                requiredDecimal(node, "tier1_tau_low"),
                requiredDecimal(node, "tier1_tau_high"),
                requiredDecimal(node, "tier2_low_risk_threshold"),
                requiredDecimal(node, "tier2_scam_risk_threshold"));
    }

    private AdminAiThresholdStateResponse.ThresholdBounds parseThresholdBounds(JsonNode node) {
        return new AdminAiThresholdStateResponse.ThresholdBounds(
                requiredDecimal(node, "tier1_tau_low_min"),
                requiredDecimal(node, "tier1_tau_low_max"),
                requiredDecimal(node, "tier1_tau_high_min"),
                requiredDecimal(node, "tier1_tau_high_max"),
                requiredDecimal(node, "tier1_min_gap"),
                requiredDecimal(node, "tier2_low_risk_min"),
                requiredDecimal(node, "tier2_low_risk_max"),
                requiredDecimal(node, "tier2_scam_risk_min"),
                requiredDecimal(node, "tier2_scam_risk_max"),
                requiredDecimal(node, "tier2_min_gap"));
    }

    private AdminAiThresholdStateResponse.LockedCalibration parseLockedCalibration(JsonNode node) {
        String modelVersion = optionalText(node, "tier1_model_version");
        boolean guardrailsLocked = node.path("guardrails_locked").isBoolean()
                ? node.path("guardrails_locked").asBoolean()
                : true;
        return new AdminAiThresholdStateResponse.LockedCalibration(
                modelVersion == null || modelVersion.isBlank() ? "unknown" : modelVersion,
                requiredDecimal(node, "tier1_temperature"),
                requiredDecimal(node, "tier2_unanimous_scam_threshold"),
                firstRequiredDecimal(node, "tier2_defender_max_veto", "tier2_public_defender_max_veto"),
                firstRequiredDecimal(node, "tier2_defender_min_confidence", "tier2_public_defender_min_confidence"),
                guardrailsLocked);
    }

    private AdminAiThresholdPreviewResponse.Tier1Decision parseTier1Decision(JsonNode node) {
        return new AdminAiThresholdPreviewResponse.Tier1Decision(
                requiredText(node, "routing"),
                optionalText(node, "fastpath_verdict"),
                requiredBoolean(node, "guardrail_triggered"),
                optionalText(node, "guardrail_reason"),
                requiredDecimal(node, "tau_low"),
                requiredDecimal(node, "tau_high"));
    }

    private String extractValidationDetail(String body) {
        if (body == null || body.isBlank()) {
            return DEFAULT_BAD_REQUEST_MESSAGE;
        }
        try {
            JsonNode root = json.readTree(body);
            JsonNode error = root.path("error");
            if (error.isTextual() && !error.asText().isBlank()) {
                return error.asText().trim();
            }
            if (error.isObject()) {
                String message = error.path("message").asText("");
                if (!message.isBlank()) {
                    return message.trim();
                }
            }
            JsonNode detail = root.path("detail");
            if (detail.isTextual() && !detail.asText().isBlank()) {
                return detail.asText().trim();
            }
            if (detail.isArray() && !detail.isEmpty()) {
                String msg = detail.get(0).path("msg").asText("");
                if (!msg.isBlank()) {
                    return msg.trim();
                }
            }
        } catch (Exception ignored) {
            return DEFAULT_BAD_REQUEST_MESSAGE;
        }
        return DEFAULT_BAD_REQUEST_MESSAGE;
    }

    private JsonNode requiredObject(JsonNode parent, String field) {
        JsonNode node = parent.path(field);
        if (!node.isObject()) {
            throw new IllegalStateException("MISSING_OBJECT:" + field);
        }
        return node;
    }

    private BigDecimal requiredDecimal(JsonNode parent, String field) {
        JsonNode node = parent.path(field);
        if (!node.isNumber()) {
            throw new IllegalStateException("MISSING_NUMBER:" + field);
        }
        return node.decimalValue();
    }

    private BigDecimal firstRequiredDecimal(JsonNode parent, String primary, String fallback) {
        JsonNode first = parent.path(primary);
        if (first.isNumber()) {
            return first.decimalValue();
        }
        return requiredDecimal(parent, fallback);
    }

    private int requiredInt(JsonNode parent, String field) {
        JsonNode node = parent.path(field);
        if (!node.isIntegralNumber()) {
            throw new IllegalStateException("MISSING_INT:" + field);
        }
        return node.asInt();
    }

    private String requiredText(JsonNode parent, String field) {
        JsonNode node = parent.path(field);
        if (!node.isTextual() || node.asText().isBlank()) {
            throw new IllegalStateException("MISSING_TEXT:" + field);
        }
        return node.asText();
    }

    private boolean requiredBoolean(JsonNode parent, String field) {
        JsonNode node = parent.path(field);
        if (!node.isBoolean()) {
            throw new IllegalStateException("MISSING_BOOLEAN:" + field);
        }
        return node.asBoolean();
    }

    private String optionalText(JsonNode parent, String field) {
        JsonNode node = parent.path(field);
        return (node.isMissingNode() || node.isNull()) ? null : node.asText();
    }

    private Integer optionalInt(JsonNode parent, String field) {
        JsonNode node = parent.path(field);
        if (node.isMissingNode() || node.isNull()) {
            return null;
        }
        if (!node.isIntegralNumber()) {
            throw new IllegalStateException("INVALID_INT:" + field);
        }
        return node.asInt();
    }

    private Long optionalLong(JsonNode parent, String field) {
        JsonNode node = parent.path(field);
        if (node.isMissingNode() || node.isNull()) {
            return null;
        }
        if (!node.isIntegralNumber()) {
            throw new IllegalStateException("INVALID_LONG:" + field);
        }
        return node.asLong();
    }
}
