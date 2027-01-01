package com.be.scamshield.external;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.springframework.boot.test.system.CapturedOutput;
import org.springframework.boot.test.system.OutputCaptureExtension;
import org.springframework.http.MediaType;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.web.client.RestClient;
import com.be.scamshield.config.DomainVerificationProperties;
import tools.jackson.databind.ObjectMapper;
import java.net.SocketTimeoutException;
import java.util.List;
import static org.assertj.core.api.Assertions.*;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.header;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.method;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.queryParam;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.requestTo;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withSuccess;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withException;
import org.springframework.http.HttpMethod;

@ExtendWith(OutputCaptureExtension.class)
class DomainSafetyClientTest {
    private final ObjectMapper mapper = new ObjectMapper();

    @Test void rawGoogleTxtResponseMatchesExactlyWithoutPresentationQuotes() {
        String expected = "scamshield-verification=" + "A_0-aZ".repeat(7);
        var root = mapper.createObjectNode().put("Status", 0);
        root.putArray("Answer").addObject().put("name", "_test.example.").put("type", 16).put("data", expected);
        assertThat(DomainSafetyClient.evaluateDns(root, "_test.example", expected)).isEqualTo(DomainSafetyClient.DnsResult.MATCHED);
        assertThat(DomainSafetyClient.evaluateDns(root, "_test.example", expected.toLowerCase())).isEqualTo(DomainSafetyClient.DnsResult.MISMATCH);
        assertThat(DomainSafetyClient.decodeTxt(" " + expected)).isEqualTo(" " + expected);
        assertThat(DomainSafetyClient.decodeTxt(expected + " ")).isEqualTo(expected + " ");
        assertThat(DomainSafetyClient.decodeTxt("a\\098c")).isEqualTo("a\\098c");
    }

    @Test void quotedAndRawTxtCanCoexistAndOneMatchingRecordIsEnough() {
        var root = mapper.readTree("""
            {"Status":0,"Answer":[{"name":"_test.example.","type":16,"data":"another-token"},
            {"name":"_test.example.","type":16,"data":"\\\"correct-\\\" \\\"token\\\""}]}
            """);
        assertThat(DomainSafetyClient.evaluateDns(root, "_test.example", "correct-token")).isEqualTo(DomainSafetyClient.DnsResult.MATCHED);
    }

    @Test void malformedTxtIsProviderFailureRatherThanUserMismatch() {
        var root = mapper.createObjectNode().put("Status", 0);
        root.putArray("Answer").addObject().put("name", "_test.example.").put("type", 16).put("data", "\"unterminated");
        assertThat(DomainSafetyClient.evaluateDns(root, "_test.example", "expected")).isEqualTo(DomainSafetyClient.DnsResult.UNAVAILABLE);
    }

    @Test void realHttpConverterAcceptsGoogleRawResponseAndLogsSafeDiagnostics(CapturedOutput output) {
        String expected = "scamshield-verification=synthetic-regression-token";
        var root = mapper.createObjectNode().put("Status", 0).put("TC", false);
        root.putArray("Answer").addObject().put("name", "_test.example.").put("type", 16).put("TTL", 3600).put("data", expected);
        var builder = RestClient.builder();
        var server = MockRestServiceServer.bindTo(builder).build();
        server.expect(queryParam("name", "_test.example")).andExpect(queryParam("type", "TXT"))
                .andRespond(withSuccess(mapper.writeValueAsString(root), MediaType.APPLICATION_JSON));
        var client = new DomainSafetyClient(new DomainVerificationProperties(), builder.build());
        assertThat(client.verifyTxt("_test.example", expected)).isEqualTo(DomainSafetyClient.DnsResult.MATCHED);
        server.verify();
        assertThat(output.getAll()).contains("DNS TXT lookup completed", "result=MATCHED", "rcode=0", "rawTxt=1", "quotedTxt=0")
                .doesNotContain(expected);
    }

    @Test void transportTimeoutAndMismatchBothProduceDiagnosticLogs(CapturedOutput output) {
        var builder = RestClient.builder();
        var server = MockRestServiceServer.bindTo(builder).build();
        server.expect(queryParam("name", "_test.example")).andRespond(withException(new SocketTimeoutException("synthetic timeout")));
        var client = new DomainSafetyClient(new DomainVerificationProperties(), builder.build());
        assertThat(client.verifyTxt("_test.example", "expected-token")).isEqualTo(DomainSafetyClient.DnsResult.UNAVAILABLE);
        server.verify();
        assertThat(output.getAll()).contains("DNS TXT lookup failed", "result=UNAVAILABLE", "SocketTimeoutException");

        var otherBuilder = RestClient.builder();
        var otherServer = MockRestServiceServer.bindTo(otherBuilder).build();
        otherServer.expect(queryParam("name", "_test.example")).andRespond(withSuccess("""
            {"Status":0,"Answer":[{"name":"_test.example.","type":16,"data":"different-token"}]}
            """, MediaType.APPLICATION_JSON));
        var otherClient = new DomainSafetyClient(new DomainVerificationProperties(), otherBuilder.build());
        assertThat(otherClient.verifyTxt("_test.example", "expected-token")).isEqualTo(DomainSafetyClient.DnsResult.MISMATCH);
        otherServer.verify();
        assertThat(output.getAll()).contains("result=MISMATCH", "txtRecords=1")
                .doesNotContain("expected-token", "different-token");
    }

    @Test void concatenatesChunksWithinOneTxtButNotAcrossDifferentRecords() {
        assertThat(DomainSafetyClient.decodeTxt("\"scamshield-\" \"verification=abc\"")).isEqualTo("scamshield-verification=abc");
        assertThat(DomainSafetyClient.decodeTxt("\"a\\098c\"")).isEqualTo("abc");
        assertThat(DomainSafetyClient.decodeTxt("\"unterminated")).isNull();
        var split = mapper.readTree("""
            {"Status":0,"Answer":[{"name":"_test.example.","type":16,"data":"\\\"abc\\\""},
            {"name":"_test.example.","type":16,"data":"\\\"def\\\""}]}
            """);
        assertThat(DomainSafetyClient.evaluateDns(split, "_test.example", "abcdef")).isEqualTo(DomainSafetyClient.DnsResult.MISMATCH);
    }

    @Test void acceptsExactNameAndValueAndRejectsUnrelatedRecord() {
        var root = mapper.readTree("""
            {"Status":0,"Answer":[{"name":"_test.EXAMPLE.","type":16,"data":"\\\"abc\\\""}]}
            """);
        assertThat(DomainSafetyClient.evaluateDns(root, "_test.example", "abc")).isEqualTo(DomainSafetyClient.DnsResult.MATCHED);
        assertThat(DomainSafetyClient.evaluateDns(root, "other.example", "abc")).isEqualTo(DomainSafetyClient.DnsResult.NOT_FOUND);
    }

    @Test void resolverFailureCannotBecomeAnOwnershipMismatch() {
        assertThat(DomainSafetyClient.evaluateDns(mapper.readTree("{\"Status\":2}"), "x", "x")).isEqualTo(DomainSafetyClient.DnsResult.UNAVAILABLE);
        assertThat(DomainSafetyClient.evaluateDns(mapper.readTree("{\"Status\":3}"), "x", "x")).isEqualTo(DomainSafetyClient.DnsResult.NOT_FOUND);
        assertThat(DomainSafetyClient.evaluateDns(mapper.readTree("{}"), "x", "x")).isEqualTo(DomainSafetyClient.DnsResult.UNAVAILABLE);
    }

    @Test void cnameOnlyMatchesAtResolvedOwnerAndLoopIsUnavailable() {
        var root = mapper.readTree("""
            {"Status":0,"Answer":[{"name":"_test.example.","type":5,"data":"verify.example."},
            {"name":"verify.example.","type":16,"data":"\\\"abc\\\""}]}
            """);
        assertThat(DomainSafetyClient.evaluateDns(root, "_test.example", "abc")).isEqualTo(DomainSafetyClient.DnsResult.MATCHED);
        var loop = mapper.readTree("{\"Status\":0,\"Answer\":[{\"name\":\"x\",\"type\":5,\"data\":\"x\"}]}");
        assertThat(DomainSafetyClient.evaluateDns(loop, "x", "abc")).isEqualTo(DomainSafetyClient.DnsResult.UNAVAILABLE);
    }

    @Test void malformedProviderPayloadCannotBecomeCleanVerdict() {
        assertThat(DomainSafetyClient.evaluateSafety(mapper.readTree("{}"), List.of("https://example.com/" )).status()).isEqualTo("NO_MATCH");
        assertThat(DomainSafetyClient.evaluateSafety(mapper.readTree("{\"error\":\"quota\"}"), List.of()).status()).isEqualTo("UNAVAILABLE");
        assertThat(DomainSafetyClient.evaluateSafety(null, List.of()).status()).isEqualTo("UNAVAILABLE");
        var root = mapper.readTree("""
            {"matches":[{"threatType":"MALWARE","threat":{"url":"https://other.com/"}}]}
            """);
        assertThat(DomainSafetyClient.evaluateSafety(root, List.of("https://example.com/")).status()).isEqualTo("UNAVAILABLE");
    }

    @Test void chongLuaDaoEvaluatesMaliciousSafeNoResultAndMalformedResponses() {
        var malicious = mapper.readTree("""
            {"status":200,"message":"URL checked","result":"malicious","details":"URL in denylist"}
            """);
        var maliciousResult = DomainSafetyClient.evaluateChongLuaDao(malicious);
        assertThat(maliciousResult.status()).isEqualTo("MATCH");
        assertThat(maliciousResult.threats()).containsExactly("CHONGLUADAO_MALICIOUS");

        var safe = mapper.readTree("""
            {"status":200,"message":"URL checked","result":"safe","details":"URL in allowlist"}
            """);
        assertThat(DomainSafetyClient.evaluateChongLuaDao(safe).status()).isEqualTo("NO_MATCH");

        var noResult = mapper.readTree("""
            {"status":200,"message":"URL checked","result":"no result","details":null}
            """);
        assertThat(DomainSafetyClient.evaluateChongLuaDao(noResult).status()).isEqualTo("NO_MATCH");

        assertThat(DomainSafetyClient.evaluateChongLuaDao(mapper.readTree("{\"result\":\"weird\"}")).status())
                .isEqualTo("UNAVAILABLE");
        assertThat(DomainSafetyClient.evaluateChongLuaDao(null).status()).isEqualTo("UNAVAILABLE");
    }

    @Test void chongLuaDaoCheckSendsApiKeyHeaderAndCatchesMaliciousDomainWithoutLeakingKey(CapturedOutput output) {
        var props = new DomainVerificationProperties();
        props.setSafeBrowsingEnabled(false);
        props.setChongluadaoEnabled(true);
        props.setChongluadaoApiKey("secret-cld-key");

        var builder = RestClient.builder();
        var server = MockRestServiceServer.bindTo(builder).build();
        server.expect(requestTo("https://feeds.chongluadao.vn/external/checkurl"))
                .andExpect(method(HttpMethod.POST))
                .andExpect(header("X-API-Key", "secret-cld-key"))
                .andRespond(withSuccess("""
                    {"status":200,"message":"URL checked","result":"malicious","details":"URL in denylist"}
                    """, MediaType.APPLICATION_JSON));

        var client = new DomainSafetyClient(props, builder.build());
        var result = client.checkSafety("scam-bank.vn");

        server.verify();
        assertThat(result.status()).isEqualTo("MATCH");
        assertThat(result.threats()).containsExactly("CHONGLUADAO_MALICIOUS");
        assertThat(client.providerLabel()).isEqualTo("ChongLuaDao");
        assertThat(output.getAll()).doesNotContain("secret-cld-key");
    }

    @Test void combineSafetyResultsPrioritizesMatchThenUnavailableThenNoMatch() {
        var match = new DomainSafetyClient.SafetyResult("MATCH", List.of("CHONGLUADAO_MALICIOUS"));
        var noMatch = new DomainSafetyClient.SafetyResult("NO_MATCH", List.of());
        var unavailable = new DomainSafetyClient.SafetyResult("UNAVAILABLE", List.of());

        assertThat(DomainSafetyClient.combineSafetyResults(noMatch, match).status()).isEqualTo("MATCH");
        assertThat(DomainSafetyClient.combineSafetyResults(unavailable, match).status()).isEqualTo("MATCH");
        assertThat(DomainSafetyClient.combineSafetyResults(unavailable, noMatch).status()).isEqualTo("UNAVAILABLE");
        assertThat(DomainSafetyClient.combineSafetyResults(noMatch, noMatch).status()).isEqualTo("NO_MATCH");
        assertThat(DomainSafetyClient.combineSafetyResults().status()).isEqualTo("UNAVAILABLE");
    }

    @Test void checkSafetyExcludesUnconfiguredProviderAndKeepsFailedConfiguredProviderRetryable() {
        // Single configured provider (ChongLuaDao only): unconfigured Google does not block NO_MATCH.
        var singleProps = new DomainVerificationProperties();
        singleProps.setSafeBrowsingEnabled(false);
        singleProps.setChongluadaoEnabled(true);
        singleProps.setChongluadaoApiKey("secret-cld-key");
        var singleBuilder = RestClient.builder();
        var singleServer = MockRestServiceServer.bindTo(singleBuilder).build();
        singleServer.expect(requestTo("https://feeds.chongluadao.vn/external/checkurl"))
                .andExpect(method(HttpMethod.POST))
                .andRespond(withSuccess("""
                    {"status":200,"message":"URL checked","result":"safe","details":"URL in allowlist"}
                    """, MediaType.APPLICATION_JSON));
        var singleClient = new DomainSafetyClient(singleProps, singleBuilder.build());
        assertThat(singleClient.checkSafety("vietcombank.com.vn").status()).isEqualTo("NO_MATCH");
        singleServer.verify();

        // Both providers configured: Google returns NO_MATCH, ChongLuaDao times out -> UNAVAILABLE (retryable).
        var dualProps = new DomainVerificationProperties();
        dualProps.setSafeBrowsingEnabled(true);
        dualProps.setSafeBrowsingApiKey("secret-sb-key");
        dualProps.setChongluadaoEnabled(true);
        dualProps.setChongluadaoApiKey("secret-cld-key");
        var dualBuilder = RestClient.builder();
        var dualServer = MockRestServiceServer.bindTo(dualBuilder).build();
        dualServer.expect(requestTo("https://safebrowsing.googleapis.com/v4/threatMatches:find?key=secret-sb-key"))
                .andExpect(method(HttpMethod.POST))
                .andRespond(withSuccess("{}", MediaType.APPLICATION_JSON));
        dualServer.expect(requestTo("https://feeds.chongluadao.vn/external/checkurl"))
                .andExpect(method(HttpMethod.POST))
                .andRespond(withException(new SocketTimeoutException("synthetic timeout")));
        var dualClient = new DomainSafetyClient(dualProps, dualBuilder.build());
        assertThat(dualClient.checkSafety("example.com.vn").status()).isEqualTo("UNAVAILABLE");
        dualServer.verify();
        assertThat(dualClient.providerLabel()).isEqualTo("Google Safe Browsing + ChongLuaDao");
    }

    @Test void checkChongLuaDaoRejectsNonLoopbackHttpWithoutSendingApiKey() {
        var props = new DomainVerificationProperties();
        props.setSafeBrowsingEnabled(false);
        props.setChongluadaoEnabled(true);
        props.setChongluadaoApiKey("secret-cld-key");
        props.setChongluadaoApiUrl("http://feeds.chongluadao.vn/external/checkurl");

        var builder = RestClient.builder();
        var server = MockRestServiceServer.bindTo(builder).build();
        var client = new DomainSafetyClient(props, builder.build());

        var result = client.checkSafety("example.com.vn");

        // No expectations registered on server -> verifies zero HTTP requests (and no X-API-Key) were sent.
        server.verify();
        assertThat(result.status()).isEqualTo("UNAVAILABLE");
        assertThat(DomainSafetyClient.isAllowedChongLuaDaoEndpoint("https://feeds.chongluadao.vn/external/checkurl")).isTrue();
        assertThat(DomainSafetyClient.isAllowedChongLuaDaoEndpoint("http://localhost:8089/external/checkurl")).isTrue();
        assertThat(DomainSafetyClient.isAllowedChongLuaDaoEndpoint("http://127.0.0.1:8089/external/checkurl")).isTrue();
        assertThat(DomainSafetyClient.isAllowedChongLuaDaoEndpoint("http://feeds.chongluadao.vn/external/checkurl")).isFalse();
        assertThat(DomainSafetyClient.isAllowedChongLuaDaoEndpoint("ftp://feeds.chongluadao.vn/external/checkurl")).isFalse();
        assertThat(DomainSafetyClient.isAllowedChongLuaDaoEndpoint("https://user:pass@feeds.chongluadao.vn/external/checkurl")).isFalse();
    }
}
