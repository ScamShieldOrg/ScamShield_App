package com.be.scamshield.dto.admin;

import com.be.scamshield.constant.AuditLogActionGroup;

import java.time.OffsetDateTime;

public record AdminAuditLogResponse(
        Long id, Long actorUserId, String actorName, String action,
        String entityType, Long entityId, String previousValue, String newValue,
        String reasonCode, String reason, OffsetDateTime createdAt, AuditLogActionGroup actionGroup
) {}
