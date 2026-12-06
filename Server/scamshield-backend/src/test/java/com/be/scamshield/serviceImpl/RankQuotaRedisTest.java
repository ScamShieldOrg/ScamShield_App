package com.be.scamshield.serviceImpl;

import com.be.scamshield.entity.User;
import com.be.scamshield.external.RedisQuotaCounterServiceImpl;
import com.be.scamshield.repository.QuotaPolicyRepository;
import org.junit.jupiter.api.Test;
import org.springframework.data.redis.connection.lettuce.LettuceConnectionFactory;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.web.server.ResponseStatusException;
import org.testcontainers.containers.GenericContainer;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.atomic.AtomicInteger;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.mock;

class RankQuotaRedisTest {
    @Test
    void realRedisCapsConcurrentUsersPreservesTtlAndUsesNewDayKeys() throws Exception {
        try (var redis = new GenericContainer<>("redis:7-alpine").withExposedPorts(6379)) {
            redis.start();
            var factory = new LettuceConnectionFactory(redis.getHost(), redis.getMappedPort(6379));
            factory.afterPropertiesSet();
            factory.start();
            try {
                var template = new StringRedisTemplate(factory);
                template.afterPropertiesSet();
                var counters = new RedisQuotaCounterServiceImpl(template);
                var policies = mock(QuotaPolicyRepository.class);
                var clock = Clock.fixed(Instant.parse("2026-12-03T17:00:01Z"), ZoneOffset.UTC);
                var service = new ScamCheckQuotaService(counters, policies, clock);
                User user = User.builder().id(7L).build();
                String key = "quota:user:7:2026-12-04";
                counters.set(key, 9, Duration.ofMinutes(1));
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
                assertThat(counters.get(key)).isEqualTo(10);
                assertThat(template.getExpire(key)).isBetween(1L, 60L);
                service.releaseReservation(key);
                assertThat(counters.get(key)).isEqualTo(9);
                var tomorrow = new ScamCheckQuotaService(counters, policies,
                        Clock.fixed(Instant.parse("2026-12-04T17:00:01Z"), ZoneOffset.UTC));
                assertThat(tomorrow.getUserQuota(user).remaining()).isEqualTo(10);
                tomorrow.reserve(user, null);
                assertThat(template.getExpire("quota:user:7:2026-12-05")).isBetween(1L, 86400L);
            } finally {
                factory.destroy();
            }
        }
    }
}
