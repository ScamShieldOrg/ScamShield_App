package com.be.scamshield.serviceImpl;

import com.be.scamshield.dto.response.GuestQuotaResponse;
import com.be.scamshield.entity.GuestSession;
import com.be.scamshield.entity.QuotaPolicy;
import com.be.scamshield.repository.GuestSessionRepository;
import com.be.scamshield.repository.QuotaPolicyRepository;
import com.be.scamshield.service.IGuestSessionService;
import com.be.scamshield.service.IQuotaCounterService;
import com.be.scamshield.service.IQuotaService;
import jakarta.servlet.http.HttpServletRequest;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.StringUtils;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.HexFormat;
import java.util.Optional;

@Service
@RequiredArgsConstructor
@Slf4j
public class QuotaServiceImpl implements IQuotaService {

    private static final ZoneId VIETNAM_ZONE = ZoneId.of("Asia/Ho_Chi_Minh");
    private static final DateTimeFormatter DATE_FORMATTER = DateTimeFormatter.ofPattern("yyyy-MM-dd");
    private static final int DEFAULT_GUEST_LIMIT = 5;

    private final IQuotaCounterService quotaCounterService;
    private final IGuestSessionService guestSessionService;
    private final GuestSessionRepository guestSessionRepository;
    private final QuotaPolicyRepository quotaPolicyRepository;

    @Override
    @Transactional(readOnly = true)
    public GuestQuotaResponse getGuestQuota(String sessionToken, HttpServletRequest httpRequest) {
        int limit = resolveGuestDailyLimit();
        String todayStr = LocalDate.now(VIETNAM_ZONE).format(DATE_FORMATTER);

        GuestSession session = null;
        String sessionKey = null;
        if (StringUtils.hasText(sessionToken)) {
            String tokenHash = hashSha256(sessionToken.trim());
            Optional<GuestSession> sessionOpt = guestSessionRepository.findBySessionTokenHash(tokenHash);
            if (sessionOpt.isPresent()) {
                session = sessionOpt.get();
                sessionKey = "quota:guest:" + session.getId() + ":" + todayStr;
            } else {
                sessionKey = "quota:guest:token:" + tokenHash + ":" + todayStr;
            }
        }

        String ipHash = (session != null && StringUtils.hasText(session.getIpHash()))
                ? session.getIpHash()
                : resolveClientIpHash(httpRequest);
        String ipKey = StringUtils.hasText(ipHash)
                ? "quota:guest:ip:" + ipHash + ":" + todayStr
                : null;

        long sessionUsed = sessionKey != null ? quotaCounterService.get(sessionKey) : 0L;
        long ipUsed = ipKey != null ? quotaCounterService.get(ipKey) : 0L;
        long usedLong = (sessionKey == null && ipKey == null)
                ? quotaCounterService.get("quota:guest:anonymous:" + todayStr)
                : Math.max(sessionUsed, ipUsed);

        int used = (int) Math.min(Math.max(0L, usedLong), Integer.MAX_VALUE);
        int remaining = Math.max(0, limit - used);

        LocalDateTime midnight = LocalDate.now(VIETNAM_ZONE).plusDays(1).atStartOfDay();

        log.info("Guest quota checked with sessionKey=[{}], ipKey=[{}]: used={}/{}, remaining={}",
                sessionKey, ipKey, used, limit, remaining);

        return GuestQuotaResponse.builder()
                .limit(limit)
                .used(used)
                .remaining(remaining)
                .resetsAt(midnight)
                .build();
    }

    private String resolveClientIpHash(HttpServletRequest httpRequest) {
        String clientIp = guestSessionService.resolveClientIp(httpRequest);
        return StringUtils.hasText(clientIp) ? hashSha256(clientIp) : null;
    }

    private int resolveGuestDailyLimit() {
        Optional<QuotaPolicy> policyOpt = quotaPolicyRepository.findByNameIgnoreCase("GUEST");
        if (policyOpt.isEmpty()) {
            policyOpt = quotaPolicyRepository.findByName("GUEST");
        }
        if (policyOpt.isPresent()) {
            Integer maxChecks = policyOpt.get().getMaxChecksPerDay();
            if (maxChecks != null && maxChecks >= 0) {
                return maxChecks;
            }
        }
        return DEFAULT_GUEST_LIMIT;
    }

    private String hashSha256(String input) {
        if (input == null) {
            return null;
        }
        try {
            MessageDigest digest = MessageDigest.getInstance("SHA-256");
            byte[] encodedhash = digest.digest(input.getBytes(StandardCharsets.UTF_8));
            return HexFormat.of().formatHex(encodedhash);
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException("SHA-256 algorithm is not available", e);
        }
    }
}
