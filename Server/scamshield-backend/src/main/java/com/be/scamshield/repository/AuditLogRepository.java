package com.be.scamshield.repository;

import com.be.scamshield.entity.AuditLog;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.repository.Repository;

import java.util.List;

public interface AuditLogRepository extends Repository<AuditLog, Long>, AuditLogAppender {

    @EntityGraph(attributePaths = "actorUser")
    Page<AuditLog> findAll(Specification<AuditLog> specification, Pageable pageable);

    List<AuditLog> findByEntityTypeAndEntityIdOrderByCreatedAtDesc(String entityType, Long entityId);

    @EntityGraph(attributePaths = {"actorUser"})
    List<AuditLog> findByEntityTypeAndEntityIdOrderByCreatedAtDescIdDesc(String entityType, Long entityId);

}
