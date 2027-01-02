package com.be.scamshield.external;

import com.be.scamshield.dto.admin.AdminAiThresholdPreviewResponse;
import com.be.scamshield.dto.admin.AdminAiThresholdStateResponse;
import com.be.scamshield.exception.BadRequestException;
import com.be.scamshield.exception.ResourceNotFoundException;
import com.sun.net.httpserver.HttpServer;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

import java.math.BigDecimal;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.atomic.AtomicReference;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class AiThresholdConfigClientTest {
    private final ObjectMapper json = new ObjectMapper();

    private String stateResponseJson(boolean wrapped) {
        String data = """
                {
                  "active": {
                    "version": 2,
                    "tier1_tau_low": 0.12,
                    "tier1_tau_high": 0.88,
                    "tier2_low_risk_threshold": 0.30,
                    "tier2_scam_risk_threshold": 0.72,
                    "reason": "Siết ngưỡng chuyển tầng Tier-1",
                    "action_type": "UPDATE",
                    "source_version": null,
                    "changed_by_user_id": 7,
                    "changed_by_name": "Admin A",
                    "is_active": true,
                    "created_at": "2026-12-20T10:15:30+00:00"
                  },
                  "defaults": {
                    "tier1_tau_low": 0.15,
                    "tier1_tau_high": 0.85,
                    "tier2_low_risk_threshold": 0.35,
                    "tier2_scam_risk_threshold": 0.65
                  },
                  "bounds": {
                    "tier1_tau_low_min": 0.01,
                    "tier1_tau_low_max": 0.45,
                    "tier1_tau_high_min": 0.55,
                    "tier1_tau_high_max": 0.99,
                    "tier1_min_gap": 0.10,
                    "tier2_low_risk_min": 0.05,
                    "tier2_low_risk_max": 0.50,
                    "tier2_scam_risk_min": 0.50,
                    "tier2_scam_risk_max": 0.95,
                    "tier2_min_gap": 0.05
                  },
                  "locked_calibration": {
                    "tier1_model_version": "visobert-v2.1",
                    "tier1_temperature": 1.35,
                    "tier2_unanimous_scam_threshold": 0.85,
                    "tier2_public_defender_max_veto": 0.15,
                    "tier2_public_defender_min_confidence": 0.70,
                    "tier2_early_exit_enabled": true,
                    "tier2_council_size": 3
                  },
                  "policy_version": "v2.0-2",
                  "is_default": false,
                  "versions": [
                    {
                      "version": 2,
                      "tier1_tau_low": 0.12,
                      "tier1_tau_high": 0.88,
                      "tier2_low_risk_threshold": 0.30,
                      "tier2_scam_risk_threshold": 0.72,
                      "reason": "Siết ngưỡng chuyển tầng Tier-1",
                      "action_type": "UPDATE",
                      "source_version": null,
                      "changed_by_user_id": 7,
                      "changed_by_name": "Admin A",
                      "is_active": true,
                      "created_at": "2026-12-20T10:15:30+00:00"
                    },
                    {
                      "version": 1,
                      "tier1_tau_low": 0.15,
                      "tier1_tau_high": 0.85,
                      "tier2_low_risk_threshold": 0.35,
                      "tier2_scam_risk_threshold": 0.65,
                      "reason": "Initial default",
                      "action_type": "DEFAULT",
                      "source_version": null,
                      "changed_by_user_id": null,
                      "changed_by_name": null,
                      "is_active": false,
                      "created_at": "2026-12-01T00:00:00+00:00"
                    }
                  ]
                }
                """;
        return wrapped ? "{\"status\":\"success\",\"data\":" + data + ",\"error\":null}" : data;
    }

    private String previewResponseJson() {
        return """
                {
                  "status": "success",
                  "data": {
                    "scam_probability": 0.86,
                    "latency_ms": 24.5,
                    "matched_cues": ["chuyển khoản ngay", "OTP"],
                    "url_threat_match": false,
                    "current_decision": {
                      "routing": "TIER1_SCAM_RISK",
                      "fastpath_verdict": "SCAM_RISK",
                      "guardrail_triggered": false,
                      "guardrail_reason": null,
                      "tau_low": 0.15,
                      "tau_high": 0.85
                    },
                    "candidate_decision": {
                      "routing": "ESCALATE_TIER2",
                      "fastpath_verdict": null,
                      "guardrail_triggered": true,
                      "guardrail_reason": "GRAY_ZONE",
                      "tau_low": 0.12,
                      "tau_high": 0.90
                    },
                    "routing_changed": true
                  },
                  "error": null
                }
                """;
    }

    @Test
    void parsesSnakeCaseStateAndPreviewResponsesAndSerializesCamelCase() {
        var client = new AiThresholdConfigClient(json, "http://localhost:8000", 1000, 1000, true, "test-token");

        AdminAiThresholdStateResponse state = client.parseState(stateResponseJson(true));
        assertThat(state.active().version()).isEqualTo(2);
        assertThat(state.active().tier1TauLow()).isEqualByComparingTo("0.12");
        assertThat(state.active().tier1TauHigh()).isEqualByComparingTo("0.88");
        assertThat(state.active().tier2LowRiskThreshold()).isEqualByComparingTo("0.30");
        assertThat(state.active().tier2ScamRiskThreshold()).isEqualByComparingTo("0.72");
        assertThat(state.active().actionType()).isEqualTo("UPDATE");
        assertThat(state.active().sourceVersion()).isNull();
        assertThat(state.active().changedByUserId()).isEqualTo(7L);
        assertThat(state.active().changedByName()).isEqualTo("Admin A");
        assertThat(state.active().isActive()).isTrue();
        assertThat(state.defaults().tier1TauLow()).isEqualByComparingTo("0.15");
        assertThat(state.bounds().tier1MinGap()).isEqualByComparingTo("0.10");
        assertThat(state.bounds().tier2MinGap()).isEqualByComparingTo("0.05");
        assertThat(state.lockedCalibration().tier1ModelVersion()).isEqualTo("visobert-v2.1");
        assertThat(state.lockedCalibration().tier2DefenderMaxVeto()).isEqualByComparingTo("0.15");
        assertThat(state.lockedCalibration().tier2DefenderMinConfidence()).isEqualByComparingTo("0.70");
        assertThat(state.lockedCalibration().guardrailsLocked()).isTrue();
        assertThat(state.policyVersion()).isEqualTo("v2.0-2");
        assertThat(state.isDefault()).isFalse();
        assertThat(state.versions()).hasSize(2);
        assertThat(state.versions().get(1).changedByUserId()).isNull();

        AdminAiThresholdStateResponse flatState = client.parseState(stateResponseJson(false));
        assertThat(flatState.active().version()).isEqualTo(2);

        JsonNode serializedState = json.readTree(json.writeValueAsString(state));
        assertThat(serializedState.has("isDefault")).isTrue();
        assertThat(serializedState.path("isDefault").asBoolean()).isFalse();
        assertThat(serializedState.path("active").has("isActive")).isTrue();
        assertThat(serializedState.path("active").path("isActive").asBoolean()).isTrue();
        assertThat(serializedState.path("lockedCalibration").path("tier1ModelVersion").asText())
                .isEqualTo("visobert-v2.1");

        AdminAiThresholdPreviewResponse preview = client.parsePreview(previewResponseJson());
        assertThat(preview.scamProbability()).isEqualByComparingTo("0.86");
        assertThat(preview.latencyMs()).isEqualByComparingTo("24.5");
        assertThat(preview.matchedCues()).containsExactly("chuyển khoản ngay", "OTP");
        assertThat(preview.urlThreatMatch()).isFalse();
        assertThat(preview.currentDecision().routing()).isEqualTo("TIER1_SCAM_RISK");
        assertThat(preview.currentDecision().fastpathVerdict()).isEqualTo("SCAM_RISK");
        assertThat(preview.candidateDecision().routing()).isEqualTo("ESCALATE_TIER2");
        assertThat(preview.candidateDecision().fastpathVerdict()).isNull();
        assertThat(preview.candidateDecision().guardrailTriggered()).isTrue();
        assertThat(preview.candidateDecision().guardrailReason()).isEqualTo("GRAY_ZONE");
        assertThat(preview.routingChanged()).isTrue();
    }

    @Test
    void sendsBearerAuthAndSnakeCasePayloadsForAllEndpoints() throws Exception {
        var server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        var lastMethod = new AtomicReference<String>();
        var lastPath = new AtomicReference<String>();
        var lastAuth = new AtomicReference<String>();
        var lastBody = new AtomicReference<String>();

        server.createContext("/api/v1/config/thresholds", exchange -> {
            lastMethod.set(exchange.getRequestMethod());
            lastPath.set(exchange.getRequestURI().getPath());
            lastAuth.set(exchange.getRequestHeaders().getFirst("Authorization"));
            lastBody.set(new String(exchange.getRequestBody().readAllBytes(), StandardCharsets.UTF_8));
            String responseBody = exchange.getRequestURI().getPath().endsWith("/preview")
                    ? previewResponseJson()
                    : stateResponseJson(true);
            byte[] bytes = responseBody.getBytes(StandardCharsets.UTF_8);
            exchange.sendResponseHeaders(200, bytes.length);
            exchange.getResponseBody().write(bytes);
            exchange.close();
        });
        server.start();
        try {
            var client = new AiThresholdConfigClient(
                    json, "http://127.0.0.1:" + server.getAddress().getPort(), 1000, 2000, true, "secret-token");

            var fetched = client.getState();
            assertThat(fetched.active().version()).isEqualTo(2);
            assertThat(lastMethod.get()).isEqualTo("GET");
            assertThat(lastPath.get()).isEqualTo("/api/v1/config/thresholds");
            assertThat(lastAuth.get()).isEqualTo("Bearer secret-token");

            client.update(
                    new BigDecimal("0.12"), new BigDecimal("0.88"),
                    new BigDecimal("0.30"), new BigDecimal("0.72"),
                    "Điều chỉnh ngưỡng", 7L, "Admin A");
            assertThat(lastMethod.get()).isEqualTo("PUT");
            assertThat(lastPath.get()).isEqualTo("/api/v1/config/thresholds");
            JsonNode updateBody = json.readTree(lastBody.get());
            assertThat(updateBody.path("tier1_tau_low").decimalValue()).isEqualByComparingTo("0.12");
            assertThat(updateBody.path("tier1_tau_high").decimalValue()).isEqualByComparingTo("0.88");
            assertThat(updateBody.path("tier2_low_risk_threshold").decimalValue()).isEqualByComparingTo("0.30");
            assertThat(updateBody.path("tier2_scam_risk_threshold").decimalValue()).isEqualByComparingTo("0.72");
            assertThat(updateBody.path("changed_by_user_id").asLong()).isEqualTo(7L);
            assertThat(updateBody.path("changed_by_name").asText()).isEqualTo("Admin A");

            client.reset("Khôi phục mặc định", 7L, "Admin A");
            assertThat(lastMethod.get()).isEqualTo("POST");
            assertThat(lastPath.get()).isEqualTo("/api/v1/config/thresholds/reset");

            client.rollback(1, "Quay lại bản 1", 7L, "Admin A");
            assertThat(lastMethod.get()).isEqualTo("POST");
            assertThat(lastPath.get()).isEqualTo("/api/v1/config/thresholds/1/rollback");

            var preview = client.preview("Tin nhắn thử nghiệm", new BigDecimal("0.12"), new BigDecimal("0.90"));
            assertThat(preview.routingChanged()).isTrue();
            assertThat(lastMethod.get()).isEqualTo("POST");
            assertThat(lastPath.get()).isEqualTo("/api/v1/config/thresholds/preview");
            JsonNode previewBody = json.readTree(lastBody.get());
            assertThat(previewBody.path("content").asText()).isEqualTo("Tin nhắn thử nghiệm");
            assertThat(previewBody.path("tier1_tau_low").decimalValue()).isEqualByComparingTo("0.12");
            assertThat(previewBody.path("tier1_tau_high").decimalValue()).isEqualByComparingTo("0.90");
        } finally {
            server.stop(0);
        }
    }

    @Test
    void mapsHttp400And422And404And503AndTimeoutAndMalformedJson() throws Exception {
        var server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        var nextStatus = new AtomicReference<>(400);
        var nextBody = new AtomicReference<>("{\"error\":\"Khoảng cách ngưỡng không hợp lệ\"}");
        var delayMs = new AtomicReference<>(0L);

        server.createContext("/api/v1/config/thresholds", exchange -> {
            long delay = delayMs.get();
            if (delay > 0) {
                try {
                    Thread.sleep(delay);
                } catch (InterruptedException ex) {
                    Thread.currentThread().interrupt();
                }
            }
            byte[] bytes = nextBody.get().getBytes(StandardCharsets.UTF_8);
            exchange.sendResponseHeaders(nextStatus.get(), bytes.length);
            exchange.getResponseBody().write(bytes);
            exchange.close();
        });
        server.start();
        try {
            var client = new AiThresholdConfigClient(
                    json, "http://127.0.0.1:" + server.getAddress().getPort(), 1000, 150, true, "test-token");

            assertThatThrownBy(client::getState)
                    .isInstanceOf(BadRequestException.class)
                    .hasMessage("Khoảng cách ngưỡng không hợp lệ");

            nextStatus.set(422);
            nextBody.set("{\"detail\":[{\"loc\":[\"body\",\"tier1_tau_low\"],\"msg\":\"Input should be >= 0.01\"}]}");
            assertThatThrownBy(client::getState)
                    .isInstanceOf(BadRequestException.class)
                    .hasMessage("Input should be >= 0.01");

            nextStatus.set(404);
            nextBody.set("{\"detail\":\"Version not found\"}");
            assertThatThrownBy(() -> client.rollback(99, "Rollback test", 1L, "Admin"))
                    .isInstanceOf(ResourceNotFoundException.class);

            nextStatus.set(401);
            nextBody.set("{\"error\":{\"code\":\"UNAUTHORIZED\"}}");
            assertThatThrownBy(client::getState)
                    .isInstanceOf(ResponseStatusException.class)
                    .extracting(ex -> ((ResponseStatusException) ex).getStatusCode())
                    .isEqualTo(HttpStatus.SERVICE_UNAVAILABLE);

            nextStatus.set(503);
            nextBody.set("{\"detail\":\"Database offline\"}");
            assertThatThrownBy(client::getState)
                    .isInstanceOf(ResponseStatusException.class)
                    .extracting(ex -> ((ResponseStatusException) ex).getStatusCode())
                    .isEqualTo(HttpStatus.SERVICE_UNAVAILABLE);

            nextStatus.set(200);
            nextBody.set("{\"status\":\"success\",\"data\":{}}");
            assertThatThrownBy(client::getState)
                    .isInstanceOf(ResponseStatusException.class)
                    .extracting(ex -> ((ResponseStatusException) ex).getStatusCode())
                    .isEqualTo(HttpStatus.SERVICE_UNAVAILABLE);

            delayMs.set(300L);
            nextStatus.set(200);
            nextBody.set(stateResponseJson(true));
            assertThatThrownBy(client::getState)
                    .isInstanceOf(ResponseStatusException.class)
                    .extracting(ex -> ((ResponseStatusException) ex).getStatusCode())
                    .isEqualTo(HttpStatus.SERVICE_UNAVAILABLE);
        } finally {
            server.stop(0);
        }
    }

    @Test
    void rejectsDisabledClientMissingTokenAndNonLoopbackHttp() {
        var disabled = new AiThresholdConfigClient(json, "http://localhost:8000", 1000, 1000, false, "");
        assertThatThrownBy(disabled::getState)
                .isInstanceOf(ResponseStatusException.class)
                .extracting(ex -> ((ResponseStatusException) ex).getStatusCode())
                .isEqualTo(HttpStatus.SERVICE_UNAVAILABLE);

        assertThatThrownBy(() -> new AiThresholdConfigClient(json, "http://localhost:8000", 1000, 1000, true, " "))
                .isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> new AiThresholdConfigClient(json, "http://example.com:8000", 1000, 1000, true, "tok"))
                .isInstanceOf(IllegalArgumentException.class);
    }
}
