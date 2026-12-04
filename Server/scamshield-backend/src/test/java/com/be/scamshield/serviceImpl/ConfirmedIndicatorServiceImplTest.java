package com.be.scamshield.serviceImpl;

import com.be.scamshield.constant.*;
import com.be.scamshield.dto.request.PartnerSuggestionRequest;
import com.be.scamshield.entity.*;
import com.be.scamshield.exception.*;
import com.be.scamshield.repository.*;
import org.junit.jupiter.api.*;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.*;
import org.mockito.junit.jupiter.MockitoExtension;
import java.time.*;
import java.util.Optional;
import java.util.List;
import static org.assertj.core.api.Assertions.*;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class ConfirmedIndicatorServiceImplTest {
    @Mock ConfirmedIndicatorRepository indicators;
    @Mock PartnerProfileRepository partners;
    @Mock UserRepository users;
    @Mock AuditLogRepository audits;
    @Mock ReportRepository reports;
    @Mock ReportEvidenceRepository evidence;
    @Mock PartnerOfficialAlertRepository submissions;
    @Mock DisputeRepository disputes;
    @Spy Clock clock = Clock.fixed(Instant.parse("2026-11-28T07:00:00Z"), ZoneId.of("Asia/Ho_Chi_Minh"));
    @InjectMocks ConfirmedIndicatorServiceImpl service;
    ConfirmedIndicator indicator;
    @BeforeEach void fixture() {
        indicator = ConfirmedIndicator.builder().id(5L).version(2).status(ConfirmedIndicatorStatus.ACTIVE)
                .indicator(Indicator.builder().id(7L).type(IndicatorType.URL).normalizedValue("fake.example").build())
                .confirmedAt(LocalDateTime.of(2026, 11, 1, 10, 0)).build();
    }

    @Test void confirmationRequiresSafePublicText() {
        assertThatThrownBy(() -> service.confirmAssociation(indicator, 10L, "", "", 1L)).isInstanceOf(BadRequestException.class);
        verifyNoInteractions(partners, users, audits);
    }

    @Test void initialConfirmationKeepsOriginalConfirmationDateAndRecordsReviewer() {
        var confirmedAt = indicator.getConfirmedAt();
        when(partners.findById(10L)).thenReturn(Optional.of(PartnerProfile.builder().id(10L).verificationStatus(PartnerVerificationStatus.VERIFIED).build()));
        when(users.findById(1L)).thenReturn(Optional.of(User.builder().id(1L).build()));
        service.confirmAssociation(indicator, 10L, "Reviewed public reason", "Safe evidence summary", 1L);
        assertThat(indicator.getConfirmedAt()).isEqualTo(confirmedAt);
        assertThat(indicator.getPartnerReviewedBy().getId()).isEqualTo(1L);
        assertThat(indicator.getPartnerReviewedAt()).isEqualTo(LocalDateTime.of(2026, 11, 28, 14, 0));
        verify(audits).append(argThat(a -> "CONFIRM_IMPERSONATED_PARTNER".equals(a.getAction())));
    }

    @Test void ordinaryApprovalCannotOverwriteEstablishedBrand() {
        indicator.setImpersonatedPartner(PartnerProfile.builder().id(9L).build());
        indicator.setPartnerReviewedAt(indicator.getConfirmedAt());
        assertThatThrownBy(() -> service.confirmAssociation(indicator, 10L, "Reviewed reason", "Safe evidence", 1L))
                .isInstanceOf(DisputeConflictException.class);
        verifyNoInteractions(partners, audits);
    }

    @Test void firstBrandReviewCanCorrectLegacyAssociationAndAuditsPreviousBrand() {
        var originalConfirmedAt = indicator.getConfirmedAt();
        indicator.setImpersonatedPartner(PartnerProfile.builder().id(9L).build());
        when(partners.findById(10L)).thenReturn(Optional.of(PartnerProfile.builder().id(10L)
                .verificationStatus(PartnerVerificationStatus.VERIFIED).build()));
        when(users.findById(1L)).thenReturn(Optional.of(User.builder().id(1L).build()));

        service.confirmAssociation(indicator, 10L, "Reviewed reason", "Safe evidence", 1L);

        assertThat(indicator.getImpersonatedPartner().getId()).isEqualTo(10L);
        assertThat(indicator.getConfirmedAt()).isEqualTo(originalConfirmedAt);
        assertThat(indicator.getPartnerReviewedAt()).isEqualTo(LocalDateTime.now(clock));
        assertThat(indicator.getPartnerReviewedBy().getId()).isEqualTo(1L);
        assertThat(indicator.getPublicReason()).isEqualTo("Reviewed reason");
        assertThat(indicator.getPublicEvidenceSummary()).isEqualTo("Safe evidence");
        verify(indicators).save(indicator);
        verify(audits).append(argThat(a -> "CONFIRM_IMPERSONATED_PARTNER".equals(a.getAction())
                && "9".equals(a.getPreviousValue()) && "10".equals(a.getNewValue())
                && a.getActorUser().getId().equals(1L)));
    }

    @Test void cannotReactivateRetractedIndicatorThroughApproval() {
        indicator.setStatus(ConfirmedIndicatorStatus.RETRACTED);
        assertThatThrownBy(() -> service.confirmAssociation(indicator, 10L, "Reviewed reason", "Safe evidence", 1L))
                .isInstanceOf(DisputeConflictException.class);
    }

    @Test void repeatedApprovalPreservesReviewedPublication() {
        indicator.setImpersonatedPartner(PartnerProfile.builder().id(9L).build());
        indicator.setPartnerReviewedAt(indicator.getConfirmedAt());
        indicator.setPublicReason("Original approved reason");
        indicator.setPublicEvidenceSummary("Original approved summary");
        service.confirmAssociation(indicator, 9L, "Changed reason", "Changed summary", 1L);
        assertThat(indicator.getPublicReason()).isEqualTo("Original approved reason");
        assertThat(indicator.getPublicEvidenceSummary()).isEqualTo("Original approved summary");
        verifyNoInteractions(partners, users, audits, indicators);
    }

    @Test void suggestionsUseStoredReportTextAndExplainMatchingBrand() {
        var request = new PartnerSuggestionRequest(); request.setReportId(41L);
        var report = Report.builder().id(41L).description("Website giả mạo VMOS yêu cầu chuyển tiền")
                .reportedMessage("Đăng nhập tại fake-vmos.example").build();
        when(reports.findById(41L)).thenReturn(Optional.of(report));
        when(evidence.findByReportId(41L)).thenReturn(List.of());
        when(partners.findByVerificationStatus(PartnerVerificationStatus.VERIFIED)).thenReturn(List.of(
                PartnerProfile.builder().id(10L).brandName("Unrelated").legalName("Unrelated Company").build(),
                PartnerProfile.builder().id(7L).brandName("VMOS").legalName("VMOS Company").build()));
        var result = service.suggestPartners(request);
        assertThat(result).hasSize(1);
        assertThat(result.getFirst().id()).isEqualTo(7L);
        assertThat(result.getFirst().reasons()).isNotEmpty();
        verify(indicators, never()).save(any());
        verifyNoInteractions(audits, users);
    }

    @Test void evidenceOcrCanSuggestRelatedPartnerWithoutReturningEvidenceText() {
        var request = new PartnerSuggestionRequest(); request.setReportId(41L);
        when(reports.findById(41L)).thenReturn(Optional.of(Report.builder().id(41L).description("Xem bằng chứng").build()));
        when(evidence.findByReportId(41L)).thenReturn(List.of(ReportEvidence.builder().id(19L)
                .ocrText("VMOS private contact example").build()));
        when(partners.findByVerificationStatus(PartnerVerificationStatus.VERIFIED)).thenReturn(List.of(
                PartnerProfile.builder().id(7L).brandName("VMOS").build()));
        var result = service.suggestPartners(request);
        assertThat(result).hasSize(1);
        assertThat(result.toString()).doesNotContain("private contact example");
        assertThat(result.getFirst().matchSources()).singleElement().satisfies(source -> {
            assertThat(source.sourceType()).isEqualTo("EVIDENCE_OCR");
            assertThat(source.evidenceId()).isEqualTo(19L);
            assertThat(source.sourceText()).isNull();
            assertThat(source.reasons()).isNotEmpty();
        });
    }

    @Test void blankReportProducesNoUnrelatedFallbackSuggestions() {
        var request = new PartnerSuggestionRequest(); request.setReportId(41L);
        when(reports.findById(41L)).thenReturn(Optional.of(Report.builder().id(41L).build()));
        when(evidence.findByReportId(41L)).thenReturn(List.of());
        when(partners.findByVerificationStatus(PartnerVerificationStatus.VERIFIED)).thenReturn(List.of(
                PartnerProfile.builder().id(7L).brandName("VMOS").build()));
        assertThat(service.suggestPartners(request)).isEmpty();
    }

    @Test void currentAssociationDoesNotCreateItsOwnSuggestion() {
        var request = new PartnerSuggestionRequest(); request.setConfirmedIndicatorId(5L);
        indicator.setImpersonatedPartner(PartnerProfile.builder().id(7L).brandName("VMOS").build());
        when(indicators.findById(5L)).thenReturn(Optional.of(indicator));
        when(partners.findByVerificationStatus(PartnerVerificationStatus.VERIFIED)).thenReturn(List.of(
                PartnerProfile.builder().id(7L).brandName("VMOS").build()));
        assertThat(service.suggestPartners(request)).isEmpty();
    }

    @Test void suggestionsDoNotReadPrivateUnsubmittedDisputeDrafts() {
        var request = new PartnerSuggestionRequest(); request.setDisputeId(41L);
        when(disputes.findById(41L)).thenReturn(Optional.of(Dispute.builder()
                .id(41L).status(DisputeStatus.DRAFT).reason("VMOS private draft").build()));
        assertThatThrownBy(() -> service.suggestPartners(request)).isInstanceOf(ResourceNotFoundException.class);
        verifyNoInteractions(partners, audits);
    }

    @Test void typoDomainInReportIndicatorSuggestsVerifiedPartnerWithoutMutatingAssociation() {
        var request = new PartnerSuggestionRequest(); request.setReportId(41L);
        var report = Report.builder().id(41L).indicator(Indicator.builder().type(IndicatorType.URL)
                .normalizedValue("fptsoftwar1e.vn").displayValue("fptsoftwar1e.vn").build()).build();
        var partner = PartnerProfile.builder().id(7L).brandName("FPT Software")
                .officialDomain("fptsoftware.vn").verificationStatus(PartnerVerificationStatus.VERIFIED).build();
        when(reports.findById(41L)).thenReturn(Optional.of(report));
        when(evidence.findByReportId(41L)).thenReturn(List.of());
        when(partners.findByVerificationStatus(PartnerVerificationStatus.VERIFIED)).thenReturn(List.of(partner));
        var result = service.suggestPartners(request);
        assertThat(result).hasSize(1);
        assertThat(result.getFirst().id()).isEqualTo(7L);
        assertThat(result.getFirst().reasons().getFirst()).contains("gần giống");
        assertThat(indicator.getImpersonatedPartner()).isNull();
        verifyNoInteractions(audits, users);
        verify(indicators, never()).save(any());
        verifyNoMoreInteractions(partners);
    }

}
