package com.be.scamshield.serviceImpl;

import com.be.scamshield.constant.*;
import com.be.scamshield.dto.request.DomainRecoveryRequest;
import com.be.scamshield.entity.*;
import com.be.scamshield.exception.*;
import com.be.scamshield.external.DomainSafetyClient;
import com.be.scamshield.repository.*;
import com.be.scamshield.service.IOtpService;
import org.junit.jupiter.api.*;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.*;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;
import java.time.*;
import java.util.*;
import static org.assertj.core.api.Assertions.*;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class PartnerDomainVerificationServiceImplTest {
    @Mock PartnerDomainVerificationRepository verifications;
    @Mock PartnerProfileRepository profiles;
    @Mock IOtpService otp;
    @Mock DomainSafetyClient client;
    private PartnerDomainVerificationServiceImpl service;
    private PartnerDomainVerification v;
    private PartnerProfile profile;
    private final String session = "s".repeat(43);
    private final String csrf = "c".repeat(43);
    private final LocalDateTime now = LocalDateTime.of(2026, 12, 1, 12, 0);

    @BeforeEach
    void setUp() {
        Clock clock = Clock.fixed(now.toInstant(ZoneOffset.ofHours(7)), ZoneId.of("Asia/Ho_Chi_Minh"));
        service = new PartnerDomainVerificationServiceImpl(verifications, profiles, otp, client,
                new TransactionTemplate(mock(PlatformTransactionManager.class)), clock);
        profile = PartnerProfile.builder().id(1L).officialDomain("example.com.vn").taxCode("0100112437")
                .contactPhone("0912345678").verificationStatus(PartnerVerificationStatus.PENDING)
                .user(User.builder().phoneNumber("0912345678").isPhoneVerified(true).build()).build();
        v = new PartnerDomainVerification(); v.setProfileId(1L); v.setDomain("example.com.vn");
        v.setToken("t".repeat(43)); v.setExpiresAt(now.plusDays(7)); v.setCsrfToken(csrf);
        v.setSessionHash(PartnerDomainVerificationServiceImpl.hash(session)); v.setSessionExpiresAt(now.plusDays(7));
        v.setSafeBrowsingStatus("NOT_CHECKED");
        lenient().when(verifications.findProfileIdBySessionHash(v.getSessionHash())).thenReturn(Optional.of(1L));
        lenient().when(verifications.findLocked(1L)).thenReturn(Optional.of(v));
        lenient().when(verifications.findProfileLocked(1L)).thenReturn(Optional.of(profile));
    }

    @Test void noCookieOrForgedCookieCannotReadAnyProfile() {
        assertThatThrownBy(() -> service.current(null)).isInstanceOf(UnauthorizedException.class);
        assertThatThrownBy(() -> service.current("x".repeat(43))).isInstanceOf(UnauthorizedException.class);
        verifyNoInteractions(profiles, client);
    }

    @Test void reloadingKeepsChallengeAndDeadlineAndDoesNotExposeTokenInAdminEvidence() {
        String token = v.getToken();
        assertThat(service.current(session).recordValue()).endsWith(token);
        assertThat(service.current(session).recordValue()).endsWith(token);
        when(verifications.findById(1L)).thenReturn(Optional.of(v));
        assertThat(service.evidence(1L).recordValue()).isNull();
        assertThat(service.evidence(1L).csrfToken()).isNull();
        verify(client, never()).verifyTxt(anyString(), anyString());
        verify(client, never()).checkSafety(anyString());
    }

    @Test void csrfMustMatchBeforeAnyDnsRequest() {
        assertThatThrownBy(() -> service.check(session, "forged")).isInstanceOf(AccessDeniedException.class);
        verifyNoInteractions(client);
    }

    @Test void expiredSessionAndNonPendingProfileAreRejected() {
        v.setSessionExpiresAt(now);
        assertThatThrownBy(() -> service.current(session)).isInstanceOf(UnauthorizedException.class);
        v.setSessionExpiresAt(now.plusDays(1)); profile.setVerificationStatus(PartnerVerificationStatus.VERIFIED);
        assertThatThrownBy(() -> service.check(session, csrf)).isInstanceOf(PartnerReviewConflictException.class);
        verifyNoInteractions(client);
    }

    @Test void exactDnsMatchStarts48HourClockAndQueuesGoogleOnlyOnce() {
        when(client.verifyTxt(anyString(), anyString())).thenReturn(DomainSafetyClient.DnsResult.MATCHED);
        var result = service.check(session, csrf);
        assertThat(result.status()).isEqualTo("VERIFIED");
        assertThat(result.reviewDueAt()).isEqualTo(now.plusHours(48));
        assertThat(result.safeBrowsing().status()).isEqualTo("QUEUED");
        service.check(session, csrf);
        verify(client, times(1)).verifyTxt("_scamshield-verification.example.com.vn", "scamshield-verification=" + "t".repeat(43));
        verify(client, never()).checkSafety(anyString());
    }

    @Test void dnsOutageDoesNotVerifyOwnershipOrQueueGoogle() {
        when(client.verifyTxt(anyString(), anyString())).thenReturn(DomainSafetyClient.DnsResult.UNAVAILABLE);
        var result = service.check(session, csrf);
        assertThat(result.lastCheckResult()).isEqualTo("UNAVAILABLE");
        assertThat(result.verifiedAt()).isNull();
        assertThat(result.safeBrowsing().status()).isEqualTo("NOT_CHECKED");
        assertThatThrownBy(() -> service.check(session, csrf)).isInstanceOf(OtpRateLimitException.class);
    }

    @Test void wrongTxtRemainsPending() {
        when(client.verifyTxt(anyString(), anyString())).thenReturn(DomainSafetyClient.DnsResult.MISMATCH);
        assertThat(service.check(session, csrf).status()).isEqualTo("PENDING");
        assertThat(v.getVerifiedAt()).isNull();
    }

    @Test void expiredUnverifiedTokenCannotBeReissuedOrCheckedAtDeadline() {
        String old = v.getToken();
        service.challenge(session, csrf);
        assertThat(v.getToken()).isEqualTo(old);
        v.setExpiresAt(now);
        assertThatThrownBy(() -> service.check(session, csrf)).isInstanceOf(PartnerReviewConflictException.class);
        assertThatThrownBy(() -> service.challenge(session, csrf)).isInstanceOf(PartnerReviewConflictException.class);
        assertThat(v.getToken()).isEqualTo(old);
        assertThat(v.getExpiresAt()).isEqualTo(now);
        verify(client, never()).verifyTxt(anyString(), anyString());
        verify(client, never()).checkSafety(anyString());
    }

    @Test void responseReflectsConfiguredProviderLabelForSingleAndDualProviders() {
        when(verifications.findById(1L)).thenReturn(Optional.of(v));

        when(client.providerLabel()).thenReturn("Google Safe Browsing");
        assertThat(service.evidence(1L).safeBrowsing().source()).isEqualTo("Google Safe Browsing");

        when(client.providerLabel()).thenReturn("ChongLuaDao");
        assertThat(service.evidence(1L).safeBrowsing().source()).isEqualTo("ChongLuaDao");

        when(client.providerLabel()).thenReturn("Google Safe Browsing + ChongLuaDao");
        assertThat(service.evidence(1L).safeBrowsing().source()).isEqualTo("Google Safe Browsing + ChongLuaDao");
    }

    @Test void recoveryCannotExtendExpiredChallengeOrReviveDomainChanges() {
        var request = new DomainRecoveryRequest("0100112437", "0912345678", null, "123456");
        when(profiles.findForDomainRecovery(request.taxCode(), request.phoneNumber())).thenReturn(Optional.of(profile));
        v.setExpiresAt(now.minusSeconds(1));
        profile.setOfficialDomain("new.example.com");
        assertThatThrownBy(() -> service.recover(request)).isInstanceOf(PartnerReviewConflictException.class);
        assertThat(v.getExpiresAt()).isEqualTo(now.minusSeconds(1));
        verify(verifications, never()).save(any());
    }

    @Test void dnsMatchArrivingAtDeadlineCannotRecordVerification() {
        when(client.verifyTxt(anyString(), anyString())).thenAnswer(i -> {
            v.setExpiresAt(now);
            return DomainSafetyClient.DnsResult.MATCHED;
        });
        assertThatThrownBy(() -> service.check(session, csrf)).isInstanceOf(PartnerReviewConflictException.class);
        assertThat(v.getVerifiedAt()).isNull();
    }

    @Test void expiredUnverifiedProfileCannotBeReviewedButVerifiedProofCan() {
        v.setExpiresAt(now);
        assertThatThrownBy(() -> service.requireReviewable(1L)).isInstanceOf(PartnerReviewConflictException.class);
        v.setVerifiedAt(now.minusDays(1));
        assertThatCode(() -> service.requireReviewable(1L)).doesNotThrowAnyException();
    }

    @Test void approvalDuringDnsQueryPreventsRecordingProof() {
        when(client.verifyTxt(anyString(), anyString())).thenAnswer(invocation -> {
            profile.setVerificationStatus(PartnerVerificationStatus.VERIFIED);
            return DomainSafetyClient.DnsResult.MATCHED;
        });
        assertThatThrownBy(() -> service.check(session, csrf)).isInstanceOf(PartnerReviewConflictException.class);
        assertThat(v.getVerifiedAt()).isNull();
    }

    @Test void otpRecoveryRotatesOnlySessionAndUsesDedicatedOtpPurpose() {
        var request = new DomainRecoveryRequest("0100112437", "0912345678", null, "123456");
        when(profiles.findForDomainRecovery(request.taxCode(), request.phoneNumber())).thenReturn(Optional.of(profile));
        String token = v.getToken();
        String newSession = service.recover(request);
        assertThat(newSession).hasSize(43).isNotEqualTo(session);
        assertThat(v.getSessionHash()).isEqualTo(PartnerDomainVerificationServiceImpl.hash(newSession)).isNotEqualTo(newSession);
        assertThat(v.getToken()).isEqualTo(token);
        assertThat(v.getExpiresAt()).isEqualTo(now.plusDays(7));
        verify(otp).verifyOtp("0912345678", "123456", OtpType.PARTNER_DOMAIN_PHONE);
    }

    @Test void legacyPendingProfileGetsFirstChallengeOnlyAfterOtp() {
        var request = new DomainRecoveryRequest("0100112437", "0912345678", null, "123456");
        when(profiles.findForDomainRecovery(request.taxCode(), request.phoneNumber())).thenReturn(Optional.of(profile));
        when(verifications.findLocked(1L)).thenReturn(Optional.empty());
        service.recover(request);
        ArgumentCaptor<PartnerDomainVerification> captor = ArgumentCaptor.forClass(PartnerDomainVerification.class);
        verify(verifications).save(captor.capture());
        assertThat(captor.getValue().getVerifiedAt()).isNull();
        assertThat(captor.getValue().getToken()).hasSize(43);
        verify(otp).verifyOtp("0912345678", "123456", OtpType.PARTNER_DOMAIN_PHONE);
    }

    @Test void unknownRecoveryDoesNotSendOtpOrCreateSession() {
        var request = new DomainRecoveryRequest("0100112437", "0912345678", "captcha", null);
        service.requestRecovery(request);
        verifyNoInteractions(otp);
        verify(verifications, never()).save(any());
    }

    @Test void changedUnverifiedContactPhoneCannotRecoverThroughAnotherVerifiedPhone() {
        var request = new DomainRecoveryRequest("0100112437", "0912345678", "captcha", null);
        profile.getUser().setPhoneNumber("0987654321");
        when(profiles.findForDomainRecovery(request.taxCode(), request.phoneNumber())).thenReturn(Optional.of(profile));
        service.requestRecovery(request);
        verifyNoInteractions(otp);
        verify(verifications, never()).save(any());
    }

    @Test void googleFailureRetriesWithBoundAndNeverResetsDnsOrReviewClock() {
        v.setVerifiedAt(now); v.setReviewDueAt(now.plusHours(48));
        v.setSafeBrowsingStatus("QUEUED"); v.setNextAttemptAt(now); v.setSafeBrowsingAttempts(2);
        when(verifications.findWork(any(), any(), any())).thenReturn(List.of(1L));
        when(client.checkSafety("example.com.vn")).thenReturn(new DomainSafetyClient.SafetyResult("UNAVAILABLE", List.of()));
        service.processSafeBrowsing();
        assertThat(v.getSafeBrowsingStatus()).isEqualTo("UNAVAILABLE");
        assertThat(v.getSafeBrowsingAttempts()).isEqualTo(3);
        assertThat(v.getVerifiedAt()).isEqualTo(now);
        assertThat(v.getReviewDueAt()).isEqualTo(now.plusHours(48));
    }

    @Test void workerPersistsWarningWithoutChangingDnsProofAndRecoversStaleLease() {
        v.setVerifiedAt(now.minusMinutes(3)); v.setReviewDueAt(now.plusHours(47));
        v.setSafeBrowsingStatus("RUNNING"); v.setWorkerStartedAt(now.minusMinutes(3));
        when(verifications.findWork(any(), any(), any())).thenReturn(List.of(1L));
        when(client.checkSafety("example.com.vn")).thenReturn(new DomainSafetyClient.SafetyResult("MATCH", List.of("MALWARE")));
        service.processSafeBrowsing();
        assertThat(v.getSafeBrowsingStatus()).isEqualTo("MATCH");
        assertThat(v.getVerifiedAt()).isEqualTo(now.minusMinutes(3));
        assertThat(v.getReviewDueAt()).isEqualTo(now.plusHours(47));
        assertThat(profile.getVerificationStatus()).isEqualTo(PartnerVerificationStatus.PENDING);
        assertThat(v.getWorkerClaim()).isNull();
    }
}
