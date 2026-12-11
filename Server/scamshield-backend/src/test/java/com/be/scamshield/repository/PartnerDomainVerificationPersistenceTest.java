package com.be.scamshield.repository;

import com.be.scamshield.constant.PartnerVerificationStatus;
import com.be.scamshield.entity.*;
import com.be.scamshield.support.PostgresIntegrationTest;
import jakarta.persistence.EntityManager;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.data.jpa.test.autoconfigure.DataJpaTest;
import org.springframework.data.domain.PageRequest;
import java.time.LocalDateTime;
import static org.assertj.core.api.Assertions.*;

@DataJpaTest
class PartnerDomainVerificationPersistenceTest extends PostgresIntegrationTest {
    @Autowired EntityManager em;
    @Autowired PartnerDomainVerificationRepository repository;

    @Test void domainLockRefreshesStaleSessionInSamePersistenceContext() {
        var v = verification(999L);
        repository.saveAndFlush(v);
        String oldHash = v.getSessionHash();
        em.createQuery("update PartnerDomainVerification v set v.sessionHash = :hash where v.profileId = :id")
                .setParameter("hash", "new-hash").setParameter("id", 999L).executeUpdate();
        assertThat(v.getSessionHash()).isEqualTo(oldHash);
        assertThat(repository.findLocked(999L).orElseThrow().getSessionHash()).isEqualTo("new-hash");
        assertThat(repository.findProfileIdBySessionHash(oldHash)).isEmpty();
    }

    @Test void profileLockSeesAdminDecisionRatherThanCachedPendingProfile() {
        User user = User.builder().fullName("Test applicant").phoneNumber("0912345678")
                .email("dns-test@example.com").passwordHash("test-hash").build();
        em.persist(user);
        PartnerProfile profile = PartnerProfile.builder().user(user).legalName("Test business").brandName("TEST")
                .officialDomain("example.com").verificationStatus(PartnerVerificationStatus.PENDING)
                .createdAt(LocalDateTime.now()).build();
        em.persist(profile); em.flush();
        em.createQuery("update PartnerProfile p set p.verificationStatus = :status where p.id = :id")
                .setParameter("status", PartnerVerificationStatus.VERIFIED).setParameter("id", profile.getId()).executeUpdate();
        assertThat(profile.getVerificationStatus()).isEqualTo(PartnerVerificationStatus.PENDING);
        assertThat(repository.findProfileLocked(profile.getId()).orElseThrow().getVerificationStatus())
                .isEqualTo(PartnerVerificationStatus.VERIFIED);
    }

    @Test void persistedWorkQueryOnlyFindsVerifiedDomainsAndExpiredRunningLeases() {
        LocalDateTime now = LocalDateTime.now();
        var pending = verification(1L); pending.setSafeBrowsingStatus("QUEUED"); pending.setNextAttemptAt(now.minusSeconds(1));
        var verified = verification(2L); verified.setVerifiedAt(now); verified.setSafeBrowsingStatus("QUEUED"); verified.setNextAttemptAt(now.minusSeconds(1));
        var stale = verification(3L); stale.setVerifiedAt(now); stale.setSafeBrowsingStatus("RUNNING"); stale.setWorkerStartedAt(now.minusMinutes(3));
        repository.saveAndFlush(pending); repository.saveAndFlush(verified); repository.saveAndFlush(stale);
        assertThat(repository.findWork(now, now.minusMinutes(2), PageRequest.of(0, 10))).containsExactly(2L, 3L);
    }

    private PartnerDomainVerification verification(Long id) {
        var v = new PartnerDomainVerification(); v.setProfileId(id); v.setDomain("example.com");
        v.setToken("t".repeat(43)); v.setSessionHash("hash-" + id); v.setExpiresAt(LocalDateTime.now().plusDays(7));
        v.setSafeBrowsingStatus("NOT_CHECKED"); return v;
    }
}
