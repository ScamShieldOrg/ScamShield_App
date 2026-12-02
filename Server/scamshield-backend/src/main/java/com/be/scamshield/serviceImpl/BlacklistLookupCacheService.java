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

@Service
@Slf4j
public class BlacklistLookupCacheService {

    static final String KEY_PREFIX = "scamshield:blacklist:active:indicator:";
    static final String ABSENT_MARKER = "NONE";

    private final ObjectProvider<StringRedisTemplate> redisProvider;
    private final ObjectMapper objectMapper;
    private final Duration activeTtl;
    private final Duration absentTtl;
    private final boolean enabled;

    public record CachedEntry(
            Long confirmedIndicatorId,
            Long indicatorId,
            Long categoryId,
            String categoryCode,
            String categoryName,
            String publicReason,
            LocalDateTime confirmedAt
    ) { }

    public record LookupResult(List<ConfirmedIndicator> activeHits, Set<Long> cacheMissIds) { }

    @Autowired
    public BlacklistLookupCacheService(
            ObjectProvider<StringRedisTemplate> redisProvider,
            ObjectMapper objectMapper,
            @Value("${app.scam-check.blacklist-cache.ttl-seconds:300}") long ttlSeconds,
            @Value("${app.scam-check.blacklist-cache.enabled:true}") boolean enabled
    ) {
        this.redisProvider = redisProvider;
        this.objectMapper = objectMapper;
        long safeTtl = Math.max(10L, ttlSeconds);
        this.activeTtl = Duration.ofSeconds(safeTtl);
        this.absentTtl = Duration.ofSeconds(Math.min(safeTtl, 60L));
        this.enabled = enabled;
    }

    public LookupResult lookupActive(Map<Long, Indicator> knownIndicatorsById, LocalDateTime checkTime) {
        if (knownIndicatorsById == null || knownIndicatorsById.isEmpty()) {
            return new LookupResult(List.of(), Set.of());
        }
        StringRedisTemplate redis = getRedis();
        if (redis == null) {
            return new LookupResult(List.of(), new LinkedHashSet<>(knownIndicatorsById.keySet()));
        }

        List<Long> orderedIds = new ArrayList<>(knownIndicatorsById.keySet());
        List<String> keys = orderedIds.stream().map(BlacklistLookupCacheService::cacheKey).toList();
        List<String> rawValues;
        try {
            rawValues = redis.opsForValue().multiGet(keys);
        } catch (RuntimeException ex) {
            log.warn("Blacklist cache lookup fallback to DB: {}", ex.getMessage());
            return new LookupResult(List.of(), new LinkedHashSet<>(orderedIds));
        }

        if (rawValues == null || rawValues.size() != orderedIds.size()) {
            return new LookupResult(List.of(), new LinkedHashSet<>(orderedIds));
        }

        List<ConfirmedIndicator> hits = new ArrayList<>();
        Set<Long> misses = new LinkedHashSet<>();

        for (int i = 0; i < orderedIds.size(); i++) {
            Long indicatorId = orderedIds.get(i);
            String raw = rawValues.get(i);
            if (raw == null) {
                misses.add(indicatorId);
                continue;
            }
            if (ABSENT_MARKER.equals(raw)) {
                continue;
            }
            try {
                CachedEntry entry = objectMapper.readValue(raw, CachedEntry.class);
                if (entry == null || entry.confirmedIndicatorId() == null) {
                    misses.add(indicatorId);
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
            }
        }
        return new LookupResult(hits, misses);
    }

    public void populate(Collection<Long> queriedIndicatorIds, List<ConfirmedIndicator> activeMatches) {
        if (queriedIndicatorIds == null || queriedIndicatorIds.isEmpty()) {
            return;
        }
        StringRedisTemplate redis = getRedis();
        if (redis == null) {
            return;
        }

        Map<Long, ConfirmedIndicator> matchedByIndicatorId = new LinkedHashMap<>();
        if (activeMatches != null) {
            for (ConfirmedIndicator match : activeMatches) {
                if (match != null && match.getIndicator() != null && match.getIndicator().getId() != null) {
                    matchedByIndicatorId.putIfAbsent(match.getIndicator().getId(), match);
                }
            }
        }

        for (Long indicatorId : queriedIndicatorIds) {
            if (indicatorId == null) {
                continue;
            }
            try {
                ConfirmedIndicator match = matchedByIndicatorId.get(indicatorId);
                if (match != null) {
                    ScamCategory category = match.getCategory();
                    CachedEntry entry = new CachedEntry(
                            match.getId(),
                            indicatorId,
                            category != null ? category.getId() : null,
                            category != null ? category.getCode() : null,
                            category != null ? category.getName() : null,
                            match.getPublicReason(),
                            match.getConfirmedAt()
                    );
                    redis.opsForValue().set(cacheKey(indicatorId), objectMapper.writeValueAsString(entry), activeTtl);
                } else {
                    redis.opsForValue().set(cacheKey(indicatorId), ABSENT_MARKER, absentTtl);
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
        StringRedisTemplate redis = getRedis();
        if (redis == null) {
            return;
        }
        deleteKeySilently(redis, indicatorId);
        if (TransactionSynchronizationManager.isSynchronizationActive()) {
            TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
                @Override
                public void afterCommit() {
                    deleteKeySilently(redis, indicatorId);
                }
            });
        }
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
            log.info("Invalidated blacklist cache for indicator {}: deleted={}", indicatorId, deleted);
        } catch (RuntimeException ex) {
            log.warn("Could not invalidate blacklist cache for indicator {}: {}", indicatorId, ex.getMessage());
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
}
