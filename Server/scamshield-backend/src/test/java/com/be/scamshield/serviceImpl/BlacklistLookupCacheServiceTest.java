package com.be.scamshield.serviceImpl;

import com.be.scamshield.constant.ConfirmedIndicatorStatus;
import com.be.scamshield.constant.IndicatorType;
import com.be.scamshield.entity.ConfirmedIndicator;
import com.be.scamshield.entity.Indicator;
import com.be.scamshield.entity.ScamCategory;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.data.redis.core.ValueOperations;
import tools.jackson.databind.ObjectMapper;

import java.time.LocalDateTime;
import java.util.Arrays;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyList;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class BlacklistLookupCacheServiceTest {

        @Mock
        private ObjectProvider<StringRedisTemplate> redisProvider;

        @Mock
        private StringRedisTemplate redisTemplate;

        @Mock
        private ValueOperations<String, String> valueOps;

        private final ObjectMapper objectMapper = new ObjectMapper();
        private BlacklistLookupCacheService cacheService;

        @BeforeEach
        void setUp() {
                cacheService = new BlacklistLookupCacheService(redisProvider, objectMapper, 300L, true);
        }

        @Test
        void lookupActive_ReturnsCachedMatchTreatsLegacyNoneAsMissAndRespectsConfirmedAt() {
                when(redisProvider.getIfAvailable()).thenReturn(redisTemplate);
                when(redisTemplate.opsForValue()).thenReturn(valueOps);

                Indicator hitIndicator = Indicator.builder().id(10L).type(IndicatorType.PHONE)
                                .normalizedValue("0912443882").build();
                Indicator legacyAbsentIndicator = Indicator.builder().id(11L).type(IndicatorType.URL)
                                .normalizedValue("safe.vn").build();
                Indicator missIndicator = Indicator.builder().id(12L).type(IndicatorType.URL)
                                .normalizedValue("unknown.vn").build();
                Indicator futureConfirmedIndicator = Indicator.builder().id(13L).type(IndicatorType.PHONE)
                                .normalizedValue("0999888777").build();

                String cachedJson = objectMapper.writeValueAsString(new BlacklistLookupCacheService.CachedEntry(
                                50L, 10L, 2L, "VIEN_THONG", "Giả Mạo Viễn Thông", "Mạo danh nhà mạng",
                                LocalDateTime.of(2026, 11, 1, 10, 0)));
                String futureJson = objectMapper.writeValueAsString(new BlacklistLookupCacheService.CachedEntry(
                                51L, 13L, 2L, "VIEN_THONG", "Giả Mạo Viễn Thông", "Xác nhận sau checkTime",
                                LocalDateTime.of(2026, 12, 2, 10, 0)));
                when(valueOps.multiGet(List.of(
                                BlacklistLookupCacheService.cacheKey(10L),
                                BlacklistLookupCacheService.cacheKey(11L),
                                BlacklistLookupCacheService.cacheKey(12L),
                                BlacklistLookupCacheService.cacheKey(13L),
                                BlacklistLookupCacheService.versionKey(10L),
                                BlacklistLookupCacheService.versionKey(11L),
                                BlacklistLookupCacheService.versionKey(12L),
                                BlacklistLookupCacheService.versionKey(13L)))).thenReturn(Arrays.asList(
                                                cachedJson, BlacklistLookupCacheService.ABSENT_MARKER, null, futureJson,
                                                "1", "2", null, "3"));

                Map<Long, Indicator> known = new LinkedHashMap<>();
                known.put(10L, hitIndicator);
                known.put(11L, legacyAbsentIndicator);
                known.put(12L, missIndicator);
                known.put(13L, futureConfirmedIndicator);

                var result = cacheService.lookupActive(known, LocalDateTime.of(2026, 12, 1, 10, 0));

                assertThat(result.activeHits()).hasSize(1);
                ConfirmedIndicator hit = result.activeHits().getFirst();
                assertThat(hit.getId()).isEqualTo(50L);
                assertThat(hit.getIndicator()).isEqualTo(hitIndicator);
                assertThat(hit.getCategory().getCode()).isEqualTo("VIEN_THONG");
                assertThat(hit.getPublicReason()).isEqualTo("Mạo danh nhà mạng");
                assertThat(result.cacheMissIds()).containsExactly(11L, 12L);
                assertThat(result.missGenerations()).containsEntry(11L,
                                new BlacklistLookupCacheService.CacheGeneration(0L, "2"));
                assertThat(result.missGenerations()).containsEntry(12L,
                                new BlacklistLookupCacheService.CacheGeneration(0L, "0"));
                verify(redisTemplate).delete(BlacklistLookupCacheService.cacheKey(11L));
        }

        @Test
        void populate_CachesOnlyActiveEntriesWithVersionCheckAndSkipsNegativeEntries() {
                when(redisProvider.getIfAvailable()).thenReturn(redisTemplate);
                when(redisTemplate.execute(
                                eq(BlacklistLookupCacheService.POPULATE_IF_VERSION_MATCHES_SCRIPT),
                                eq(List.of(BlacklistLookupCacheService.cacheKey(10L),
                                                BlacklistLookupCacheService.versionKey(10L))),
                                eq("0"),
                                any(String.class),
                                eq("300"))).thenReturn(1L);

                Indicator ind = Indicator.builder().id(10L).type(IndicatorType.PHONE).normalizedValue("0912443882")
                                .build();
                ScamCategory cat = ScamCategory.builder().id(2L).code("VIEN_THONG").name("Viễn thông").build();
                ConfirmedIndicator active = ConfirmedIndicator.builder()
                                .id(50L)
                                .indicator(ind)
                                .category(cat)
                                .status(ConfirmedIndicatorStatus.ACTIVE)
                                .publicReason("Lừa đảo OTP")
                                .confirmedAt(LocalDateTime.of(2026, 11, 1, 10, 0))
                                .build();

                Map<Long, BlacklistLookupCacheService.CacheGeneration> generations = Map.of(
                                10L, new BlacklistLookupCacheService.CacheGeneration(0L, "0"),
                                11L, new BlacklistLookupCacheService.CacheGeneration(0L, "0"));

                cacheService.populate(List.of(10L, 11L), List.of(active), generations);

                ArgumentCaptor<Object> payloadCaptor = ArgumentCaptor.forClass(Object.class);
                verify(redisTemplate).execute(
                                eq(BlacklistLookupCacheService.POPULATE_IF_VERSION_MATCHES_SCRIPT),
                                eq(List.of(BlacklistLookupCacheService.cacheKey(10L),
                                                BlacklistLookupCacheService.versionKey(10L))),
                                eq("0"),
                                payloadCaptor.capture(),
                                eq("300"));
                assertThat(payloadCaptor.getValue().toString()).contains("\"confirmedIndicatorId\":50")
                                .contains("Lừa đảo OTP");
                verify(redisTemplate, never()).execute(
                                eq(BlacklistLookupCacheService.POPULATE_IF_VERSION_MATCHES_SCRIPT),
                                eq(List.of(BlacklistLookupCacheService.cacheKey(11L),
                                                BlacklistLookupCacheService.versionKey(11L))),
                                any(),
                                any(),
                                any());
                verifyNoInteractions(valueOps);
        }

        @Test
        void populate_SkipsStaleWriteAfterInterveningEviction() {
                when(redisProvider.getIfAvailable()).thenReturn(redisTemplate);
                when(redisTemplate.opsForValue()).thenReturn(valueOps);
                when(valueOps.multiGet(List.of(
                                BlacklistLookupCacheService.cacheKey(10L),
                                BlacklistLookupCacheService.versionKey(10L)))).thenReturn(Arrays.asList(null, "0"));
                when(redisTemplate.execute(
                                eq(BlacklistLookupCacheService.INVALIDATE_SCRIPT),
                                eq(List.of(BlacklistLookupCacheService.cacheKey(10L),
                                                BlacklistLookupCacheService.versionKey(10L))),
                                eq("86400"))).thenReturn(1L);

                Indicator ind = Indicator.builder().id(10L).type(IndicatorType.PHONE).normalizedValue("0912443882")
                                .build();
                var lookup = cacheService.lookupActive(Map.of(10L, ind), LocalDateTime.now());

                // Retraction evicts while stale DB read is in flight
                cacheService.evict(10L);

                ConfirmedIndicator staleActive = ConfirmedIndicator.builder()
                                .id(50L)
                                .indicator(ind)
                                .status(ConfirmedIndicatorStatus.ACTIVE)
                                .publicReason("Stale entry")
                                .confirmedAt(LocalDateTime.of(2026, 11, 1, 10, 0))
                                .build();

                cacheService.populate(lookup.cacheMissIds(), List.of(staleActive), lookup.missGenerations());

                verify(redisTemplate, never()).execute(
                                eq(BlacklistLookupCacheService.POPULATE_IF_VERSION_MATCHES_SCRIPT),
                                anyList(),
                                any(),
                                any(),
                                any());
        }

        @Test
        void evict_RunsAtomicInvalidationScript() {
                when(redisProvider.getIfAvailable()).thenReturn(redisTemplate);
                when(redisTemplate.execute(
                                eq(BlacklistLookupCacheService.INVALIDATE_SCRIPT),
                                eq(List.of(BlacklistLookupCacheService.cacheKey(10L),
                                                BlacklistLookupCacheService.versionKey(10L))),
                                eq("86400"))).thenReturn(1L);

                cacheService.evict(10L);

                verify(redisTemplate).execute(
                                eq(BlacklistLookupCacheService.INVALIDATE_SCRIPT),
                                eq(List.of(BlacklistLookupCacheService.cacheKey(10L),
                                                BlacklistLookupCacheService.versionKey(10L))),
                                eq("86400"));
        }

        @Test
        void evict_FailedInvalidationBypassesCacheAndRetriesUntilRedisRecovers() {
                when(redisProvider.getIfAvailable()).thenReturn(redisTemplate);
                when(redisTemplate.execute(
                                eq(BlacklistLookupCacheService.INVALIDATE_SCRIPT),
                                eq(List.of(BlacklistLookupCacheService.cacheKey(10L),
                                                BlacklistLookupCacheService.versionKey(10L))),
                                eq("86400")))
                                .thenThrow(new RuntimeException("Redis down during evict"))
                                .thenThrow(new RuntimeException("Redis still down on first lookup"))
                                .thenReturn(2L);

                cacheService.evict(10L);

                Indicator ind = Indicator.builder().id(10L).type(IndicatorType.PHONE).normalizedValue("0912443882")
                                .build();

                // While Redis invalidation still fails, cached value is bypassed and DB
                // fallback is used.
                var bypassed = cacheService.lookupActive(Map.of(10L, ind), LocalDateTime.now());
                assertThat(bypassed.activeHits()).isEmpty();
                assertThat(bypassed.cacheMissIds()).containsExactly(10L);
                assertThat(bypassed.missGenerations()).isEmpty();
                verify(valueOps, never()).multiGet(any());

                // Once Redis recovers, lookup retries invalidation, clears pending state, and
                // falls back to DB with fresh generation.
                var recovered = cacheService.lookupActive(Map.of(10L, ind), LocalDateTime.now());
                assertThat(recovered.activeHits()).isEmpty();
                assertThat(recovered.cacheMissIds()).containsExactly(10L);
                assertThat(recovered.missGenerations())
                                .containsEntry(10L, new BlacklistLookupCacheService.CacheGeneration(1L, "2"));
        }

        @Test
        void lookupActive_FallsBackToMissesWhenRedisFails() {
                when(redisProvider.getIfAvailable()).thenReturn(redisTemplate);
                when(redisTemplate.opsForValue()).thenReturn(valueOps);
                when(valueOps.multiGet(any())).thenThrow(new RuntimeException("Redis connection refused"));

                Indicator ind = Indicator.builder().id(10L).type(IndicatorType.PHONE).normalizedValue("0912443882")
                                .build();
                var result = cacheService.lookupActive(Map.of(10L, ind), LocalDateTime.now());

                assertThat(result.activeHits()).isEmpty();
                assertThat(result.cacheMissIds()).containsExactly(10L);
                assertThat(result.missGenerations()).isEmpty();
        }
}
