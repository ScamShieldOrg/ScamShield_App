package com.be.scamshield.dto.response;

import java.time.OffsetDateTime;

public record UserScamCheckQuotaResponse(
        Long userId,
        String fullName,
        String rankName,
        int limit,
        int used,
        int remaining,
        OffsetDateTime resetsAt
) { }
