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

import java.time.Duration;
import java.time.LocalDateTime;
import java.util.Arrays;
import java.util.List;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.verify;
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
    void lookupActive_ReturnsCachedMatchAndTracksMisses() {
        when(redisProvider.getIfAvailable()).thenReturn(redisTemplate);
        when(redisTemplate.opsForValue()).thenReturn(valueOps);

        Indicator hitIndicator = Indicator.builder().id(10L).type(IndicatorType.PHONE).normalizedValue("0912443882").build();
        Indicator absentIndicator = Indicator.builder().id(11L).type(IndicatorType.URL).normalizedValue("safe.vn").build();
        Indicator missIndicator = Indicator.builder().id(12L).type(IndicatorType.URL).normalizedValue("unknown.vn").build();

        String cachedJson = objectMapper.writeValueAsString(new BlacklistLookupCacheService.CachedEntry(
                50L, 10L, 2L, "VIEN_THONG", "Giả Mạo Viễn Thông", "Mạo danh nhà mạng",
                LocalDateTime.of(2026, 11, 1, 10, 0)
        ));
        when(valueOps.multiGet(List.of(
                BlacklistLookupCacheService.cacheKey(10L),
                BlacklistLookupCacheService.cacheKey(11L),
                BlacklistLookupCacheService.cacheKey(12L)
        ))).thenReturn(Arrays.asList(cachedJson, BlacklistLookupCacheService.ABSENT_MARKER, null));

        Map<Long, Indicator> known = new java.util.LinkedHashMap<>();
        known.put(10L, hitIndicator);
        known.put(11L, absentIndicator);
        known.put(12L, missIndicator);

        var result = cacheService.lookupActive(known, LocalDateTime.of(2026, 12, 1, 10, 0));

        assertThat(result.activeHits()).hasSize(1);
        ConfirmedIndicator hit = result.activeHits().getFirst();
        assertThat(hit.getId()).isEqualTo(50L);
        assertThat(hit.getIndicator()).isEqualTo(hitIndicator);
        assertThat(hit.getCategory().getCode()).isEqualTo("VIEN_THONG");
        assertThat(hit.getPublicReason()).isEqualTo("Mạo danh nhà mạng");
        assertThat(result.cacheMissIds()).containsExactly(12L);
    }

    @Test
    void populate_CachesActiveEntryAndAbsentMarker() {
        when(redisProvider.getIfAvailable()).thenReturn(redisTemplate);
        when(redisTemplate.opsForValue()).thenReturn(valueOps);

        Indicator ind = Indicator.builder().id(10L).type(IndicatorType.PHONE).normalizedValue("0912443882").build();
        ScamCategory cat = ScamCategory.builder().id(2L).code("VIEN_THONG").name("Viễn thông").build();
        ConfirmedIndicator active = ConfirmedIndicator.builder()
                .id(50L)
                .indicator(ind)
                .category(cat)
                .status(ConfirmedIndicatorStatus.ACTIVE)
                .publicReason("Lừa đảo OTP")
                .confirmedAt(LocalDateTime.of(2026, 11, 1, 10, 0))
                .build();

        cacheService.populate(List.of(10L, 11L), List.of(active));

        ArgumentCaptor<String> jsonCaptor = ArgumentCaptor.forClass(String.class);
        verify(valueOps).set(eq(BlacklistLookupCacheService.cacheKey(10L)), jsonCaptor.capture(), eq(Duration.ofSeconds(300)));
        assertThat(jsonCaptor.getValue()).contains("\"confirmedIndicatorId\":50").contains("Lừa đảo OTP");

        verify(valueOps).set(eq(BlacklistLookupCacheService.cacheKey(11L)), eq(BlacklistLookupCacheService.ABSENT_MARKER), eq(Duration.ofSeconds(60)));
    }

    @Test
    void evict_DeletesIndicatorKeyFromRedis() {
        when(redisProvider.getIfAvailable()).thenReturn(redisTemplate);
        when(redisTemplate.delete(BlacklistLookupCacheService.cacheKey(10L))).thenReturn(true);

        cacheService.evict(10L);

        verify(redisTemplate).delete(BlacklistLookupCacheService.cacheKey(10L));
    }

    @Test
    void lookupActive_FallsBackToMissesWhenRedisFails() {
        when(redisProvider.getIfAvailable()).thenReturn(redisTemplate);
        when(redisTemplate.opsForValue()).thenReturn(valueOps);
        when(valueOps.multiGet(any())).thenThrow(new RuntimeException("Redis connection refused"));

        Indicator ind = Indicator.builder().id(10L).type(IndicatorType.PHONE).normalizedValue("0912443882").build();
        var result = cacheService.lookupActive(Map.of(10L, ind), LocalDateTime.now());

        assertThat(result.activeHits()).isEmpty();
        assertThat(result.cacheMissIds()).containsExactly(10L);
    }
}
