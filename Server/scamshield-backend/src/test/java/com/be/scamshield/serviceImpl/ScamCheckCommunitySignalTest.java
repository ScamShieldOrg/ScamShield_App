package com.be.scamshield.serviceImpl;

import com.be.scamshield.constant.IndicatorType;
import com.be.scamshield.entity.CheckRequest;
import com.be.scamshield.entity.CommunitySignal;
import com.be.scamshield.entity.ConfirmedIndicator;
import com.be.scamshield.entity.Indicator;
import com.be.scamshield.entity.ScamCategory;
import com.be.scamshield.entity.WhitelistEntry;
import com.be.scamshield.external.ScamCheckAiClient;
import com.be.scamshield.repository.CommunitySignalRepository;
import com.be.scamshield.repository.ConfirmedIndicatorRepository;
import com.be.scamshield.repository.IndicatorRepository;
import com.be.scamshield.repository.WhitelistEntryRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyBoolean;
import static org.mockito.ArgumentMatchers.anyCollection;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class ScamCheckCommunitySignalTest {

    @Mock IndicatorRepository indicators;
    @Mock ConfirmedIndicatorRepository blacklist;
    @Mock WhitelistEntryRepository whitelist;
    @Mock ScamCheckAiClient aiClient;
    @Mock CommunitySignalRepository communitySignals;

    private ScamCheckDecisionService service;

    @BeforeEach
    void setUp() {
        service = new ScamCheckDecisionService(indicators, blacklist, whitelist, aiClient, null, communitySignals);
    }

    @Test
    void phoneMatchingCommunitySignalReturnsNeutralCommunitySignalStageWithoutCallingAi() {
        var phoneCandidate = new ScamCheckInputProcessor.Candidate(
                "PHONE", "0987654321", List.of("0987654321", "+84987654321"), 0, 10);
        var category = ScamCategory.builder().id(5L).code("GIA_DANH_NGAN_HANG").name("Mạo danh ngân hàng").build();
        var signal = CommunitySignal.builder()
                .id(101L)
                .indicatorType(IndicatorType.PHONE)
                .normalizedValue("0987654321")
                .category(category)
                .categoryCode("GIA_DANH_NGAN_HANG")
                .sourceName("facebook")
                .evidenceSummary("Bị phản ánh giả danh nhân viên ngân hàng gọi hỏi OTP")
                .riskScore(80)
                .build();

        when(indicators.findByTypeAndNormalizedValueInOrderByIdAsc(IndicatorType.PHONE, phoneCandidate.aliases()))
                .thenReturn(List.of());
        when(communitySignals.findFirstByIndicatorTypeAndNormalizedValueInOrderByRiskScoreDescUpdatedAtDesc(
                IndicatorType.PHONE, phoneCandidate.aliases()))
                .thenReturn(Optional.of(signal));

        var decision = service.decide(check("PHONE"), List.of(phoneCandidate));

        assertThat(decision.verdict().getVerdict()).isEqualTo("UNKNOWN");
        assertThat(decision.verdict().getDecidedByStage()).isEqualTo("COMMUNITY_SIGNAL");
        assertThat(decision.verdict().getUnknownReason()).isEqualTo("COMMUNITY_SIGNAL_MATCH");
        assertThat(decision.verdict().getPrimaryCategory()).isEqualTo(category);
        assertThat(decision.verdict().getExplanation()).contains("facebook").contains("tham khảo");
        assertThat(decision.verdict().getReasons())
                .anySatisfy(r -> {
                    assertThat(r.getReasonCode()).isEqualTo("COMMUNITY_SIGNAL_MATCH");
                    assertThat(r.getSourceStage()).isEqualTo("COMMUNITY_SIGNAL");
                    assertThat(r.getDetail()).isEqualTo("facebook");
                });
        verifyNoInteractions(aiClient);
    }

    @Test
    void confirmedBlacklistAndVerifiedWhitelistAlwaysWinOverCommunitySignal() {
        var phoneCandidate = new ScamCheckInputProcessor.Candidate(
                "PHONE", "1900545413", List.of("1900545413"), 0, 10);
        var indicator = Indicator.builder().id(9L).type(IndicatorType.PHONE).normalizedValue("1900545413").build();

        when(indicators.findByTypeAndNormalizedValueInOrderByIdAsc(IndicatorType.PHONE, phoneCandidate.aliases()))
                .thenReturn(List.of(indicator));
        when(blacklist.findActiveForCheck(anyCollection(), any())).thenReturn(List.of());
        when(whitelist.findVerifiedForCheck(anyCollection(), any(), any()))
                .thenReturn(List.of(WhitelistEntry.builder().indicator(indicator).build()));

        var wlDecision = service.decide(check("PHONE"), List.of(phoneCandidate));
        assertThat(wlDecision.verdict().getVerdict()).isEqualTo("LOW_RISK");
        assertThat(wlDecision.verdict().getDecidedByStage()).isEqualTo("WHITELIST");
        verifyNoInteractions(communitySignals);

        when(blacklist.findActiveForCheck(anyCollection(), any()))
                .thenReturn(List.of(ConfirmedIndicator.builder().indicator(indicator).publicReason("Đã xác minh").build()));
        var blDecision = service.decide(check("PHONE"), List.of(phoneCandidate));
        assertThat(blDecision.verdict().getVerdict()).isEqualTo("SCAM_RISK");
        assertThat(blDecision.verdict().getDecidedByStage()).isEqualTo("BLACKLIST");
        verifyNoInteractions(communitySignals);
    }

    @Test
    void urlWithUnknownAiFallsBackToCommunitySignalWhenMatched() {
        var urlCandidate = new ScamCheckInputProcessor.Candidate(
                "URL", "fake-bank.cc", List.of("fake-bank.cc"), 0, 12);
        var signal = CommunitySignal.builder()
                .id(202L)
                .indicatorType(IndicatorType.URL)
                .normalizedValue("fake-bank.cc")
                .sourceName("tinnhiemmang")
                .evidenceSummary("Tên miền giả mạo ngân hàng")
                .riskScore(88)
                .build();

        when(indicators.findByTypeAndNormalizedValueInOrderByIdAsc(IndicatorType.URL, urlCandidate.aliases()))
                .thenReturn(List.of());
        when(communitySignals.findFirstByIndicatorTypeAndNormalizedValueInOrderByRiskScoreDescUpdatedAtDesc(
                IndicatorType.URL, urlCandidate.aliases()))
                .thenReturn(Optional.of(signal));
        when(aiClient.scan(any(), anyString(), any(), anyBoolean()))
                .thenReturn(ScamCheckAiClient.Result.failure("AI_UNAVAILABLE"));

        var decision = service.decide(check("URL"), List.of(urlCandidate));

        assertThat(decision.verdict().getVerdict()).isEqualTo("UNKNOWN");
        assertThat(decision.verdict().getDecidedByStage()).isEqualTo("COMMUNITY_SIGNAL");
        assertThat(decision.verdict().getUnknownReason()).isEqualTo("COMMUNITY_SIGNAL_MATCH");
        assertThat(decision.verdict().getExplanation()).contains("tinnhiemmang");
    }

    private CheckRequest check(String inputType) {
        return CheckRequest.builder().inputType(inputType).createdAt(LocalDateTime.now()).build();
    }
}
