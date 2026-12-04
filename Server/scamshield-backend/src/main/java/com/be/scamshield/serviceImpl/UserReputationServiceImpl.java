package com.be.scamshield.serviceImpl;

import com.be.scamshield.dto.response.UserReputationResponse;
import com.be.scamshield.dto.response.UserReputationResponse.RankBenefit;
import com.be.scamshield.entity.ReputationRank;
import com.be.scamshield.exception.UnauthorizedException;
import com.be.scamshield.repository.UserRepository;
import com.be.scamshield.repository.ReputationRankRepository;
import com.be.scamshield.repository.QuotaPolicyRepository;
import com.be.scamshield.service.IUserReputationService;
import com.be.scamshield.service.IScamCheckQuotaService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.util.ArrayList;

@Service
@RequiredArgsConstructor
public class UserReputationServiceImpl implements IUserReputationService {
    private final UserRepository users;
    private final ReputationRankRepository ranks;
    private final QuotaPolicyRepository policies;
    private final IScamCheckQuotaService quotas;

    @Override
    @Transactional(readOnly = true)
    public UserReputationResponse getReputation(Long userId) {
        if (userId == null) throw new UnauthorizedException("Vui lòng đăng nhập để xem hạng uy tín");
        var user = users.findById(userId).orElseThrow(() -> new UnauthorizedException("Phiên đăng nhập không hợp lệ"));
        if (!"ACTIVE".equals(user.getStatus())) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Tài khoản chưa hoạt động hoặc đã bị khóa");
        }
        var benefits = new ArrayList<RankBenefit>();
        var configuredRanks = ranks.findAllByOrderByMinPointsAsc();
        long expectedMin = 0;
        for (ReputationRank rank : configuredRanks) {
            if (rank.getMinPoints() != expectedMin || (rank.getMaxPoints() != null
                    && rank.getMaxPoints() < rank.getMinPoints())) throw invalidPolicy();
            var policy = policies.findByRankId(rank.getId()).orElseThrow(this::invalidPolicy);
            if (policy.getMaxChecksPerDay() == null || policy.getMaxChecksPerDay() < 0) throw invalidPolicy();
            benefits.add(new RankBenefit(rank.getId(), rank.getName(), rank.getMinPoints(),
                    rank.getMaxPoints(), policy.getMaxChecksPerDay()));
            expectedMin = rank.getMaxPoints() == null ? Long.MAX_VALUE : (long) rank.getMaxPoints() + 1;
        }
        if (benefits.isEmpty() || expectedMin != Long.MAX_VALUE) throw invalidPolicy();
        int points = user.getReputationPoints();
        var next = benefits.stream().filter(rank -> rank.minPoints() > points).findFirst().orElse(null);
        return new UserReputationResponse(points,
                user.getReputationRank() == null ? null : user.getReputationRank().getId(),
                next, benefits, quotas.getUserQuota(user));
    }

    private ResponseStatusException invalidPolicy() {
        return new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE,
                "Chính sách hạng và hạn mức chưa đầy đủ. Vui lòng liên hệ quản trị viên.");
    }
}
