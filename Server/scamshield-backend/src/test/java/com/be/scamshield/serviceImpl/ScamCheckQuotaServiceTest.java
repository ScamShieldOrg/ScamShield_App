package com.be.scamshield.serviceImpl;

import com.be.scamshield.entity.GuestSession;
import com.be.scamshield.entity.QuotaPolicy;
import com.be.scamshield.entity.ReputationRank;
import com.be.scamshield.entity.User;
import com.be.scamshield.exception.ScamCheckQuotaExceededException;
import com.be.scamshield.repository.QuotaPolicyRepository;
import com.be.scamshield.service.IQuotaCounterService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import org.springframework.web.server.ResponseStatusException;

import java.time.Clock;
import java.time.Instant;
import java.time.LocalDateTime;
import java.time.ZoneOffset;
import java.time.ZoneId;
import java.time.Duration;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.stream.LongStream;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

class ScamCheckQuotaServiceTest {
    private final QuotaCounterServiceImpl counters = new QuotaCounterServiceImpl();
    private final QuotaPolicyRepository policies = mock(QuotaPolicyRepository.class);
    private final Clock clock = Clock.fixed(Instant.parse("2026-10-20T17:00:01Z"), ZoneId.of("UTC"));
    private ScamCheckQuotaService service;
    private final GuestSession guest = GuestSession.builder().id(42L).build();
    private static final String KEY = "quota:guest:42:2026-10-21";

    @BeforeEach
    void setUp() {
        service = new ScamCheckQuotaService(counters, policies, clock);
    }

    @Test
    void capsConcurrentRequestsAtDailyLimitAndUsesVietnamDate() throws Exception {
        when(policies.findByNameIgnoreCase("GUEST")).thenReturn(Optional.of(policy(5)));
        AtomicInteger accepted = new AtomicInteger();
        try (var executor = Executors.newFixedThreadPool(8)) {
            for (int i = 0; i < 30; i++) executor.submit(() -> {
                try {
                    service.reserve(null, guest);
                    accepted.incrementAndGet();
                } catch (ResponseStatusException ex) {
                    assertThat(ex.getStatusCode().value()).isEqualTo(429);
                }
            });
        }
        assertThat(accepted.get()).isEqualTo(5);
        assertThat(counters.get(KEY)).isEqualTo(5);
    }

    @Test
    void explicitReservationReleaseReturnsReservedSlot() {
        String reservedKey = service.reserve(null, guest);
        assertThat(counters.get(KEY)).isEqualTo(1);
        service.releaseReservation(reservedKey);
        assertThat(counters.get(KEY)).isZero();
    }

    @Test
    void guestQuotaEnforcesIpLimitAcrossNewSessionsAndReleasesBothKeys() {
        when(policies.findByNameIgnoreCase("GUEST")).thenReturn(Optional.of(policy(2)));
        GuestSession firstSession = GuestSession.builder().id(101L).ipHash("same-ip-hash").build();
        GuestSession secondSession = GuestSession.builder().id(102L).ipHash("same-ip-hash").build();

        String r1 = service.reserve(null, firstSession);
        service.reserve(null, firstSession);

        // Even after wiping localStorage and getting a brand new session ID, the same IP is blocked
        assertThatThrownBy(() -> service.reserve(null, secondSession))
                .isInstanceOfSatisfying(ResponseStatusException.class,
                        ex -> assertThat(ex.getStatusCode().value()).isEqualTo(429));
        assertThat(counters.get("quota:guest:102:2026-10-21")).isZero();
        assertThat(counters.get("quota:guest:ip:same-ip-hash:2026-10-21")).isEqualTo(2);

        // Releasing a dual-key reservation decrements both session and IP counters
        service.releaseReservation(r1);
        assertThat(counters.get("quota:guest:101:2026-10-21")).isEqualTo(1);
        assertThat(counters.get("quota:guest:ip:same-ip-hash:2026-10-21")).isEqualTo(1);
    }

    @Test
    void zeroLimitDisablesChecksAndRankPolicyAppliesToUsers() {
        User user = User.builder().id(7L).reputationRank(ReputationRank.builder().id(2L).build()).build();
        when(policies.findByRankId(2L)).thenReturn(Optional.of(policy(0)));
        assertThatThrownBy(() -> service.reserve(user, null)).isInstanceOfSatisfying(ResponseStatusException.class,
                ex -> assertThat(ex.getStatusCode().value()).isEqualTo(429));
        assertThat(counters.get("quota:user:7:2026-10-21")).isZero();
    }

    @ParameterizedTest
    @CsvSource({"1,10", "2,20", "3,30"})
    void everyRankEnforcesItsLastSlotAndRejectsFurtherChecks(long rankId, int limit) {
        User user = User.builder().id(7L).reputationRank(ReputationRank.builder().id(rankId).build()).build();
        when(policies.findByRankId(rankId)).thenReturn(Optional.of(policy(limit)));
        for (int i = 0; i < limit; i++) service.reserve(user, null);
        assertThat(service.getUserQuota(user).remaining()).isZero();
        assertThatThrownBy(() -> service.reserve(user, null))
                .isInstanceOf(ScamCheckQuotaExceededException.class);
        assertThat(service.getUserQuota(user).used()).isEqualTo(limit);
    }

    @Test
    void rankChangesApplyImmediatelyWithoutResettingUsage() {
        User user = User.builder().id(7L).reputationRank(ReputationRank.builder().id(1L).build()).build();
        when(policies.findByRankId(1L)).thenReturn(Optional.of(policy(10)));
        when(policies.findByRankId(2L)).thenReturn(Optional.of(policy(20)));
        for (int i = 0; i < 8; i++) service.reserve(user, null);
        user.setReputationRank(ReputationRank.builder().id(2L).build());
        assertThat(service.getUserQuota(user).remaining()).isEqualTo(12);
        for (int i = 0; i < 7; i++) service.reserve(user, null);
        user.setReputationRank(ReputationRank.builder().id(1L).build());
        assertThat(service.getUserQuota(user).used()).isEqualTo(15);
        assertThat(service.getUserQuota(user).remaining()).isZero();
        assertThatThrownBy(() -> service.reserve(user, null)).isInstanceOf(ResponseStatusException.class);
    }

    @Test
    void userCounterStartsANewVietnamDayAtMidnight() {
        User user = User.builder().id(7L).build();
        var before = new ScamCheckQuotaService(counters, policies,
                Clock.fixed(Instant.parse("2026-10-20T16:59:59Z"), ZoneId.of("UTC")));
        before.reserve(user, null);
        assertThat(before.getUserQuota(user).used()).isEqualTo(1);
        assertThat(service.getUserQuota(user).used()).isZero();
        service.reserve(user, null);
        assertThat(service.getUserQuota(user).used()).isEqualTo(1);
    }

    @Test
    void onlyOneRegisteredRequestCanReserveTheLastSlot() throws Exception {
        User user = User.builder().id(7L).build();
        counters.set("quota:user:7:2026-10-21", 9, Duration.ofHours(1));
        AtomicInteger accepted = new AtomicInteger();
        try (var executor = Executors.newFixedThreadPool(8)) {
            var results = new ArrayList<Future<?>>();
            for (int i = 0; i < 30; i++) results.add(executor.submit(() -> {
                try { service.reserve(user, null); accepted.incrementAndGet(); }
                catch (ResponseStatusException ex) { assertThat(ex.getStatusCode().value()).isEqualTo(429); }
            }));
            for (var result : results) result.get();
        }
        assertThat(accepted.get()).isEqualTo(1);
        assertThat(service.getUserQuota(user).used()).isEqualTo(10);
    }

    private QuotaPolicy policy(int limit) {
        return QuotaPolicy.builder().maxChecksPerDay(limit).build();
    }

    @Test
    void registeredQuotaReadsTheSameCounterAndPolicyAsScanReservations() {
        User user = User.builder().id(7L).fullName("Nguyễn An")
                .reputationRank(ReputationRank.builder().id(2L).name("Hiệp Sĩ").build()).build();
        when(policies.findByRankId(2L)).thenReturn(Optional.of(policy(50)));
        service.reserve(user, null);

        var quota = service.getUserQuota(user);

        assertThat(quota.userId()).isEqualTo(7L);
        assertThat(quota.fullName()).isEqualTo("Nguyễn An");
        assertThat(quota.rankName()).isEqualTo("Hiệp Sĩ");
        assertThat(quota.limit()).isEqualTo(50);
        assertThat(quota.used()).isEqualTo(1);
        assertThat(quota.remaining()).isEqualTo(49);
        assertThat(quota.resetsAt()).isEqualTo(LocalDateTime.of(2026, 10, 22, 0, 0).atOffset(ZoneOffset.ofHours(7)));
    }

    @Test
    void registeredQuotaUsesRegisteredPolicyWhenNoRankPolicyExists() {
        User user = User.builder().id(7L).build();
        when(policies.findByNameIgnoreCase("REGISTERED_USER")).thenReturn(Optional.of(policy(3)));
        counters.set("quota:user:7:2026-10-21", 3, Duration.ofHours(1));

        var quota = service.getUserQuota(user);

        assertThat(quota.limit()).isEqualTo(3);
        assertThat(quota.used()).isEqualTo(3);
        assertThat(quota.remaining()).isZero();
        assertThat(quota.rankName()).isNull();
    }

    @Test
    void registeredQuotaWithMissingRankPolicyUsesRegisteredPolicy() {
        User user = User.builder().id(7L)
                .reputationRank(ReputationRank.builder().id(2L).name("Member").build()).build();
        when(policies.findByRankId(2L)).thenReturn(Optional.empty());
        when(policies.findByNameIgnoreCase("REGISTERED_USER")).thenReturn(Optional.of(policy(12)));

        var quota = service.getUserQuota(user);

        assertThat(quota.rankName()).isEqualTo("Member");
        assertThat(quota.limit()).isEqualTo(12);
        assertThat(quota.used()).isZero();
        assertThat(quota.remaining()).isEqualTo(12);
    }

    @Test
    void registeredQuotaWithNoConfiguredPolicyUsesDefaultAndIgnoresPreviousDayUsage() {
        User user = User.builder().id(7L).build();
        counters.set("quota:user:7:2026-10-20", 8, Duration.ofHours(1));

        var quota = service.getUserQuota(user);

        assertThat(quota.limit()).isEqualTo(10);
        assertThat(quota.used()).isZero();
        assertThat(quota.remaining()).isEqualTo(10);
        assertThat(quota.resetsAt()).isEqualTo(LocalDateTime.of(2026, 10, 22, 0, 0).atOffset(ZoneOffset.ofHours(7)));
    }

    @ParameterizedTest
    @CsvSource({
            "0, 0, 0, 0, 0",
            "-1, 0, 0, 0, 0",
            "3, 4, 3, 4, 0",
            "3, -1, 3, 0, 3",
            "3, 2147483648, 3, 2147483647, 0"
    })
    void registeredQuotaHandlesPolicyAndCounterBoundaries(
            int configuredLimit, long count, int expectedLimit, int expectedUsed, int expectedRemaining) {
        User user = User.builder().id(7L).build();
        IQuotaCounterService counter = mock(IQuotaCounterService.class);
        when(counter.get("quota:user:7:2026-10-21")).thenReturn(count);
        when(policies.findByNameIgnoreCase("REGISTERED_USER")).thenReturn(Optional.of(policy(configuredLimit)));

        var quota = new ScamCheckQuotaService(counter, policies, clock).getUserQuota(user);

        assertThat(quota.limit()).isEqualTo(expectedLimit);
        assertThat(quota.used()).isEqualTo(expectedUsed);
        assertThat(quota.remaining()).isEqualTo(expectedRemaining);
    }

    @Test
    void registeredQuotaReturnsServiceUnavailableWhenCounterReadFails() {
        User user = User.builder().id(7L).build();
        IQuotaCounterService counter = mock(IQuotaCounterService.class);
        when(counter.get("quota:user:7:2026-10-21")).thenThrow(new IllegalStateException("Counter unavailable"));
        var quotaService = new ScamCheckQuotaService(counter, policies, clock);

        assertThatThrownBy(() -> quotaService.getUserQuota(user))
                .isInstanceOfSatisfying(ResponseStatusException.class, error -> {
                    assertThat(error.getStatusCode().value()).isEqualTo(503);
                    assertThat(error.getReason()).isEqualTo("Chưa thể kiểm tra hạn mức. Vui lòng thử lại sau.");
                });
    }

    @Test
    void testCounterReturnsEachAtomicIncrementValueExactlyOnce() throws Exception {
        List<Future<Long>> results = new ArrayList<>();
        try (var executor = Executors.newFixedThreadPool(8)) {
            for (int i = 0; i < 100; i++) results.add(executor.submit(
                    () -> counters.incrementAndGet("sequence", Duration.ofMinutes(1))));
        }
        List<Long> values = new ArrayList<>();
        for (var result : results) values.add(result.get());
        assertThat(values).containsExactlyInAnyOrderElementsOf(LongStream.rangeClosed(1, 100).boxed().toList());
    }
}
