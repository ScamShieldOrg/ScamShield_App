package com.be.scamshield.serviceImpl;

import com.be.scamshield.constant.IndicatorType;
import com.be.scamshield.constant.PartnerVerificationStatus;
import com.be.scamshield.entity.CheckRequest;
import com.be.scamshield.entity.CheckVerdict;
import com.be.scamshield.entity.CheckVerdictReason;
import com.be.scamshield.entity.CommunitySignal;
import com.be.scamshield.entity.ConfirmedIndicator;
import com.be.scamshield.entity.Indicator;
import com.be.scamshield.external.ScamCheckAiClient;
import com.be.scamshield.repository.CommunitySignalRepository;
import com.be.scamshield.repository.ConfirmedIndicatorRepository;
import com.be.scamshield.repository.IndicatorRepository;
import com.be.scamshield.repository.WhitelistEntryRepository;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import tools.jackson.databind.ObjectMapper;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;

@Service
@Slf4j
public class ScamCheckDecisionService {
    private final IndicatorRepository indicatorRepository;
    private final ConfirmedIndicatorRepository confirmedIndicators;
    private final WhitelistEntryRepository whitelistEntries;
    private final ScamCheckAiClient aiClient;
    private final BlacklistLookupCacheService blacklistCache;
    private final CommunitySignalRepository communitySignals;

    public ScamCheckDecisionService(
            IndicatorRepository indicatorRepository,
            ConfirmedIndicatorRepository confirmedIndicators,
            WhitelistEntryRepository whitelistEntries,
            ScamCheckAiClient aiClient
    ) {
        this(indicatorRepository, confirmedIndicators, whitelistEntries, aiClient, null, null);
    }

    public ScamCheckDecisionService(
            IndicatorRepository indicatorRepository,
            ConfirmedIndicatorRepository confirmedIndicators,
            WhitelistEntryRepository whitelistEntries,
            ScamCheckAiClient aiClient,
            BlacklistLookupCacheService blacklistCache
    ) {
        this(indicatorRepository, confirmedIndicators, whitelistEntries, aiClient, blacklistCache, null);
    }

    @Autowired
    public ScamCheckDecisionService(
            IndicatorRepository indicatorRepository,
            ConfirmedIndicatorRepository confirmedIndicators,
            WhitelistEntryRepository whitelistEntries,
            ScamCheckAiClient aiClient,
            BlacklistLookupCacheService blacklistCache,
            CommunitySignalRepository communitySignals
    ) {
        this.indicatorRepository = indicatorRepository;
        this.confirmedIndicators = confirmedIndicators;
        this.whitelistEntries = whitelistEntries;
        this.aiClient = aiClient;
        this.blacklistCache = blacklistCache;
        this.communitySignals = communitySignals;
    }

    public record Decision(CheckVerdict verdict, List<Indicator> knownIndicators) { }

    public Decision decide(CheckRequest check, List<ScamCheckInputProcessor.Candidate> candidates) {
        return decide(check, candidates, false);
    }

    public Decision decide(CheckRequest check, List<ScamCheckInputProcessor.Candidate> candidates, boolean forceTier2) {
        Map<Long, Indicator> known = new LinkedHashMap<>();
        for (var candidate : candidates) {
            IndicatorType type = switch (candidate.type()) {
                case "DOMAIN" -> IndicatorType.URL;
                default -> IndicatorType.valueOf(candidate.type());
            };
            indicatorRepository.findByTypeAndNormalizedValueInOrderByIdAsc(type, candidate.aliases())
                    .forEach(indicator -> known.putIfAbsent(indicator.getId(), indicator));
        }
        log.info("Scam check catalog lookup: checkId={}, candidateCount={}, knownIndicatorCount={}",
                check.getId(), candidates.size(), known.size());
        CheckVerdict verdict = CheckVerdict.builder().checkRequest(check).createdAt(check.getCreatedAt()).build();
        if (!known.isEmpty()) {
            var blacklist = findActiveBlacklist(known, check.getCreatedAt());
            if (!blacklist.isEmpty()) {
                var match = blacklist.getFirst();
                verdict.setVerdict("SCAM_RISK");
                verdict.setDecidedByStage("BLACKLIST");
                verdict.setMatchedIndicator(match.getIndicator());
                verdict.setPrimaryCategory(match.getCategory());
                verdict.setExplanation("Nội dung có chỉ số đã được xác nhận trong danh sách cảnh báo lừa đảo."
                        + (match.getPublicReason() == null ? "" : " " + match.getPublicReason()));

                if ("PHONE".equalsIgnoreCase(check.getInputType())) {
                    verdict.setSafetyGuidance("Dừng nghe máy hoặc chặn số điện thoại này ngay. Tuyệt đối không chuyển tiền, không làm theo hướng dẫn đe dọa và không cung cấp thông tin cá nhân hay mã OTP.");
                } else if ("URL".equalsIgnoreCase(check.getInputType()) || "DOMAIN".equalsIgnoreCase(check.getInputType())) {
                    verdict.setSafetyGuidance("Tuyệt đối không truy cập đường dẫn này, không tải tệp lạ và không nhập thông tin tài khoản hay mật khẩu.");
                } else {
                    verdict.setSafetyGuidance("Dừng tương tác, không chuyển tiền và không cung cấp mật khẩu hoặc OTP. Xác minh lại qua kênh chính thức của tổ chức liên quan.");
                }

                addReason(verdict, "CONFIRMED_INDICATOR_MATCH");
                log.info("Scam check blacklist match: checkId={}, indicatorId={}, matchCount={}",
                        check.getId(), match.getIndicator().getId(), blacklist.size());
                return new Decision(verdict, List.copyOf(known.values()));
            }
            // A trusted identifier inside a message cannot establish that the entire message is legitimate.
            if (List.of("PHONE", "URL", "DOMAIN", "BANK_ACCOUNT").contains(check.getInputType())) {
                var whitelist = whitelistEntries.findVerifiedForCheck(known.keySet(),
                        PartnerVerificationStatus.VERIFIED, check.getCreatedAt());
                if (!whitelist.isEmpty()) {
                    verdict.setVerdict("LOW_RISK");
                    verdict.setDecidedByStage("WHITELIST");
                    verdict.setMatchedIndicator(whitelist.getFirst().getIndicator());
                    verdict.setExplanation("Chỉ số khớp với thông tin chính thức đã được xác minh của đối tác.");

                    if ("PHONE".equalsIgnoreCase(check.getInputType())) {
                        verdict.setSafetyGuidance("Số điện thoại thuộc danh bạ đối tác chính thức đã được xác minh. Luôn cảnh giác nếu đầu số gọi đến yêu cầu chia sẻ mật khẩu hay mã OTP.");
                    } else if ("URL".equalsIgnoreCase(check.getInputType()) || "DOMAIN".equalsIgnoreCase(check.getInputType())) {
                        verdict.setSafetyGuidance("Đường dẫn website thuộc danh bạ đối tác chính thức đã được xác minh. Luôn kiểm tra chứng chỉ an toàn (HTTPS) khi giao dịch.");
                    } else {
                        verdict.setSafetyGuidance("Kết quả xác minh chỉ áp dụng cho chỉ số này. Không chia sẻ mật khẩu hoặc OTP; kiểm tra kỹ yêu cầu chuyển tiền và nội dung liên quan.");
                    }

                    addReason(verdict, "VERIFIED_INDICATOR_MATCH");
                    log.info("Scam check whitelist match: checkId={}, indicatorId={}, matchCount={}",
                        check.getId(), whitelist.getFirst().getIndicator().getId(), whitelist.size());
                    return new Decision(verdict, List.copyOf(known.values()));
                }
            }
        }
        Optional<CommunitySignal> communityMatch = findCommunitySignal(candidates);
        if (!List.of("MESSAGE", "URL").contains(check.getInputType())) {
            if (communityMatch.isPresent()) {
                applyCommunitySignalVerdict(verdict, communityMatch.get(), known);
                log.info("Scam check community signal match: checkId={}, signalId={}, source={}",
                        check.getId(), communityMatch.get().getId(), communityMatch.get().getSourceName());
                return new Decision(verdict, List.copyOf(known.values()));
            }
            verdict.setVerdict("UNKNOWN");
            verdict.setDecidedByStage("NONE");
            verdict.setUnknownReason("NO_DECISIVE_CURATED_MATCH");
            verdict.setExplanation("Chưa có thông tin xác minh cho chỉ số này.");
            if ("PHONE".equalsIgnoreCase(check.getInputType())) {
                verdict.setSafetyGuidance("Số điện thoại chưa có trong danh bạ xác minh. Khuyến nghị kiểm chứng danh tính người gọi qua kênh chính thức trước khi cung cấp thông tin hoặc chuyển tiền.");
            } else {
                verdict.setSafetyGuidance("Xác minh số điện thoại hoặc tài khoản qua kênh chính thức trước khi chuyển tiền hay cung cấp thông tin cá nhân.");
            }
            addReason(verdict, "NO_DECISIVE_CURATED_MATCH");
            return new Decision(verdict, List.copyOf(known.values()));
        }
        log.info("Scam check routed to AI: checkId={}, inputType={}, reason=NO_DECISIVE_CURATED_MATCH",
                check.getId(), check.getInputType());
        var result = aiClient.scan(check.getId(), check.getInputType(), check.getRawInput(), forceTier2);
        verdict.setVerdict(result.verdict());
        verdict.setDecidedByStage(result.stage());
        verdict.setConfidence(result.confidence());
        verdict.setUnknownReason(result.unknownReason());
        verdict.setExplanation(result.summary());
        verdict.setSafetyGuidance(result.guidance());
        if (result.aiDetails() != null) {
            verdict.setRiskScore(result.aiDetails().verdict().riskScore());
            verdict.setAiSnapshot(new ObjectMapper().writeValueAsString(result.aiDetails()));
        }
        addReason(verdict, result.unknownReason() == null ? "AI_VERDICT" : result.unknownReason());
        if (result.scanId() != null) {
            verdict.getReasons().add(CheckVerdictReason.builder().verdict(verdict)
                    .reasonCode("AI_SCAN_ID").sourceStage(result.stage()).detail(result.scanId()).build());
        }
        if (communityMatch.isPresent()) {
            CommunitySignal signal = communityMatch.get();
            if ("UNKNOWN".equals(verdict.getVerdict())) {
                applyCommunitySignalVerdict(verdict, signal, known);
            } else {
                verdict.getReasons().add(CheckVerdictReason.builder()
                        .verdict(verdict)
                        .reasonCode("COMMUNITY_SIGNAL_REFERENCE")
                        .sourceStage("COMMUNITY_SIGNAL")
                        .detail(signal.getSourceName())
                        .build());
            }
        }
        return new Decision(verdict, List.copyOf(known.values()));
    }

    private Optional<CommunitySignal> findCommunitySignal(List<ScamCheckInputProcessor.Candidate> candidates) {
        if (communitySignals == null || candidates == null || candidates.isEmpty()) {
            return Optional.empty();
        }
        for (var candidate : candidates) {
            if (!List.of("PHONE", "URL", "DOMAIN").contains(candidate.type())) {
                continue;
            }
            IndicatorType type = "DOMAIN".equals(candidate.type())
                    ? IndicatorType.URL
                    : IndicatorType.valueOf(candidate.type());
            Optional<CommunitySignal> match =
                    communitySignals.findFirstByIndicatorTypeAndNormalizedValueInOrderByRiskScoreDescUpdatedAtDesc(
                            type, candidate.aliases());
            if (match.isPresent()) {
                return match;
            }
        }
        return Optional.empty();
    }

    private void applyCommunitySignalVerdict(
            CheckVerdict verdict,
            CommunitySignal signal,
            Map<Long, Indicator> known
    ) {
        verdict.setVerdict("UNKNOWN");
        verdict.setDecidedByStage("COMMUNITY_SIGNAL");
        verdict.setUnknownReason("COMMUNITY_SIGNAL_MATCH");
        if (signal.getCategory() != null) {
            verdict.setPrimaryCategory(signal.getCategory());
        }
        known.values().stream()
                .filter(ind -> ind.getType() == signal.getIndicatorType()
                        && signal.getNormalizedValue().equalsIgnoreCase(ind.getNormalizedValue()))
                .findFirst()
                .ifPresent(verdict::setMatchedIndicator);

        String sourceLabel = (signal.getSourceName() != null && !signal.getSourceName().isBlank())
                ? signal.getSourceName()
                : "cộng đồng";
        String summarySuffix = (signal.getEvidenceSummary() != null && !signal.getEvidenceSummary().isBlank())
                ? " Tóm tắt: " + signal.getEvidenceSummary().trim()
                : "";
        verdict.setExplanation("Chỉ số này chưa có trong Blacklist đã xác minh của ScamShield, nhưng từng được phản ánh trên nguồn cộng đồng ("
                + sourceLabel + "). Thông tin chỉ mang tính tham khảo." + summarySuffix);
        verdict.setSafetyGuidance("Hãy thận trọng xác minh qua kênh chính thức trước khi chuyển tiền hoặc cung cấp mã OTP. "
                + "Bạn có thể gửi báo cáo kèm bằng chứng nếu gặp lừa đảo, hoặc gửi khiếu nại nếu đây là thông tin nhầm lẫn.");
        verdict.getReasons().add(CheckVerdictReason.builder()
                .verdict(verdict)
                .reasonCode("COMMUNITY_SIGNAL_MATCH")
                .sourceStage("COMMUNITY_SIGNAL")
                .detail(sourceLabel)
                .build());
    }

    private List<ConfirmedIndicator> findActiveBlacklist(Map<Long, Indicator> known, LocalDateTime checkTime) {
        if (blacklistCache == null) {
            return confirmedIndicators.findActiveForCheck(known.keySet(), checkTime);
        }
        var lookup = blacklistCache.lookupActive(known, checkTime);
        List<ConfirmedIndicator> matches = new ArrayList<>(lookup.activeHits());
        if (!lookup.cacheMissIds().isEmpty()) {
            List<ConfirmedIndicator> dbMatches = confirmedIndicators.findActiveForCheck(lookup.cacheMissIds(), checkTime);
            blacklistCache.populate(lookup.cacheMissIds(), dbMatches, lookup.missGenerations());
            matches.addAll(dbMatches);
        }
        matches.sort(Comparator.comparing(ConfirmedIndicator::getId, Comparator.nullsLast(Comparator.naturalOrder())));
        return matches;
    }

    private void addReason(CheckVerdict verdict, String code) {
        verdict.getReasons().add(CheckVerdictReason.builder().verdict(verdict)
                .reasonCode(code).sourceStage(verdict.getDecidedByStage()).build());
    }
}
