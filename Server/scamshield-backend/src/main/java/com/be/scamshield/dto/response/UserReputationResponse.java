package com.be.scamshield.dto.response;

import java.util.List;

public record UserReputationResponse(
        int reputationPoints,
        Long rankId,
        RankBenefit nextRank,
        List<RankBenefit> ranks,
        UserScamCheckQuotaResponse quota
) {
    public record RankBenefit(Long id, String name, int minPoints, Integer maxPoints, int dailyCheckLimit) { }
}
