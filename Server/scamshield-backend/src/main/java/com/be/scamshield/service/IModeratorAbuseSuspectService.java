package com.be.scamshield.service;

import com.be.scamshield.dto.response.ModeratorAbuseSuspectResponse;

import java.util.List;

public interface IModeratorAbuseSuspectService {
    List<ModeratorAbuseSuspectResponse> getSuspects(String tab, String search);
}
