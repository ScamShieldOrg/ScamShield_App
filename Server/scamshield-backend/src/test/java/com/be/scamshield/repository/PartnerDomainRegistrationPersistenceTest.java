package com.be.scamshield.repository;

import com.be.scamshield.constant.PartnerVerificationStatus;
import com.be.scamshield.entity.PartnerProfile;
import com.be.scamshield.entity.User;
import com.be.scamshield.support.PostgresIntegrationTest;
import jakarta.persistence.EntityManager;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.EnumSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.data.jpa.test.autoconfigure.DataJpaTest;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;
import java.time.LocalDateTime;
import java.util.List;
import java.util.concurrent.*;
import static org.assertj.core.api.Assertions.*;

@DataJpaTest(showSql = false)
class PartnerDomainRegistrationPersistenceTest extends PostgresIntegrationTest {
    private static final List<PartnerVerificationStatus> RESERVED = List.of(PartnerVerificationStatus.PENDING, PartnerVerificationStatus.VERIFIED);
    @Autowired EntityManager em;
    @Autowired PartnerProfileRepository profiles;
    @Autowired PlatformTransactionManager transactionManager;

    @ParameterizedTest
    @EnumSource(PartnerVerificationStatus.class)
    void onlyPendingAndVerifiedProfilesReserveDomainIgnoringCase(PartnerVerificationStatus status) {
        createProfile("  EXAMPLE.COM.VN  ", "0912345678", status);
        em.flush();
        assertThat(profiles.existsActiveDomain("example.com.vn", RESERVED))
                .isEqualTo(status == PartnerVerificationStatus.PENDING || status == PartnerVerificationStatus.VERIFIED);
    }

    @Test
    @Transactional(propagation = Propagation.NOT_SUPPORTED)
    void twoSimultaneousTransactionsCannotBothClaimSameDomain() throws Exception {
        var transactions = new TransactionTemplate(transactionManager);
        var pool = Executors.newFixedThreadPool(2);
        var firstLocked = new CountDownLatch(1);
        var secondStarted = new CountDownLatch(1);
        var releaseFirst = new CountDownLatch(1);
        String domain = "concurrent.example.com.vn";
        try {
            Future<Boolean> first = pool.submit(() -> transactions.execute(tx -> {
                profiles.lockOfficialDomain("URL:" + domain);
                if (profiles.existsActiveDomain(domain, RESERVED)) return false;
                createProfile(domain, "0912345601", PartnerVerificationStatus.PENDING);
                em.flush(); firstLocked.countDown();
                await(releaseFirst);
                return true;
            }));
            assertThat(firstLocked.await(20, TimeUnit.SECONDS)).isTrue();
            Future<Boolean> second = pool.submit(() -> transactions.execute(tx -> {
                secondStarted.countDown();
                profiles.lockOfficialDomain("URL:" + domain);
                if (profiles.existsActiveDomain(domain, RESERVED)) return false;
                createProfile(domain, "0912345602", PartnerVerificationStatus.PENDING);
                em.flush(); return true;
            }));
            assertThat(secondStarted.await(10, TimeUnit.SECONDS)).isTrue();
            assertThatThrownBy(() -> second.get(200, TimeUnit.MILLISECONDS)).isInstanceOf(TimeoutException.class);
            releaseFirst.countDown();
            assertThat(first.get(20, TimeUnit.SECONDS)).isTrue();
            assertThat(second.get(20, TimeUnit.SECONDS)).isFalse();
            assertThat(profiles.findAll().stream().filter(p -> domain.equals(p.getOfficialDomain()))).hasSize(1);
        } finally {
            releaseFirst.countDown(); pool.shutdownNow();
        }
    }

    private void await(CountDownLatch latch) {
        try {
            if (!latch.await(20, TimeUnit.SECONDS)) throw new IllegalStateException("Timed out waiting for test transaction");
        } catch (InterruptedException ex) { Thread.currentThread().interrupt(); throw new IllegalStateException(ex); }
    }

    private void createProfile(String domain, String phone, PartnerVerificationStatus status) {
        User user = User.builder().fullName("Domain registration test").phoneNumber(phone)
                .email(phone + "@example.test").passwordHash("test-hash").build();
        em.persist(user);
        PartnerProfile profile = PartnerProfile.builder().user(user).legalName("Domain registration test").brandName("TEST")
                .officialDomain(domain).verificationStatus(status).createdAt(LocalDateTime.now()).build();
        em.persist(profile);
    }
}
