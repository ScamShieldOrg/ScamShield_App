package com.be.scamshield.serviceImpl;

import com.be.scamshield.constant.PartnerVerificationStatus;
import com.be.scamshield.entity.*;
import com.be.scamshield.external.PartnerDocumentStorageService;
import com.be.scamshield.repository.*;
import com.be.scamshield.service.PartnerEmailService;
import com.be.scamshield.support.PostgresIntegrationTest;
import jakarta.persistence.EntityManager;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.data.jpa.test.autoconfigure.DataJpaTest;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Primary;
import org.springframework.context.annotation.Import;
import org.springframework.data.domain.Pageable;
import org.springframework.mail.MailSendException;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.context.bean.override.mockito.MockitoSpyBean;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;
import java.time.*;
import tools.jackson.databind.ObjectMapper;
import java.util.List;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;

import static org.assertj.core.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

@DataJpaTest(showSql = false)
@Import({PartnerRegistrationExpiryServiceImpl.class, PartnerRegistrationExpiryPersistenceTest.Config.class})
@Transactional(propagation = Propagation.NOT_SUPPORTED)
class PartnerRegistrationExpiryPersistenceTest extends PostgresIntegrationTest {
    static final LocalDateTime NOW = LocalDateTime.of(2026, 12, 2, 12, 0);
    @TestConfiguration
    static class Config {
        @Bean @Primary Clock expiryTestClock() { return Clock.fixed(NOW.toInstant(ZoneOffset.UTC), ZoneOffset.UTC); }
        @Bean TransactionTemplate transactions(PlatformTransactionManager manager) { return new TransactionTemplate(manager); }
    }

    @Autowired PartnerRegistrationExpiryServiceImpl service;
    @Autowired PartnerRegistrationExpiryRepository expiries;
    @Autowired PartnerDomainVerificationRepository domains;
    @Autowired PartnerProfileRepository profiles;
    @Autowired UserRepository users;
    @Autowired AuditLogRepository audits;
    @Autowired EntityManager em;
    @Autowired TransactionTemplate tx;
    @MockitoSpyBean PartnerDocumentRepository documents;
    @MockitoBean PartnerEmailService email;
    @MockitoBean PartnerDocumentStorageService storage;

    @BeforeEach void clean() {
        reset(email, storage, documents);
        tx.executeWithoutResult(t -> {
            expiries.deleteAll(); expiries.flush();
            for (String entity : List.of("AuditLog", "PartnerDocument", "PartnerPasswordLink", "PartnerDomainVerification",
                    "PartnerProfile", "User", "Role")) em.createQuery("delete from " + entity).executeUpdate();
        });
    }

    private Long registration(LocalDateTime deadline, boolean verified) {
        return tx.execute(t -> {
            var role = Role.builder().name("BUSINESS_PARTNER").build(); em.persist(role);
            var user = User.builder().role(role).fullName("Applicant").email("expiry@example.com")
                    .phoneNumber("0912345678").passwordHash("test-hash").status("INACTIVE").build(); em.persist(user);
            var profile = PartnerProfile.builder().user(user).legalName("Company <A>").brandName("TEST")
                    .corporateEmail(user.getEmail()).officialDomain("expiry.example.com")
                    .verificationStatus(PartnerVerificationStatus.PENDING).createdAt(NOW.minusDays(60)).build();
            em.persist(profile);
            var proof = new PartnerDomainVerification(); proof.setProfileId(profile.getId());
            proof.setToken("t".repeat(43)); proof.setDomain(profile.getOfficialDomain()); proof.setExpiresAt(deadline);
            if (verified) proof.setVerifiedAt(NOW.minusDays(1));
            em.persist(proof);
            em.persist(PartnerDocument.builder().partner(profile).documentType("BUSINESS_LICENSE").fileName("license.pdf")
                    .contentType("application/pdf").fileSize(10L).storageStatus("READY")
                    .storageObjectKey("documents/" + profile.getId() + "/license.pdf").createdAt(NOW).build());
            em.persist(PartnerPasswordLink.builder().partner(profile).tokenHash("test-token")
                    .expiresAt(NOW.plusMinutes(10)).build());
            return profile.getId();
        });
    }

    @Test void deletesProfileUserProofLinksAndDocumentsOnlyAfterProviderAcceptsAndRetainsStorageWork() {
        Long id = registration(NOW, false);
        Long userId = profiles.findById(id).orElseThrow().getUser().getId();
        assertThat(profiles.existsActiveDomain("expiry.example.com", List.of(PartnerVerificationStatus.PENDING, PartnerVerificationStatus.VERIFIED))).isTrue();
        doAnswer(i -> {
            assertThat(profiles.existsById(id)).isTrue();
            assertThat(users.existsById(userId)).isTrue();
            return null;
        }).when(email).sendDomainExpiryRejection(eq(id), anyString(), anyString(), anyString());

        service.processExpiredRegistrations();

        verify(email).sendDomainExpiryRejection(id, "expiry@example.com", "Company <A>", "partner-domain-expired/" + id);
        assertThat(profiles.existsById(id)).isFalse();
        assertThat(users.existsById(userId)).isFalse();
        assertThat(domains.existsById(id)).isFalse();
        assertThat(documents.findByPartnerId(id)).isEmpty();
        assertThat(users.existsByEmail("expiry@example.com")).isFalse();
        assertThat(users.existsByPhoneNumber("0912345678")).isFalse();
        assertThat(profiles.existsActiveDomain("expiry.example.com", List.of(PartnerVerificationStatus.PENDING, PartnerVerificationStatus.VERIFIED))).isFalse();
        assertThat(audits.findAll((root, query, cb) -> cb.conjunction(), Pageable.unpaged()).getContent()).singleElement().satisfies(a -> {
            assertThat(a.getEntityId()).isEqualTo(id);
            assertThat(a.getActorUser()).isNull();
            assertThat(a.getAction()).isEqualTo("EXPIRE_PARTNER_REGISTRATION");
        });
        tx.executeWithoutResult(t -> assertThat(expiries.findById(id).orElseThrow().getStorageKeys())
                .containsExactly("documents/" + id + "/license.pdf"));
        verifyNoInteractions(storage);
        service.cleanupStorage();
        verify(storage).deleteDocument("documents/" + id + "/license.pdf");
        tx.executeWithoutResult(t -> assertThat(expiries.findById(id).orElseThrow().getStorageKeys()).isEmpty());
    }

    @Test void mailOutageKeepsAccountAndDomainAndRetriesSameKey() {
        Long id = registration(NOW.minusSeconds(1), false);
        doThrow(new MailSendException("timeout")).when(email).sendDomainExpiryRejection(anyLong(), anyString(), anyString(), anyString());
        service.processExpiredRegistrations();
        assertThat(profiles.existsById(id)).isTrue();
        assertThat(users.existsByEmail("expiry@example.com")).isTrue();
        assertThat(expiries.findById(id).orElseThrow().getRetryAt()).isEqualTo(NOW.plusSeconds(60));
        assertThat(expiries.findById(id).orElseThrow().getEmailAcceptedAt()).isNull();
        service.processExpiredRegistrations();
        verify(email, times(1)).sendDomainExpiryRejection(anyLong(), anyString(), anyString(), anyString());
        tx.executeWithoutResult(t -> expiries.findById(id).orElseThrow().setRetryAt(NOW));
        doNothing().when(email).sendDomainExpiryRejection(anyLong(), anyString(), anyString(), anyString());
        service.processExpiredRegistrations();
        verify(email, times(2)).sendDomainExpiryRejection(id, "expiry@example.com", "Company <A>", "partner-domain-expired/" + id);
        assertThat(profiles.existsById(id)).isFalse();
    }

    @Test void acceptedEmailIsNotResentAfterDeletionTransactionFails() {
        Long id = registration(NOW, false);
        doThrow(new IllegalStateException("DB failure")).when(documents).deleteAll(anyList());
        service.processExpiredRegistrations();
        assertThat(profiles.existsById(id)).isTrue();
        assertThat(expiries.findById(id).orElseThrow().getEmailAcceptedAt()).isEqualTo(NOW);
        reset(documents);
        tx.executeWithoutResult(t -> expiries.findById(id).orElseThrow().setRetryAt(NOW));
        service.processExpiredRegistrations();
        assertThat(profiles.existsById(id)).isFalse();
        verify(email, times(1)).sendDomainExpiryRejection(anyLong(), anyString(), anyString(), anyString());
    }

    @Test void renewedDeadlineOverridesOldProfileAge() {
        Long id = registration(NOW.plusDays(6), false);
        service.processExpiredRegistrations();
        assertThat(profiles.existsById(id)).isTrue();
        verifyNoInteractions(email);
    }

    @Test void alreadyVerifiedTxtIsExcludedEvenWhenProfileStillPending() {
        Long id = registration(NOW.minusDays(10), true);
        service.processExpiredRegistrations();
        assertThat(profiles.existsById(id)).isTrue();
        verifyNoInteractions(email);
    }

    @Test void businessReferencesPreventEmailAndDeletion() {
        Long id = registration(NOW, false);
        tx.executeWithoutResult(t -> {
            var user = profiles.findById(id).orElseThrow().getUser();
            em.persist(AuditLog.builder().actorUser(user).action("OTHER_BUSINESS_ACTION").entityType("TEST")
                    .entityId(id).reason("Unexpected activity").createdAt(NOW).build());
        });
        service.processExpiredRegistrations();
        assertThat(profiles.existsById(id)).isTrue();
        assertThat(expiries.findById(id).orElseThrow().getLastError()).isEqualTo("BUSINESS_REFERENCES_OR_ACCOUNT_CHANGED");
        verifyNoInteractions(email);
    }

    @Test void deletionQueuesSourceAndDeterministicDestinationEvenIfCopyWasNeverRecorded() {
        Long id = registration(NOW, false);
        Long documentId = tx.execute(t -> {
            var file = documents.findByPartnerId(id).getFirst();
            file.setStorageObjectKey("pending/draft/license.pdf");
            file.setStorageStatus("MOVING");
            return file.getId();
        });
        when(storage.promotedObjectKey("pending/draft/license.pdf", id, documentId))
                .thenReturn("documents/" + id + "/" + documentId + ".pdf");
        service.processExpiredRegistrations();
        assertThat(profiles.existsById(id)).isFalse();
        service.cleanupStorage();
        verify(storage).deleteDocument("pending/draft/license.pdf");
        verify(storage).deleteDocument("documents/" + id + "/" + documentId + ".pdf");
    }

    @Test void expiryDuringCopyDeletesRegistrationAndWorkerCannotRecreateDocument() {
        Long id = registration(NOW.plusSeconds(1), false);
        Long documentId = tx.execute(t -> {
            var file = documents.findByPartnerId(id).getFirst();
            file.setStorageObjectKey("pending/draft/license.pdf");
            file.setStorageStatus("MOVING");
            return file.getId();
        });
        String destination = "documents/" + id + "/" + documentId + ".pdf";
        when(storage.promotedObjectKey("pending/draft/license.pdf", id, documentId)).thenReturn(destination);
        when(storage.copyPending("pending/draft/license.pdf", id, documentId, null)).thenAnswer(i -> {
            tx.executeWithoutResult(t -> domains.findLocked(id).orElseThrow().setExpiresAt(NOW));
            service.processExpiredRegistrations();
            service.cleanupStorage();
            assertThat(profiles.existsById(id)).isFalse();
            return destination;
        });
        var worker = new PartnerRegistrationBackgroundWorker(documents, profiles, storage,
                mock(PartnerBusinessVerificationService.class), new ObjectMapper(),
                Clock.fixed(NOW.toInstant(ZoneOffset.UTC), ZoneOffset.UTC), domains, tx);
        worker.prepareDocuments();
        assertThat(profiles.existsById(id)).isFalse();
        assertThat(documents.existsById(documentId)).isFalse();
        verify(storage).deleteDocument("pending/draft/license.pdf");
        verify(storage).deleteDocument(destination);
    }

    @Test void storageFailureKeepsDurableKeysForLaterRetry() {
        Long id = registration(NOW, false);
        service.processExpiredRegistrations();
        doThrow(new IllegalStateException("storage outage")).when(storage).deleteDocument(anyString());
        service.cleanupStorage();
        assertThat(profiles.existsById(id)).isFalse();
        tx.executeWithoutResult(t -> {
            var receipt = expiries.findById(id).orElseThrow();
            assertThat(receipt.getStorageKeys()).isNotEmpty();
            receipt.setRetryAt(NOW);
        });
        reset(storage);
        service.cleanupStorage();
        tx.executeWithoutResult(t -> assertThat(expiries.findById(id).orElseThrow().getStorageKeys()).isEmpty());
    }

    @Test void secondInstanceCannotSendWhileFirstHasDeliveryLease() throws Exception {
        Long id = registration(NOW, false);
        var sending = new CountDownLatch(1);
        var release = new CountDownLatch(1);
        doAnswer(i -> {
            sending.countDown();
            assertThat(release.await(10, TimeUnit.SECONDS)).isTrue();
            return null;
        }).when(email).sendDomainExpiryRejection(anyLong(), anyString(), anyString(), anyString());
        try (var executor = Executors.newFixedThreadPool(2)) {
            var first = executor.submit(service::processExpiredRegistrations);
            try {
                assertThat(sending.await(10, TimeUnit.SECONDS)).isTrue();
                executor.submit(service::processExpiredRegistrations).get(5, TimeUnit.SECONDS);
                verify(email, times(1)).sendDomainExpiryRejection(anyLong(), anyString(), anyString(), anyString());
            } finally { release.countDown(); }
            first.get(10, TimeUnit.SECONDS);
        }
        assertThat(profiles.existsById(id)).isFalse();
    }

    @Test void staleLeaseAfterRestartCanBeReclaimed() {
        Long id = registration(NOW, false);
        tx.executeWithoutResult(t -> {
            var receipt = new PartnerRegistrationExpiry(); receipt.setProfileId(id);
            receipt.setEmail("expiry@example.com"); receipt.setPartnerName("Company <A>");
            receipt.setDeadline(NOW); receipt.setClaim("crashed-worker"); receipt.setLeaseUntil(NOW.minusSeconds(1));
            expiries.save(receipt);
        });
        service.processExpiredRegistrations();
        assertThat(profiles.existsById(id)).isFalse();
        verify(email).sendDomainExpiryRejection(anyLong(), anyString(), anyString(), anyString());
    }
}
