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
import static org.springframework.test.web.client.match.MockRestRequestMatchers.queryParam;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withSuccess;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withException;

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
}
