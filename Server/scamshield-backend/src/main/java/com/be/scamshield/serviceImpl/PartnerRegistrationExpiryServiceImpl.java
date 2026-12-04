package com.be.scamshield.serviceImpl;

import com.be.scamshield.constant.PartnerVerificationStatus;
import com.be.scamshield.entity.AuditLog;
import com.be.scamshield.entity.PartnerProfile;
import com.be.scamshield.entity.PartnerRegistrationExpiry;
import com.be.scamshield.external.PartnerDocumentStorageService;
import com.be.scamshield.repository.*;
import com.be.scamshield.service.PartnerEmailService;
import com.be.scamshield.service.PartnerRegistrationExpiryService;
import com.be.scamshield.util.PartnerDomainDeadline;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;
import java.time.Clock;
import java.time.LocalDateTime;
import java.util.List;
import java.util.UUID;

@Service
@RequiredArgsConstructor
@Slf4j
public class PartnerRegistrationExpiryServiceImpl implements PartnerRegistrationExpiryService {
    private static final String REASON = "Từ chối đăng kí doanh nghiệp vì xác thực tên miền thất bại!";
    private final PartnerRegistrationExpiryRepository expiries;
    private final PartnerDomainVerificationRepository verifications;
    private final PartnerProfileRepository profiles;
    private final PartnerDocumentRepository documents;
    private final PartnerPasswordLinkRepository links;
    private final UserRepository users;
    private final AuditLogRepository auditLogs;
    private final PartnerEmailService email;
    private final PartnerDocumentStorageService storage;
    private final TransactionTemplate transactions;
    private final Clock applicationClock;

    @Value("${PARTNER_EXPIRY_BATCH_SIZE:20}")
    private int batchSize = 20;
    @Value("${PARTNER_EXPIRY_RETRY_SECONDS:60}")
    private long retrySeconds = 60;

    private LocalDateTime now() { return LocalDateTime.now(applicationClock); }
    private int batchSize() { return Math.max(1, Math.min(100, batchSize)); }
    private record Work(Long id, String claim, String email, String name, boolean mailAccepted) { }

    @Override
    public void processExpiredRegistrations() {
        for (Long id : expiries.findCandidates(now(), PageRequest.of(0, batchSize()))) {
            Work work = null;
            try {
                work = transactions.execute(tx -> claim(id));
                if (work == null) continue;
                if (!work.mailAccepted()) {
                    email.sendDomainExpiryRejection(id, work.email(), work.name(), "partner-domain-expired/" + id);
                    Work sent = work;
                    Boolean recorded = transactions.execute(tx -> {
                        // Always acquire profile before verification/expiry, also on retries.
                        if (verifications.findProfileLocked(id).isEmpty()) return false;
                        var receipt = expiries.findLocked(id).orElseThrow();
                        if (!sent.claim().equals(receipt.getClaim())) return false;
                        receipt.setEmailAcceptedAt(now());
                        return true;
                    });
                    if (!Boolean.TRUE.equals(recorded)) continue;
                }
                Work ready = work;
                transactions.executeWithoutResult(tx -> deleteRegistration(ready));
            } catch (Exception ex) {
                log.warn("Partner expiry failed: profileId={} category={}", id, ex.getClass().getSimpleName());
                if (work != null) retry(work, ex);
            }
        }
    }

    private Work claim(Long id) {
        var profile = verifications.findProfileLocked(id).orElse(null);
        if (profile == null || profile.getVerificationStatus() != PartnerVerificationStatus.PENDING) return null;
        var proof = verifications.findLocked(id).orElse(null);
        if (!PartnerDomainDeadline.expired(proof, now())) return null;
        var receipt = expiries.findLocked(id).orElseGet(() -> {
            var value = new PartnerRegistrationExpiry();
            value.setProfileId(id);
            value.setDeadline(proof.getExpiresAt());
            value.setEmail(profile.getCorporateEmail());
            value.setPartnerName(profile.getLegalName());
            return value;
        });
        if (receipt.getDeletedAt() != null || receipt.getLeaseUntil() != null && receipt.getLeaseUntil().isAfter(now())
                || receipt.getRetryAt() != null && receipt.getRetryAt().isAfter(now())) return null;
        receipt.setAttempts(receipt.getAttempts() + 1);
        if (!safeToDelete(profile)) {
            receipt.setLastError("BUSINESS_REFERENCES_OR_ACCOUNT_CHANGED");
            receipt.setRetryAt(now().plusHours(1));
            expiries.save(receipt);
            log.error("Partner expiry needs manual review: profileId={} has business references or account changes", id);
            return null;
        }
        // Snapshot payload remains stable for the provider's idempotency key across retries.
        receipt.setClaim(UUID.randomUUID().toString());
        receipt.setLeaseUntil(now().plusMinutes(5));
        expiries.save(receipt);
        return new Work(id, receipt.getClaim(), receipt.getEmail(), receipt.getPartnerName(), receipt.getEmailAcceptedAt() != null);
    }

    private boolean safeToDelete(PartnerProfile profile) {
        var user = users.findByIdForUpdate(profile.getUser().getId()).orElseThrow();
        return "INACTIVE".equals(user.getStatus()) && user.getLastLoginAt() == null
                && user.getRole() != null && "BUSINESS_PARTNER".equals(user.getRole().getName())
                && profile.getCorporateEmail() != null && profile.getCorporateEmail().equalsIgnoreCase(user.getEmail())
                && !expiries.hasBusinessReferences(profile.getId(), user.getId());
    }

    private void deleteRegistration(Work work) {
        var profile = verifications.findProfileLocked(work.id()).orElseThrow();
        var proof = verifications.findLocked(work.id()).orElseThrow();
        var receipt = expiries.findLocked(work.id()).orElseThrow();
        if (!work.claim().equals(receipt.getClaim()) || receipt.getEmailAcceptedAt() == null) return;
        if (profile.getVerificationStatus() != PartnerVerificationStatus.PENDING
                || !PartnerDomainDeadline.expired(proof, now()) || !safeToDelete(profile)) {
            throw new IllegalStateException("Expired registration changed before deletion");
        }
        var files = documents.findByPartnerId(work.id());
        for (var file : files) {
            if (file.getStorageObjectKey() != null) receipt.getStorageKeys().add(file.getStorageObjectKey());
            String key = file.getStorageObjectKey();
            if (key != null && key.startsWith("pending/")) {
                // The existing worker's destination is deterministic, even after a copy/DB crash.
                receipt.getStorageKeys().add(storage.promotedObjectKey(key, work.id(), file.getId()));
            }
        }
        documents.deleteAll(files);
        links.deleteByPartnerId(work.id());
        verifications.delete(proof);
        documents.flush();
        links.flush();
        verifications.flush();
        var user = profile.getUser();
        profiles.delete(profile);
        profiles.flush();
        users.delete(user);
        users.flush();
        auditLogs.append(AuditLog.builder().action("EXPIRE_PARTNER_REGISTRATION").entityType("PARTNER_PROFILE")
                .entityId(work.id()).previousValue("PENDING").newValue("DELETED").reason(REASON).createdAt(now()).build());
        receipt.setDeletedAt(now());
        receipt.setEmail(null);
        receipt.setPartnerName(null);
        receipt.setClaim(null);
        receipt.setLeaseUntil(null);
        receipt.setRetryAt(now());
        receipt.setLastError(null);
    }

    private void retry(Work work, Exception failure) {
        try {
            transactions.executeWithoutResult(tx -> {
                if (verifications.findProfileLocked(work.id()).isEmpty()) return;
                var receipt = expiries.findLocked(work.id()).orElseThrow();
                if (!work.claim().equals(receipt.getClaim())) return;
                receipt.setLastError(failure.getClass().getSimpleName());
                receipt.setClaim(null);
                receipt.setLeaseUntil(null);
                receipt.setRetryAt(now().plusSeconds(delay(receipt.getAttempts())));
            });
        } catch (Exception ex) {
            // If DB is unavailable, the persisted lease expires and another worker resumes.
            log.warn("Could not record partner expiry retry: profileId={}", work.id());
        }
    }

    private long delay(int attempts) {
        return Math.min(3600, Math.max(1, Math.min(3600, retrySeconds)) * (1L << Math.min(6, Math.max(0, attempts - 1))));
    }

    @Override
    public void cleanupStorage() {
        for (Long id : expiries.findStorageWork(now(), PageRequest.of(0, batchSize()))) {
            String claim = UUID.randomUUID().toString();
            try {
                List<String> keys = transactions.execute(tx -> {
                    var receipt = expiries.findLocked(id).orElseThrow();
                    if (receipt.getDeletedAt() == null || receipt.getLeaseUntil() != null && receipt.getLeaseUntil().isAfter(now())) return null;
                    receipt.setClaim(claim);
                    receipt.setLeaseUntil(now().plusMinutes(5));
                    return List.copyOf(receipt.getStorageKeys());
                });
                if (keys == null) continue;
                for (String key : keys) {
                    storage.deleteDocument(key);
                    transactions.executeWithoutResult(tx -> {
                        var receipt = expiries.findLocked(id).orElseThrow();
                        if (claim.equals(receipt.getClaim())) receipt.getStorageKeys().remove(key);
                    });
                }
                finishStorage(id, claim, null);
            } catch (Exception ex) {
                log.warn("Partner expiry storage cleanup failed: profileId={} category={}", id, ex.getClass().getSimpleName());
                finishStorage(id, claim, ex);
            }
        }
    }

    private void finishStorage(Long id, String claim, Exception failure) {
        try {
            transactions.executeWithoutResult(tx -> {
                var receipt = expiries.findLocked(id).orElseThrow();
                if (!claim.equals(receipt.getClaim())) return;
                receipt.setClaim(null);
                receipt.setLeaseUntil(null);
                receipt.setRetryAt(now().plusSeconds(Math.max(1, Math.min(3600, retrySeconds))));
                receipt.setLastError(failure == null ? null : failure.getClass().getSimpleName());
            });
        } catch (Exception ex) {
            log.warn("Could not record partner storage retry: profileId={}", id);
        }
    }
}
