package com.be.scamshield.service;

import com.be.scamshield.dto.response.UserScamCheckQuotaResponse;
import com.be.scamshield.entity.GuestSession;
import com.be.scamshield.entity.User;

public interface IScamCheckQuotaService {
    String reserve(User user, GuestSession guest);
    void releaseReservation(String reservation);
    UserScamCheckQuotaResponse getUserQuota(User user);
}
