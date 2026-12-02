package com.be.scamshield.exception;

public class PartnerDomainConflictException extends RegistrationConflictException {
    public PartnerDomainConflictException() {
        super("Tên miền đã có hồ sơ đang chờ duyệt hoặc đã được phê duyệt. Vui lòng sử dụng tên miền khác.");
    }
}
