package com.be.scamshield.util;

import com.be.scamshield.entity.PartnerDomainVerification;
import com.be.scamshield.exception.PartnerReviewConflictException;
import java.time.LocalDateTime;

public final class PartnerDomainDeadline {
    private PartnerDomainDeadline() { }

    public static boolean expired(PartnerDomainVerification verification, LocalDateTime now) {
        return verification != null && verification.getVerifiedAt() == null
                && verification.getExpiresAt() != null && !verification.getExpiresAt().isAfter(now);
    }

    public static void requireOpen(PartnerDomainVerification verification, LocalDateTime now) {
        if (expired(verification, now)) {
            throw new PartnerReviewConflictException("Hồ sơ đã hết hạn xác thực tên miền; không thể tiếp tục đăng ký");
        }
    }
}
