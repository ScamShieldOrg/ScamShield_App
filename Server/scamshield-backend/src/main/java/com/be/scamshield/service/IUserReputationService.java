package com.be.scamshield.service;

import com.be.scamshield.dto.response.UserReputationResponse;

public interface IUserReputationService {
    UserReputationResponse getReputation(Long userId);
}
