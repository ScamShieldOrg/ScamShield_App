package com.be.scamshield.serviceImpl;

import com.be.scamshield.entity.PartnerProfile;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import static org.assertj.core.api.Assertions.assertThat;

class PartnerDomainMatcherTest {
    private final PartnerProfile fpt = PartnerProfile.builder().brandName("FPT Software")
            .officialDomain("https://www.fptsoftware.vn/").build();

    @ParameterizedTest
    @ValueSource(strings = {"fptsoftwar1e.vn", "https://FPTSOFTWAR.VN:8443/login?ref=x", "(fptsoftwore.vn)."})
    void detectsSmallEdits(String input) {
        var result = PartnerSuggestionMatcher.matchDomain(input, fpt, false);
        assertThat(result.score()).isPositive();
        assertThat(result.reasons().getFirst()).contains("gần giống");
    }

    @Test void explainsTheActualExampleAsOneInsertion() {
        assertThat(PartnerSuggestionMatcher.matchDomain("fptsoftwar1e.vn", fpt, false).reasons().getFirst())
                .contains("fptsoftware.vn", "khác 1 ký tự");
    }

    @ParameterizedTest
    @ValueSource(strings = {"fptsoftware.xyz", "fptsoftware.com.vn", "https://jobs.fptsoftware.co.uk/apply"})
    void detectsChangedPublicSuffix(String input) {
        assertThat(PartnerSuggestionMatcher.matchDomain(input, fpt, false).reasons().getFirst()).contains("khác đuôi");
    }

    @ParameterizedTest
    @ValueSource(strings = {"fptsoftware-tuyendung.xyz", "fptsoftwaretuyendung.vn", "login-fptsoftware.com",
            "fptsoftware-nhan-thuong.com", "fptsoftware-dangnhap.com"})
    void detectsBrandWithExtraWords(String input) {
        assertThat(PartnerSuggestionMatcher.matchDomain(input, fpt, false).reasons().getFirst()).contains("từ bổ sung");
    }

    @Test void compoundBrandWorksWithoutAnOfficialDomain() {
        var partner = PartnerProfile.builder().brandName("Điện Máy Xanh").build();
        assertThat(PartnerSuggestionMatcher.matchDomain("dienmayxanh-khuyenmai.vn", partner, false).score()).isPositive();
    }

    @ParameterizedTest
    @ValueSource(strings = {"random-site.vn", "fptothercompany.vn", "http://127.0.0.1/fptsoftwar1e.vn",
            "https://example.com/fptsoftwar1e.vn", "https://example.com?next=fptsoftwar1e.vn",
            "https://fptsoftwar1e.vn@example.com/login", "support@fptsoftwar1e.vn", "fptsoftwar1e.invalid",
            "localhost", "fptsoftwarecomvn.vn"})
    void rejectsUnrelatedOrMisleadingInputs(String input) {
        assertThat(PartnerSuggestionMatcher.matchDomain(input, fpt, false).score()).isZero();
    }

    @Test void shortDomainNeedsCorroboratingBrandText() {
        var partner = PartnerProfile.builder().brandName("VMOS").officialDomain("vmos.vn").build();
        assertThat(PartnerSuggestionMatcher.matchDomain("vmos.xyz", partner, false).score()).isZero();
        assertThat(PartnerSuggestionMatcher.matchDomain("vmos.xyz", partner, true).score()).isPositive();
        assertThat(PartnerSuggestionMatcher.matchDomain("vmo1s.vn", partner, false).score()).isZero();
        assertThat(PartnerSuggestionMatcher.matchDomain("vmo1s.vn", partner, true).score()).isPositive();
    }

    @Test void usesPublicSuffixListForOfficialMultiPartSuffix() {
        var partner = PartnerProfile.builder().officialDomain("example.com.vn").build();
        assertThat(PartnerSuggestionMatcher.matchDomain("exampl1e.com.vn", partner, false).reasons().getFirst())
                .contains("gần giống");
        assertThat(PartnerSuggestionMatcher.matchDomain("unrelated.com.vn", partner, false).score()).isZero();
    }

    @Test void preservesExactOfficialReferenceAndDoesNotInflateDuplicateSignals() {
        var one = PartnerSuggestionMatcher.matchDomain("https://www.fptsoftware.vn/", fpt, false);
        var repeated = PartnerSuggestionMatcher.matchDomain("https://www.fptsoftware.vn/ www.fptsoftware.vn fptsoftwar1e.vn", fpt, false);
        assertThat(one.score()).isEqualTo(120);
        assertThat(repeated).isEqualTo(one);
    }

    @Test void invalidProfileAndEmptyTextAreSafe() {
        assertThat(PartnerSuggestionMatcher.matchDomain(null, fpt, false).score()).isZero();
        assertThat(PartnerSuggestionMatcher.matchDomain("anything.vn", PartnerProfile.builder()
                .officialDomain("not a domain").build(), false).score()).isZero();
    }
    @Test void longNamesAllowTwoEditsButNotThree() {
        assertThat(PartnerSuggestionMatcher.matchDomain("fptsoftw12are.vn", fpt, false).score()).isPositive();
        assertThat(PartnerSuggestionMatcher.matchDomain("fptsoftw123are.vn", fpt, false).score()).isZero();
    }

    @Test void mediumNamesAllowOnlyOneEdit() {
        var partner = PartnerProfile.builder().officialDomain("acmebank.vn").build();
        assertThat(PartnerSuggestionMatcher.matchDomain("acmeban.vn", partner, false).score()).isPositive();
        assertThat(PartnerSuggestionMatcher.matchDomain("acmeba.vn", partner, false).score()).isZero();
    }

    @Test void anotherSubdomainOfSameRegisteredDomainIsNotAChangedSuffix() {
        var partner = PartnerProfile.builder().officialDomain("portal.example.com.vn").build();
        assertThat(PartnerSuggestionMatcher.matchDomain("other.example.com.vn", partner, false).score()).isZero();
    }

}
