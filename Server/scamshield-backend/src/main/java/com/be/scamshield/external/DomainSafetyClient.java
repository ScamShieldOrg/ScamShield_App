package com.be.scamshield.external;

import com.be.scamshield.config.DomainVerificationProperties;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Component;
import org.springframework.http.MediaType;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientResponseException;
import tools.jackson.databind.JsonNode;
import java.net.URI;
import java.util.*;

@Component @RequiredArgsConstructor @Slf4j
public class DomainSafetyClient {
    private final DomainVerificationProperties properties;
    private final RestClient domainSafetyRestClient;

    public enum DnsResult { MATCHED, NOT_FOUND, MISMATCH, UNAVAILABLE }
    public record SafetyResult(String status, List<String> threats) { }

    public DnsResult verifyTxt(String recordName, String expected) {
        long started = System.nanoTime();
        try {
            JsonNode root = domainSafetyRestClient.get().uri(builder -> builder.scheme("https").host("dns.google")
                    .path("/resolve").queryParam("name", recordName).queryParam("type", "TXT")
                    .queryParam("cd", "false").build()).retrieve().body(JsonNode.class);
            DnsResult result = evaluateDns(root, recordName, expected);
            logDnsResult(recordName, expected, root, result, started);
            return result;
        } catch (RuntimeException ex) {
            // Log transport/decoder categories, never TXT tokens, cookies or raw provider bodies.
            int httpStatus = ex instanceof RestClientResponseException http ? http.getStatusCode().value() : 0;
            log.warn("DNS TXT lookup failed: resolver=GooglePublicDNS record={} result=UNAVAILABLE httpStatus={} exception={} cause={} elapsedMs={}",
                    recordName, httpStatus, ex.getClass().getSimpleName(),
                    ex.getCause() == null ? "none" : ex.getCause().getClass().getSimpleName(), elapsedMs(started));
            return DnsResult.UNAVAILABLE;
        }
    }

    private static long elapsedMs(long started) { return (System.nanoTime() - started) / 1_000_000; }

    private void logDnsResult(String recordName, String expected, JsonNode root, DnsResult result, long started) {
        int txtRecords = 0, raw = 0, quoted = 0, invalid = 0;
        List<Integer> lengths = new ArrayList<>();
        JsonNode answers = root == null ? null : root.path("Answer");
        if (answers != null && answers.isArray()) {
            for (int i = 0; i < Math.min(answers.size(), 100); i++) {
                JsonNode answer = answers.get(i);
                if (answer.path("type").asInt(-1) != 16) continue;
                txtRecords++;
                if (!answer.path("data").isString()) { invalid++; continue; }
                String value = answer.path("data").asText();
                if (value.stripLeading().startsWith("\"")) quoted++; else raw++;
                String decoded = decodeTxt(value);
                if (decoded == null) invalid++; else if (lengths.size() < 8) lengths.add(decoded.length());
            }
        }
        var event = result == DnsResult.MATCHED ? log.atInfo() : log.atWarn();
        event.log("DNS TXT lookup completed: resolver=GooglePublicDNS record={} result={} rcode={} answers={} txtRecords={} rawTxt={} quotedTxt={} invalidTxt={} expectedLength={} txtLengths={} elapsedMs={}",
                recordName, result, root == null ? -1 : root.path("Status").asInt(-1),
                answers != null && answers.isArray() ? answers.size() : 0, txtRecords, raw, quoted, invalid,
                expected.length(), lengths, elapsedMs(started));
    }

    static DnsResult evaluateDns(JsonNode root, String name, String expected) {
        if (root == null || !root.path("Status").isIntegralNumber() || root.path("TC").asBoolean(false)) return DnsResult.UNAVAILABLE;
        int status = root.path("Status").asInt();
        if (status == 3) return DnsResult.NOT_FOUND;
        if (status != 0) return DnsResult.UNAVAILABLE;
        JsonNode answers = root.path("Answer");
        if (answers.isMissingNode()) return DnsResult.NOT_FOUND;
        if (!answers.isArray() || answers.size() > 100) return DnsResult.UNAVAILABLE;
        String current = normalizeName(name);
        Set<String> seen = new HashSet<>();
        for (int depth = 0; depth < 8; depth++) {
            if (!seen.add(current)) return DnsResult.UNAVAILABLE;
            boolean hasTxt = false;
            boolean malformedTxt = false;
            String alias = null;
            for (JsonNode answer : answers) {
                if (!answer.path("name").isString()
                        || !current.equals(normalizeName(answer.path("name").asText()))) continue;
                int type = answer.path("type").asInt(-1);
                if (type == 16) {
                    String decoded = answer.path("data").isString() ? decodeTxt(answer.path("data").asText()) : null;
                    if (decoded == null) { malformedTxt = true; continue; }
                    hasTxt = true;
                    if (expected.equals(decoded)) return DnsResult.MATCHED;
                } else if (type == 5 && answer.path("data").isString()) alias = normalizeName(answer.path("data").asText());
            }
            if (malformedTxt) return DnsResult.UNAVAILABLE;
            if (hasTxt) return DnsResult.MISMATCH;
            if (alias == null) return DnsResult.NOT_FOUND;
            current = alias;
        }
        return DnsResult.UNAVAILABLE;
    }

    private static String normalizeName(String value) {
        return value.replaceAll("\\.$", "").toLowerCase(Locale.ROOT);
    }

    /** Google JSON can contain decoded raw TXT or DNS presentation strings with quoted chunks. */
    static String decodeTxt(String data) {
        if (data.length() > 4096) return null;
        // Keep raw content byte-for-byte: do not trim, unescape or lowercase verification values.
        // JSON's delimiting quotes are already removed by Jackson and are not DNS presentation quotes.
        if (!data.stripLeading().startsWith("\"")) return data;
        StringBuilder result = new StringBuilder();
        int i = 0;
        while (i < data.length()) {
            while (i < data.length() && Character.isWhitespace(data.charAt(i))) i++;
            if (i == data.length()) break;
            if (data.charAt(i++) != '"') return null;
            boolean closed = false;
            while (i < data.length()) {
                char c = data.charAt(i++);
                if (c == '"') { closed = true; break; }
                if (c == '\\') {
                    if (i == data.length()) return null;
                    if (i + 2 < data.length() && data.substring(i, i + 3).matches("[0-9]{3}")) {
                        int code = Integer.parseInt(data.substring(i, i + 3));
                        if (code > 255) return null;
                        result.append((char) code); i += 3; continue;
                    }
                    c = data.charAt(i++);
                }
                result.append(c);
            }
            if (!closed) return null;
        }
        return result.toString();
    }

    public String providerLabel() {
        boolean hasSafeBrowsing = isSafeBrowsingConfigured();
        boolean hasChongLuaDao = isChongLuaDaoConfigured();
        if (hasSafeBrowsing && hasChongLuaDao) {
            return "Google Safe Browsing + ChongLuaDao";
        }
        if (hasSafeBrowsing) {
            return "Google Safe Browsing";
        }
        if (hasChongLuaDao) {
            return "ChongLuaDao";
        }
        return "Kiểm tra an toàn tên miền";
    }

    private boolean isSafeBrowsingConfigured() {
        return properties.isSafeBrowsingEnabled()
                && properties.getSafeBrowsingApiKey() != null
                && !properties.getSafeBrowsingApiKey().isBlank();
    }

    private boolean isChongLuaDaoConfigured() {
        return properties.isChongluadaoEnabled()
                && properties.getChongluadaoApiKey() != null
                && !properties.getChongluadaoApiKey().isBlank();
    }

    public SafetyResult checkSafety(String domain) {
        List<SafetyResult> configuredResults = new ArrayList<>(2);
        if (isSafeBrowsingConfigured()) {
            configuredResults.add(checkGoogleSafeBrowsing(domain));
        }
        if (isChongLuaDaoConfigured()) {
            configuredResults.add(checkChongLuaDao(domain));
        }
        return combineSafetyResults(configuredResults.toArray(SafetyResult[]::new));
    }

    static SafetyResult combineSafetyResults(SafetyResult... results) {
        if (results == null || results.length == 0) {
            return new SafetyResult("UNAVAILABLE", List.of());
        }
        Set<String> threats = new TreeSet<>();
        boolean anyUnavailable = false;
        boolean anyNoMatch = false;
        for (SafetyResult result : results) {
            if (result == null) {
                anyUnavailable = true;
                continue;
            }
            if ("MATCH".equals(result.status())) {
                threats.addAll(result.threats());
            } else if ("NO_MATCH".equals(result.status())) {
                anyNoMatch = true;
            } else {
                anyUnavailable = true;
            }
        }
        if (!threats.isEmpty()) {
            return new SafetyResult("MATCH", List.copyOf(threats));
        }
        if (anyUnavailable) {
            return new SafetyResult("UNAVAILABLE", List.of());
        }
        if (anyNoMatch) {
            return new SafetyResult("NO_MATCH", List.of());
        }
        return new SafetyResult("UNAVAILABLE", List.of());
    }

    static boolean isAllowedChongLuaDaoEndpoint(String rawUrl) {
        if (rawUrl == null || rawUrl.isBlank()) {
            return false;
        }
        try {
            URI uri = URI.create(rawUrl.trim());
            String scheme = uri.getScheme();
            String host = uri.getHost();
            if (scheme == null || host == null || host.isBlank()
                    || uri.getUserInfo() != null || uri.getFragment() != null) {
                return false;
            }
            if ("https".equalsIgnoreCase(scheme)) {
                return true;
            }
            if ("http".equalsIgnoreCase(scheme)) {
                return host.equalsIgnoreCase("localhost")
                        || host.equals("127.0.0.1")
                        || host.equals("::1")
                        || host.equals("[::1]");
            }
            return false;
        } catch (IllegalArgumentException ex) {
            return false;
        }
    }

    private SafetyResult checkGoogleSafeBrowsing(String domain) {
        if (!isSafeBrowsingConfigured()) {
            return new SafetyResult("UNAVAILABLE", List.of());
        }
        try {
            List<String> urls = List.of("https://" + domain + "/", "http://" + domain + "/");
            JsonNode root = domainSafetyRestClient.post().uri(builder -> builder.scheme("https").host("safebrowsing.googleapis.com")
                    .path("/v4/threatMatches:find").queryParam("key", properties.getSafeBrowsingApiKey()).build())
                    .contentType(MediaType.APPLICATION_JSON)
                    .body(Map.of("client", Map.of("clientId", "scamshield", "clientVersion", "1.0"),
                            "threatInfo", Map.of("threatTypes", List.of("MALWARE", "SOCIAL_ENGINEERING", "UNWANTED_SOFTWARE", "POTENTIALLY_HARMFUL_APPLICATION"),
                                    "platformTypes", List.of("ANY_PLATFORM"), "threatEntryTypes", List.of("URL"),
                                    "threatEntries", urls.stream().map(url -> Map.of("url", url)).toList())))
                    .retrieve().body(JsonNode.class);
            return evaluateSafety(root, urls);
        } catch (RuntimeException ex) {
            // Never log provider request URLs: they include the API key.
            return new SafetyResult("UNAVAILABLE", List.of());
        }
    }

    SafetyResult checkChongLuaDao(String domain) {
        if (!isChongLuaDaoConfigured()) {
            return new SafetyResult("UNAVAILABLE", List.of());
        }
        String endpoint = properties.getChongluadaoApiUrl();
        if (endpoint == null || endpoint.isBlank()) {
            endpoint = "https://feeds.chongluadao.vn/external/checkurl";
        }
        if (!isAllowedChongLuaDaoEndpoint(endpoint)) {
            log.warn("ChongLuaDao domain safety lookup rejected disallowed endpoint scheme for domain={}", domain);
            return new SafetyResult("UNAVAILABLE", List.of());
        }
        long started = System.nanoTime();
        try {
            JsonNode root = domainSafetyRestClient.post()
                    .uri(endpoint.trim())
                    .contentType(MediaType.APPLICATION_JSON)
                    .header("X-API-Key", properties.getChongluadaoApiKey().trim())
                    .body(Map.of("url", "https://" + domain + "/"))
                    .retrieve()
                    .body(JsonNode.class);
            SafetyResult result = evaluateChongLuaDao(root);
            log.info("ChongLuaDao domain safety lookup completed: domain={} result={} elapsedMs={}",
                    domain, result.status(), elapsedMs(started));
            return result;
        } catch (RuntimeException ex) {
            int httpStatus = ex instanceof RestClientResponseException http ? http.getStatusCode().value() : 0;
            // Never log API keys or raw provider bodies.
            log.warn("ChongLuaDao domain safety lookup failed: domain={} httpStatus={} exception={} elapsedMs={}",
                    domain, httpStatus, ex.getClass().getSimpleName(), elapsedMs(started));
            return new SafetyResult("UNAVAILABLE", List.of());
        }
    }

    static SafetyResult evaluateChongLuaDao(JsonNode root) {
        if (root == null || !root.isObject()) {
            return new SafetyResult("UNAVAILABLE", List.of());
        }
        String verdict = root.path("result").asText("").trim().toLowerCase(Locale.ROOT);
        if ("malicious".equals(verdict)) {
            return new SafetyResult("MATCH", List.of("CHONGLUADAO_MALICIOUS"));
        }
        if ("safe".equals(verdict) || "no result".equals(verdict)) {
            return new SafetyResult("NO_MATCH", List.of());
        }
        return new SafetyResult("UNAVAILABLE", List.of());
    }

    static SafetyResult evaluateSafety(JsonNode root, List<String> urls) {
        if (root == null || !root.isObject()) return new SafetyResult("UNAVAILABLE", List.of());
        JsonNode matches = root.path("matches");
        if (matches.isMissingNode() && root.isEmpty()) return new SafetyResult("NO_MATCH", List.of());
        if (!matches.isArray() || matches.size() > 1000) return new SafetyResult("UNAVAILABLE", List.of());
        Set<String> threats = new TreeSet<>();
        Set<String> allowed = Set.of("MALWARE", "SOCIAL_ENGINEERING", "UNWANTED_SOFTWARE", "POTENTIALLY_HARMFUL_APPLICATION");
        for (JsonNode match : matches) {
            String type = match.path("threatType").asText("");
            if (!allowed.contains(type) || !urls.contains(match.path("threat").path("url").asText(""))) {
                return new SafetyResult("UNAVAILABLE", List.of());
            }
            threats.add(type);
        }
        return new SafetyResult(threats.isEmpty() ? "NO_MATCH" : "MATCH", List.copyOf(threats));
    }
}
