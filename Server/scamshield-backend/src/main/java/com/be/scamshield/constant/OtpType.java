package com.be.scamshield.constant;

public enum OtpType {
    EMAIL,
    PHONE,
    PARTNER_DOMAIN_PHONE;

    public boolean isPhone() {
        return this == PHONE || this == PARTNER_DOMAIN_PHONE;
    }
}
