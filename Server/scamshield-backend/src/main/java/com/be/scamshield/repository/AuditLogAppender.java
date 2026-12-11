package com.be.scamshield.repository;

import com.be.scamshield.entity.AuditLog;

public interface AuditLogAppender {
    void append(AuditLog entry);
}
