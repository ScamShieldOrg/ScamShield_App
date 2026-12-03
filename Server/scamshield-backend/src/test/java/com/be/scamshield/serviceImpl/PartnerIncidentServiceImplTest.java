package com.be.scamshield.serviceImpl;

import com.be.scamshield.constant.*;
import com.be.scamshield.dto.partner.*;
import com.be.scamshield.entity.*;
import com.be.scamshield.exception.*;
import com.be.scamshield.repository.*;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.*;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.security.access.AccessDeniedException;
import java.util.*;
import java.time.LocalDate;
import static org.assertj.core.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class PartnerIncidentServiceImplTest {
    @Mock ConfirmedIndicatorRepository indicators;
    @Mock PartnerProfileRepository partners;
    @InjectMocks PartnerIncidentServiceImpl service;

    @Test void rejectsUnverifiedPartnerBeforeQueryingIncidents() {
        when(partners.findByUserId(1L)).thenReturn(Optional.of(PartnerProfile.builder()
                .id(10L).verificationStatus(PartnerVerificationStatus.PENDING).build()));
        assertThatThrownBy(() -> service.detail(1L, 5L)).isInstanceOf(AccessDeniedException.class);
        verifyNoInteractions(indicators);
    }

    @Test void missingPartnerProfileIsForbidden() {
        when(partners.findByUserId(1L)).thenReturn(Optional.empty());
        assertThatThrownBy(() -> service.summary(1L, new PartnerIncidentFilter())).isInstanceOf(AccessDeniedException.class);
        verifyNoInteractions(indicators);
    }

    @Test void missingOrOutOfScopeIncidentIsNotFound() {
        verified();
        when(indicators.findOne(any(Specification.class))).thenReturn(Optional.empty());
        assertThatThrownBy(() -> service.detail(1L, 5L)).isInstanceOf(ResourceNotFoundException.class);
    }

    @Test void reversedDateRangeIsRejected() {
        verified();
        var filter = new PartnerIncidentFilter();
        filter.setConfirmedFrom(LocalDate.of(2026, 11, 28));
        filter.setConfirmedTo(LocalDate.of(2026, 11, 1));
        assertThatThrownBy(() -> service.list(1L, filter)).isInstanceOf(BadRequestException.class);
        verifyNoInteractions(indicators);
    }

    @Test void projectionNeverPublishesReporterOrEvidenceStorageFields() {
        var fields = Arrays.stream(PartnerIncidentResponse.class.getRecordComponents()).map(c -> c.getName()).toList();
        assertThat(fields).contains("publicEvidenceSummary", "publicReason", "status", "retractedAt")
                .doesNotContain("sourceReport", "confirmedByUser", "partnerReviewedBy", "ocrText", "storageObjectKey", "passwordHash");
    }

    private void verified() {
        when(partners.findByUserId(1L)).thenReturn(Optional.of(PartnerProfile.builder()
                .id(10L).verificationStatus(PartnerVerificationStatus.VERIFIED).build()));
    }
}
