package com.be.scamshield.exception;

public class ProtectionConflictException extends RuntimeException {
    public ProtectionConflictException() {
        super("Mã thao tác đã được dùng cho nội dung khác.");
    }
}
