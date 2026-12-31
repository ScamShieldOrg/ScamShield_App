package com.be.scamshield.serviceImpl;

import com.be.scamshield.constant.OtpType;
import com.be.scamshield.constant.PartnerVerificationStatus;
import com.be.scamshield.dto.request.DomainRecoveryRequest;
import com.be.scamshield.dto.response.DomainVerificationResponse;
import com.be.scamshield.dto.response.DomainVerificationResponse.SafeBrowsing;
import com.be.scamshield.entity.PartnerDomainVerification;
import com.be.scamshield.entity.PartnerProfile;
import com.be.scamshield.exception.*;
import com.be.scamshield.external.DomainSafetyClient;
import com.be.scamshield.repository.PartnerDomainVerificationRepository;
import com.be.scamshield.repository.PartnerProfileRepository;
import com.be.scamshield.service.IOtpService;
import com.be.scamshield.service.PartnerDomainVerificationService;
import com.be.scamshield.util.VietnamPhoneNumbers;
import com.be.scamshield.util.PartnerDomainDeadline;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.data.domain.PageRequest;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;
import java.nio.charset.StandardCharsets;
import java.security.*;
import java.time.*;
import java.util.*;

@Service @RequiredArgsConstructor @Slf4j
public class PartnerDomainVerificationServiceImpl implements PartnerDomainVerificationService {
    private static final SecureRandom RANDOM = new SecureRandom();
    private static final String HOST = "_scamshield-verification";
    private final PartnerDomainVerificationRepository verifications;
    private final PartnerProfileRepository profiles;
    private final IOtpService otpService;
    private final DomainSafetyClient safetyClient;
    private final TransactionTemplate transactions;
    private final Clock applicationClock;

    private LocalDateTime now() { return LocalDateTime.now(applicationClock); }

    static String randomToken() {
        byte[] bytes = new byte[32]; RANDOM.nextBytes(bytes);
        return Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
    }

    static String hash(String token) {
        try {
            return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256")
                    .digest(token.getBytes(StandardCharsets.UTF_8)));
        } catch (NoSuchAlgorithmException ex) { throw new IllegalStateException(ex); }
    }

    private PartnerProfile pending(Long id) {
        PartnerProfile profile = verifications.findProfileLocked(id)
                .orElseThrow(() -> new UnauthorizedException("Phiên truy cập không hợp lệ; vui lòng xác thực OTP"));
        if (profile.getVerificationStatus() != PartnerVerificationStatus.PENDING) {
            throw new PartnerReviewConflictException("Hồ sơ đã được xử lý; không còn ở trạng thái chờ duyệt");
        }
        if (profile.getOfficialDomain() == null || profile.getOfficialDomain().isBlank()) {
            throw new BadRequestException("Hồ sơ chưa có tên miền để xác minh; vui lòng liên hệ hỗ trợ");
        }
        return profile;
    }

    private PartnerDomainVerification newChallenge(PartnerProfile profile) {
        var v = new PartnerDomainVerification(); v.setProfileId(profile.getId());
        resetChallenge(v, profile.getOfficialDomain());
        return v;
    }

    private void resetChallenge(PartnerDomainVerification v, String domain) {
        v.setDomain(domain); v.setToken(randomToken()); v.setExpiresAt(now().plusDays(7));
        v.setVerifiedAt(null); v.setReviewDueAt(null); v.setLastCheckedAt(null); v.setLastCheckResult(null);
        v.setSafeBrowsingStatus("NOT_CHECKED"); v.setSafeBrowsingCheckedAt(null);
        v.setNextAttemptAt(null); v.setWorkerStartedAt(null); v.setWorkerClaim(null);
        v.setSafeBrowsingAttempts(0); v.setThreatTypes(null);
    }

    private String issueSession(PartnerDomainVerification v) {
        String raw = randomToken(); v.setSessionHash(hash(raw));
        v.setSessionExpiresAt(now().plusDays(7)); v.setCsrfToken(randomToken());
        verifications.save(v); return raw;
    }

    @Override
    public String createForRegistration(Long profileId) {
        return transactions.execute(tx -> {
            PartnerProfile profile = pending(profileId);
            if (verifications.findLocked(profileId).isPresent()) {
                throw new RegistrationConflictException("Hồ sơ đã có phiên xác minh tên miền");
            }
            return issueSession(newChallenge(profile));
        });
    }

    private PartnerDomainVerification authorized(String session, String csrf, boolean mutation) {
        if (session == null || !session.matches("[A-Za-z0-9_-]{43}")) {
            throw new UnauthorizedException("Cần xác thực OTP để truy cập hồ sơ đang chờ duyệt");
        }
        String sessionHash = hash(session);
        var profileId = verifications.findProfileIdBySessionHash(sessionHash)
                .orElseThrow(() -> new UnauthorizedException("Phiên truy cập không hợp lệ; vui lòng xác thực OTP"));
        PartnerProfile profile = pending(profileId);
        var v = verifications.findLocked(profileId).orElseThrow();
        if (!sessionHash.equals(v.getSessionHash()) || v.getSessionExpiresAt() == null
                || !v.getSessionExpiresAt().isAfter(now())) {
            throw new UnauthorizedException("Phiên truy cập đã hết hạn; vui lòng xác thực OTP");
        }
        if (!profile.getOfficialDomain().equals(v.getDomain())) {
            throw new PartnerReviewConflictException("Tên miền đã thay đổi; vui lòng khôi phục quyền bằng OTP");
        }
        if (mutation && (csrf == null || v.getCsrfToken() == null || !MessageDigest.isEqual(
                csrf.getBytes(StandardCharsets.UTF_8), v.getCsrfToken().getBytes(StandardCharsets.UTF_8)))) {
            throw new AccessDeniedException("Phiên xác thực bảo mật không hợp lệ; vui lòng tải lại trang");
        }
        if (mutation) PartnerDomainDeadline.requireOpen(v, now());
        return v;
    }

    @Override
    public DomainVerificationResponse current(String session) {
        return transactions.execute(tx -> response(authorized(session, null, false), true));
    }

    @Override
    public DomainVerificationResponse challenge(String session, String csrf) {
        return transactions.execute(tx -> {
            var v = authorized(session, csrf, true);
            PartnerDomainDeadline.requireOpen(v, now());
            verifications.save(v);
            return response(v, true);
        });
    }

    private record CheckIntent(Long profileId, String token, String domain) { }

    @Override
    public DomainVerificationResponse check(String session, String csrf) {
        CheckIntent intent = transactions.execute(tx -> {
            var v = authorized(session, csrf, true);
            if (v.getVerifiedAt() != null) return null;
            if (!v.getExpiresAt().isAfter(now())) throw new PartnerReviewConflictException("Hồ sơ đã hết hạn xác thực tên miền");
            if (v.getLastCheckedAt() != null && v.getLastCheckedAt().plusSeconds(30).isAfter(now())) {
                throw new OtpRateLimitException("Vui lòng đợi 30 giây trước khi kiểm tra DNS lại");
            }
            v.setLastCheckedAt(now()); v.setLastCheckResult("CHECKING"); verifications.save(v);
            return new CheckIntent(v.getProfileId(), v.getToken(), v.getDomain());
        });
        if (intent == null) return current(session);
        var result = safetyClient.verifyTxt(HOST + "." + intent.domain(), "scamshield-verification=" + intent.token());
        log.info("Partner domain DNS check: profileId={} domain={} result={}", intent.profileId(), intent.domain(), result);
        return transactions.execute(tx -> {
            var v = authorized(session, csrf, true);
            if (!v.getProfileId().equals(intent.profileId()) || !intent.token().equals(v.getToken()) || !intent.domain().equals(v.getDomain())) {
                throw new PartnerReviewConflictException("Yêu cầu DNS đã thay đổi; vui lòng tải lại trang");
            }
            if (v.getVerifiedAt() != null) return response(v, true);
            if (!v.getExpiresAt().isAfter(now())) throw new PartnerReviewConflictException("Hồ sơ đã hết hạn xác thực tên miền");
            v.setLastCheckResult(result.name());
            if (result == DomainSafetyClient.DnsResult.MATCHED) {
                v.setVerifiedAt(now()); v.setReviewDueAt(v.getVerifiedAt().plusHours(48));
                v.setSafeBrowsingStatus("QUEUED"); v.setNextAttemptAt(now());
            }
            verifications.save(v);
            return response(v, true);
        });
    }

    private Optional<PartnerProfile> recoveryProfile(DomainRecoveryRequest request) {
        return profiles.findForDomainRecovery(request.taxCode(), VietnamPhoneNumbers.nationalMobile(request.phoneNumber()))
                .filter(p -> p.getVerificationStatus() == PartnerVerificationStatus.PENDING)
                .filter(p -> Boolean.TRUE.equals(p.getUser().getIsPhoneVerified()))
                .filter(p -> p.getContactPhone().equals(p.getUser().getPhoneNumber()));
    }

    @Override
    public void requestRecovery(DomainRecoveryRequest request) {
        // A uniform response avoids disclosing whether an applicant exists.
        recoveryProfile(request).ifPresent(p -> otpService.sendDomainRecoveryOtp(p.getContactPhone(), request.recaptchaToken()));
    }

    @Override
    public String recover(DomainRecoveryRequest request) {
        var profile = recoveryProfile(request)
                .orElseThrow(() -> new BadRequestException("Không thể khôi phục phiên; kiểm tra thông tin hồ sơ và OTP"));
        if (request.otp() == null) throw new BadRequestException("Cần nhập OTP gồm 6 chữ số");
        String verifiedPhone = profile.getContactPhone();
        otpService.verifyOtp(verifiedPhone, request.otp(), OtpType.PARTNER_DOMAIN_PHONE);
        return transactions.execute(tx -> {
            var current = pending(profile.getId());
            if (!verifiedPhone.equals(current.getContactPhone()) || !verifiedPhone.equals(current.getUser().getPhoneNumber())
                    || !Boolean.TRUE.equals(current.getUser().getIsPhoneVerified())) {
                throw new PartnerReviewConflictException("Thông tin liên hệ đã thay đổi; vui lòng khôi phục bằng OTP mới");
            }
            var v = verifications.findLocked(current.getId()).orElseGet(() -> newChallenge(current));
            PartnerDomainDeadline.requireOpen(v, now());
            if (!current.getOfficialDomain().equals(v.getDomain())) resetChallenge(v, current.getOfficialDomain());
            return issueSession(v);
        });
    }

    private DomainVerificationResponse response(PartnerDomainVerification v, boolean applicant) {
        String state = v.getVerifiedAt() != null ? "VERIFIED" : v.getExpiresAt().isAfter(now()) ? "PENDING" : "EXPIRED";
        List<String> threats = v.getThreatTypes() == null || v.getThreatTypes().isBlank() ? List.of() : List.of(v.getThreatTypes().split(","));
        String provider = safetyClient.providerLabel();
        if (provider == null || provider.isBlank()) {
            provider = "Kiểm tra an toàn tên miền";
        }
        return new DomainVerificationResponse(v.getDomain(), state, HOST + "." + v.getDomain(), HOST,
                applicant ? "scamshield-verification=" + v.getToken() : null, v.getExpiresAt(),
                v.getVerifiedAt(), v.getReviewDueAt(), v.getLastCheckedAt(), v.getLastCheckResult(),
                applicant ? v.getCsrfToken() : null, new SafeBrowsing(v.getSafeBrowsingStatus(), provider,
                v.getVerifiedAt() == null ? List.of() : List.of("https://" + v.getDomain() + "/", "http://" + v.getDomain() + "/"),
                threats, v.getSafeBrowsingCheckedAt()));
    }

    @Override
    public DomainVerificationResponse evidence(Long profileId) {
        return verifications.findById(profileId).map(v -> response(v, false)).orElse(null);
    }

    @Override
    public void requireReviewable(Long profileId) {
        // Caller holds the profile lock; keep the same order as DNS and expiry.
        verifications.findLocked(profileId).ifPresent(v -> PartnerDomainDeadline.requireOpen(v, now()));
    }

    private record Work(Long id, String token, String domain, String claim) { }

    @Override
    public void processSafeBrowsing() {
        for (Long id : verifications.findWork(now(), now().minusMinutes(2), PageRequest.of(0, 10))) {
            try {
                Work work = transactions.execute(tx -> {
                    var v = verifications.findLocked(id).orElseThrow();
                    boolean queued = "QUEUED".equals(v.getSafeBrowsingStatus()) && v.getNextAttemptAt() != null && !v.getNextAttemptAt().isAfter(now());
                    boolean stale = "RUNNING".equals(v.getSafeBrowsingStatus()) && v.getWorkerStartedAt() != null && v.getWorkerStartedAt().isBefore(now().minusMinutes(2));
                    if (v.getVerifiedAt() == null || (!queued && !stale)) return null;
                    if (v.getSafeBrowsingAttempts() >= 3) { v.setSafeBrowsingStatus("UNAVAILABLE"); verifications.save(v); return null; }
                    v.setSafeBrowsingStatus("RUNNING"); v.setWorkerStartedAt(now()); v.setWorkerClaim(randomToken());
                    v.setSafeBrowsingAttempts(v.getSafeBrowsingAttempts() + 1); verifications.save(v);
                    return new Work(id, v.getToken(), v.getDomain(), v.getWorkerClaim());
                });
                if (work == null) continue;
                var result = safetyClient.checkSafety(work.domain());
                transactions.executeWithoutResult(tx -> {
                    var v = verifications.findLocked(work.id()).orElseThrow();
                    if (!work.claim().equals(v.getWorkerClaim()) || !work.token().equals(v.getToken()) || !work.domain().equals(v.getDomain())) return;
                    v.setSafeBrowsingCheckedAt(now()); v.setThreatTypes(String.join(",", result.threats()));
                    if ("UNAVAILABLE".equals(result.status()) && v.getSafeBrowsingAttempts() < 3) {
                        v.setSafeBrowsingStatus("QUEUED"); v.setNextAttemptAt(now().plusMinutes(v.getSafeBrowsingAttempts()));
                    } else { v.setSafeBrowsingStatus(result.status()); v.setNextAttemptAt(null); }
                    v.setWorkerClaim(null); v.setWorkerStartedAt(null); verifications.save(v);
                });
            } catch (RuntimeException ex) {
                // Persisted RUNNING leases are recovered next time after the bounded timeout.
                log.warn("Domain safety job failed for profile {} ({})", id, ex.getClass().getSimpleName());
            }
        }
    }
}
