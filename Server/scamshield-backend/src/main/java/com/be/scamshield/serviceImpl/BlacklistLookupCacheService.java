package com.be.scamshield.serviceImpl;

import com.be.scamshield.constant.ConfirmedIndicatorStatus;
import com.be.scamshield.entity.ConfirmedIndicator;
import com.be.scamshield.entity.Indicator;
import com.be.scamshield.entity.ScamCategory;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.data.redis.core.script.DefaultRedisScript;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import tools.jackson.databind.ObjectMapper;

import java.time.Duration;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.Collection;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.atomic.AtomicLong;

@Service
@Slf4j
public class BlacklistLookupCacheService {

    static final String KEY_PREFIX = "scamshield:blacklist:active:indicator:";
    static final String VERSION_KEY_PREFIX = "scamshield:blacklist:version:indicator:";
    static final String ABSENT_MARKER = "NONE";
    private static final int MAX_OPPORTUNISTIC_INVALIDATION_RETRIES = 20;

    static final DefaultRedisScript<Long> INVALIDATE_SCRIPT = new DefaultRedisScript<>(
            """
                    local gen = redis.call('INCR', KEYS[2])
                    redis.call('EXPIRE', KEYS[2], tonumber(ARGV[1]))
                    redis.call('DEL', KEYS[1])
                    return gen
                    """,
            Long.class);

    static final DefaultRedisScript<Long> POPULATE_IF_VERSION_MATCHES_SCRIPT = new DefaultRedisScript<>(
            """
                    local current = redis.call('GET', KEYS[2])
                    if (current or '0') ~= ARGV[1] then
                        return 0
                    end
                    redis.call('SET', KEYS[1], ARGV[2], 'EX', tonumber(ARGV[3]))
                    return 1
                    """,
            Long.class);

    private final ObjectProvider<StringRedisTemplate> redisProvider;
    private final ObjectMapper objectMapper;
    private final Duration activeTtl;
    private final Duration versionTtl;
    private final boolean enabled;
    private final ConcurrentHashMap<Long, AtomicLong> localGenerations = new ConcurrentHashMap<>();
    private final ConcurrentHashMap<Long, Long> pendingInvalidations = new ConcurrentHashMap<>();

    public record CachedEntry(
            Long confirmedIndicatorId,
            Long indicatorId,
            Long categoryId,
            String categoryCode,
            String categoryName,
            String publicReason,
            LocalDateTime confirmedAt) {
    }

    public record CacheGeneration(long localGeneration, String redisGeneration) {
    }

    public record LookupResult(
            List<ConfirmedIndicator> activeHits,
            Set<Long> cacheMissIds,
            Map<Long, CacheGeneration> missGenerations) {
        public LookupResult(List<ConfirmedIndicator> activeHits, Set<Long> cacheMissIds) {
            this(activeHits, cacheMissIds, Map.of());
        }
    }

    @Autowired
    public BlacklistLookupCacheService(
            ObjectProvider<StringRedisTemplate> redisProvider,
            ObjectMapper objectMapper,
            @Value("${app.scam-check.blacklist-cache.ttl-seconds:300}") long ttlSeconds,
            @Value("${app.scam-check.blacklist-cache.enabled:true}") boolean enabled) {
        this.redisProvider = redisProvider;
        this.objectMapper = objectMapper;
        long safeTtl = Math.max(10L, ttlSeconds);
        this.activeTtl = Duration.ofSeconds(safeTtl);
        this.versionTtl = Duration.ofSeconds(Math.max(safeTtl * 4L, 86_400L));
        this.enabled = enabled;
    }

    public LookupResult lookupActive(Map<Long, Indicator> knownIndicatorsById, LocalDateTime checkTime) {
        if (knownIndicatorsById == null || knownIndicatorsById.isEmpty()) {
            return new LookupResult(List.of(), Set.of(), Map.of());
        }
        StringRedisTemplate redis = getRedis();
        if (redis == null) {
            return new LookupResult(List.of(), new LinkedHashSet<>(knownIndicatorsById.keySet()), Map.of());
        }

        List<ConfirmedIndicator> hits = new ArrayList<>();
        Set<Long> misses = new LinkedHashSet<>();
        Map<Long, CacheGeneration> missGenerations = new LinkedHashMap<>();

        List<Long> idsToQuery = new ArrayList<>();
        Map<Long, Long> preReadLocalGenerations = new LinkedHashMap<>();
        boolean redisFailedDuringRetry = false;

        for (Long indicatorId : knownIndicatorsById.keySet()) {
            Long pendingGen = pendingInvalidations.get(indicatorId);
            if (pendingGen != null) {
                if (redisFailedDuringRetry) {
                    misses.add(indicatorId);
                    continue;
                }
                Long flushedRedisGen = tryFlushPendingInvalidation(redis, indicatorId, pendingGen);
                if (flushedRedisGen == null || pendingInvalidations.containsKey(indicatorId)) {
                    redisFailedDuringRetry = flushedRedisGen == null;
                    misses.add(indicatorId);
                    continue;
                }
                misses.add(indicatorId);
                missGenerations.put(indicatorId, new CacheGeneration(pendingGen, String.valueOf(flushedRedisGen)));
                continue;
            }
            preReadLocalGenerations.put(indicatorId, currentLocalGeneration(indicatorId));
            idsToQuery.add(indicatorId);
        }

        if (!redisFailedDuringRetry) {
            retryOtherPendingInvalidations(redis, knownIndicatorsById.keySet());
        }

        if (idsToQuery.isEmpty()) {
            return new LookupResult(hits, misses, missGenerations);
        }

        int count = idsToQuery.size();
        List<String> keys = new ArrayList<>(count * 2);
        for (Long id : idsToQuery) {
            keys.add(cacheKey(id));
        }
        for (Long id : idsToQuery) {
            keys.add(versionKey(id));
        }

        List<String> rawValues;
        try {
            rawValues = redis.opsForValue().multiGet(keys);
        } catch (RuntimeException ex) {
            log.warn("Blacklist cache lookup fallback to DB: {}", ex.getMessage());
            misses.addAll(idsToQuery);
            return new LookupResult(hits, misses, missGenerations);
        }

        if (rawValues == null || rawValues.size() != keys.size()) {
            misses.addAll(idsToQuery);
            return new LookupResult(hits, misses, missGenerations);
        }

        for (int i = 0; i < count; i++) {
            Long indicatorId = idsToQuery.get(i);
            long preReadLocalGen = preReadLocalGenerations.get(indicatorId);
            if (pendingInvalidations.containsKey(indicatorId)
                    || currentLocalGeneration(indicatorId) != preReadLocalGen) {
                misses.add(indicatorId);
                continue;
            }

            String raw = rawValues.get(i);
            String redisVersion = normalizeRedisVersion(rawValues.get(count + i));
            if (raw == null) {
                misses.add(indicatorId);
                missGenerations.put(indicatorId, new CacheGeneration(preReadLocalGen, redisVersion));
                continue;
            }
            if (ABSENT_MARKER.equals(raw)) {
                deleteKeySilently(redis, indicatorId);
                misses.add(indicatorId);
                missGenerations.put(indicatorId, new CacheGeneration(preReadLocalGen, redisVersion));
                continue;
            }
            try {
                CachedEntry entry = objectMapper.readValue(raw, CachedEntry.class);
                if (entry == null || entry.confirmedIndicatorId() == null) {
                    misses.add(indicatorId);
                    missGenerations.put(indicatorId, new CacheGeneration(preReadLocalGen, redisVersion));
                    continue;
                }
                if (entry.confirmedAt() != null && checkTime != null && entry.confirmedAt().isAfter(checkTime)) {
                    continue;
                }
                hits.add(toConfirmedIndicator(entry, knownIndicatorsById.get(indicatorId)));
            } catch (RuntimeException ex) {
                log.warn("Corrupted blacklist cache entry for indicator {}, evicting", indicatorId);
                deleteKeySilently(redis, indicatorId);
                misses.add(indicatorId);
                missGenerations.put(indicatorId, new CacheGeneration(preReadLocalGen, redisVersion));
            }
        }
        return new LookupResult(hits, misses, missGenerations);
    }

    public void populate(
            Collection<Long> queriedIndicatorIds,
            List<ConfirmedIndicator> activeMatches,
            Map<Long, CacheGeneration> expectedGenerations) {
        if (queriedIndicatorIds == null || queriedIndicatorIds.isEmpty()
                || activeMatches == null || activeMatches.isEmpty()
                || expectedGenerations == null || expectedGenerations.isEmpty()) {
            return;
        }
        StringRedisTemplate redis = getRedis();
        if (redis == null) {
            return;
        }

        Map<Long, ConfirmedIndicator> matchedByIndicatorId = new LinkedHashMap<>();
        for (ConfirmedIndicator match : activeMatches) {
            if (match != null
                    && match.getIndicator() != null
                    && match.getIndicator().getId() != null
                    && match.getStatus() != ConfirmedIndicatorStatus.RETRACTED
                    && match.getRetractedAt() == null) {
                matchedByIndicatorId.putIfAbsent(match.getIndicator().getId(), match);
            }
        }

        for (Long indicatorId : queriedIndicatorIds) {
            if (indicatorId == null) {
                continue;
            }
            ConfirmedIndicator match = matchedByIndicatorId.get(indicatorId);
            if (match == null) {
                continue;
            }
            CacheGeneration expected = expectedGenerations.get(indicatorId);
            if (expected == null) {
                continue;
            }
            if (pendingInvalidations.containsKey(indicatorId)
                    || currentLocalGeneration(indicatorId) != expected.localGeneration()) {
                log.debug("Skipping stale blacklist cache populate for indicator {}", indicatorId);
                continue;
            }
            try {
                ScamCategory category = match.getCategory();
                CachedEntry entry = new CachedEntry(
                        match.getId(),
                        indicatorId,
                        category != null ? category.getId() : null,
                        category != null ? category.getCode() : null,
                        category != null ? category.getName() : null,
                        match.getPublicReason(),
                        match.getConfirmedAt());
                String payload = objectMapper.writeValueAsString(entry);
                Long written = redis.execute(
                        POPULATE_IF_VERSION_MATCHES_SCRIPT,
                        List.of(cacheKey(indicatorId), versionKey(indicatorId)),
                        expected.redisGeneration(),
                        payload,
                        String.valueOf(activeTtl.toSeconds()));
                if (written == null || written == 0L) {
                    log.debug("Skipped stale blacklist cache write for indicator {} due to version mismatch",
                            indicatorId);
                }
            } catch (RuntimeException ex) {
                log.warn("Could not populate blacklist cache for indicator {}: {}", indicatorId, ex.getMessage());
            }
        }
    }

    public void evict(Long indicatorId) {
        if (indicatorId == null) {
            return;
        }
        invalidateNow(indicatorId);
        if (TransactionSynchronizationManager.isSynchronizationActive()) {
            TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
                @Override
                public void afterCommit() {
                    invalidateNow(indicatorId);
                }
            });
        }
    }

    private void invalidateNow(Long indicatorId) {
        long generation = nextLocalGeneration(indicatorId);
        if (!enabled) {
            return;
        }
        markPendingInvalidation(indicatorId, generation);
        StringRedisTemplate redis = getRedis();
        if (redis == null) {
            return;
        }
        tryFlushPendingInvalidation(redis, indicatorId, generation);
        retryOtherPendingInvalidations(redis, Set.of(indicatorId));
    }

    private Long tryFlushPendingInvalidation(StringRedisTemplate redis, Long indicatorId,
            long expectedPendingGeneration) {
        try {
            Long redisGen = redis.execute(
                    INVALIDATE_SCRIPT,
                    List.of(cacheKey(indicatorId), versionKey(indicatorId)),
                    String.valueOf(versionTtl.toSeconds()));
            if (redisGen == null) {
                log.warn("Blacklist cache invalidation script returned null for indicator {} (will retry/bypass)",
                        indicatorId);
                return null;
            }
            pendingInvalidations.remove(indicatorId, expectedPendingGeneration);
            log.info("Invalidated blacklist cache for indicator {}: redisVersion={}", indicatorId, redisGen);
            return redisGen;
        } catch (RuntimeException ex) {
            log.warn("Could not invalidate blacklist cache for indicator {} (will retry/bypass): {}", indicatorId,
                    ex.getMessage());
            return null;
        }
    }

    private void retryOtherPendingInvalidations(StringRedisTemplate redis, Set<Long> skipIds) {
        if (pendingInvalidations.isEmpty()) {
            return;
        }
        int attempted = 0;
        for (Map.Entry<Long, Long> entry : pendingInvalidations.entrySet()) {
            if (attempted >= MAX_OPPORTUNISTIC_INVALIDATION_RETRIES) {
                break;
            }
            Long indicatorId = entry.getKey();
            if (skipIds.contains(indicatorId)) {
                continue;
            }
            attempted++;
            if (tryFlushPendingInvalidation(redis, indicatorId, entry.getValue()) == null) {
                break;
            }
        }
    }

    private long nextLocalGeneration(Long indicatorId) {
        return localGenerations.computeIfAbsent(indicatorId, ignored -> new AtomicLong(0L)).incrementAndGet();
    }

    private long currentLocalGeneration(Long indicatorId) {
        AtomicLong counter = localGenerations.get(indicatorId);
        return counter != null ? counter.get() : 0L;
    }

    private void markPendingInvalidation(Long indicatorId, long generation) {
        pendingInvalidations.merge(indicatorId, generation, Math::max);
    }

    private static String normalizeRedisVersion(String rawVersion) {
        return (rawVersion == null || rawVersion.isBlank()) ? "0" : rawVersion.trim();
    }

    private ConfirmedIndicator toConfirmedIndicator(CachedEntry entry, Indicator indicator) {
        ScamCategory category = null;
        if (entry.categoryId() != null || entry.categoryCode() != null || entry.categoryName() != null) {
            category = ScamCategory.builder()
                    .id(entry.categoryId())
                    .code(entry.categoryCode())
                    .name(entry.categoryName())
                    .build();
        }
        return ConfirmedIndicator.builder()
                .id(entry.confirmedIndicatorId())
                .indicator(indicator)
                .category(category)
                .status(ConfirmedIndicatorStatus.ACTIVE)
                .publicReason(entry.publicReason())
                .confirmedAt(entry.confirmedAt())
                .build();
    }

    private void deleteKeySilently(StringRedisTemplate redis, Long indicatorId) {
        try {
            Boolean deleted = redis.delete(cacheKey(indicatorId));
            log.info("Removed stale blacklist cache entry for indicator {}: deleted={}", indicatorId, deleted);
        } catch (RuntimeException ex) {
            log.warn("Could not remove stale blacklist cache entry for indicator {}: {}", indicatorId, ex.getMessage());
        }
    }

    private StringRedisTemplate getRedis() {
        if (!enabled || redisProvider == null) {
            return null;
        }
        return redisProvider.getIfAvailable();
    }

    static String cacheKey(Long indicatorId) {
        return KEY_PREFIX + indicatorId;
    }

    static String versionKey(Long indicatorId) {
        return VERSION_KEY_PREFIX + indicatorId;
    }
}
