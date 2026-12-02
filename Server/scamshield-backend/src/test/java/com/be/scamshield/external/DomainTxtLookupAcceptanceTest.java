package com.be.scamshield.external;

import com.be.scamshield.config.DomainSafetyHttpConfig;
import com.be.scamshield.config.DomainVerificationProperties;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import static org.assertj.core.api.Assertions.assertThat;

/** Opt-in public DNS read. Never modifies DNS, a registration, or a verification record. */
@EnabledIfEnvironmentVariable(named = "DNS_ACCEPTANCE_NAME", matches = ".+")
class DomainTxtLookupAcceptanceTest {
    @Test void verifiesPublishedTxtThroughProductionHttpClient() {
        String name = System.getenv("DNS_ACCEPTANCE_NAME");
        String expected = System.getenv("DNS_ACCEPTANCE_VALUE");
        assertThat(expected).isNotBlank();
        var client = new DomainSafetyClient(new DomainVerificationProperties(), new DomainSafetyHttpConfig().domainSafetyRestClient());
        assertThat(client.verifyTxt(name, expected)).isEqualTo(DomainSafetyClient.DnsResult.MATCHED);
    }
}
