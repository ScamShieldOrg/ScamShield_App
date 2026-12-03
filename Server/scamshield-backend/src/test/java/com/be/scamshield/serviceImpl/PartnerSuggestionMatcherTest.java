package com.be.scamshield.serviceImpl;

import com.be.scamshield.entity.PartnerProfile;
import org.junit.jupiter.api.Test;
import static org.assertj.core.api.Assertions.assertThat;

class PartnerSuggestionMatcherTest {
    @Test void matchesVietnameseWithoutDependingOnCaseOrDiacritics() {
        var profile = PartnerProfile.builder().brandName("Điện Máy Xanh").build();
        assertThat(PartnerSuggestionMatcher.match("Trang giả mạo DIEN MAY XANH đang hoạt động", profile).score()).isPositive();
    }

    @Test void shortBrandsMustMatchCompleteWords() {
        var profile = PartnerProfile.builder().brandName("MB").build();
        assertThat(PartnerSuggestionMatcher.match("combo giảm giá", profile).score()).isZero();
        assertThat(PartnerSuggestionMatcher.match("Giả mạo MB qua tin nhắn", profile).score()).isPositive();
    }

    @Test void recognizesBrandInsideImpersonationDomain() {
        var profile = PartnerProfile.builder().brandName("VMOS").build();
        assertThat(PartnerSuggestionMatcher.match("https://fake-vmos.example/login", profile).score()).isPositive();
    }

    @Test void recognizesOfficialDomainAndInternationalPhoneFormat() {
        var profile = PartnerProfile.builder().brandName("Not Mentioned").officialDomain("https://www.vmos.vn/")
                .officialHotline("0912345678").build();
        var match = PartnerSuggestionMatcher.match("Liên hệ vmos.vn hoặc +84 912 345 678", profile);
        assertThat(match.reasons()).hasSize(2);
    }

    @Test void blankProfileAndUnrelatedContentDoNotMatch() {
        assertThat(PartnerSuggestionMatcher.match("Nội dung bất kỳ", PartnerProfile.builder().build()).score()).isZero();
    }
    @Test void recognizesBrandAndDomainInSmsOcr() {
        var profile = PartnerProfile.builder().brandName("Viettel").officialDomain("viettel.vn").build();
        var result = PartnerSuggestionMatcher.match("[TB] Quy khach co 500 diem Viettel++ My Viettel https://viettel.vn/tammi/vtplus", profile);
        assertThat(result.reasons()).hasSize(2);
        assertThat(result.score()).isEqualTo(220);
    }
}
