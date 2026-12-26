package com.be.scamshield.repository;

import com.be.scamshield.entity.ConfirmedIndicator;
import com.be.scamshield.constant.IndicatorType;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.Collection;
import java.util.List;
import java.time.LocalDateTime;
import java.util.Optional;
import java.util.Set;

public interface ConfirmedIndicatorRepository extends JpaRepository<ConfirmedIndicator, Long>, JpaSpecificationExecutor<ConfirmedIndicator> {
    @Query("""
            SELECT c FROM ConfirmedIndicator c LEFT JOIN FETCH c.category
            WHERE c.indicator.id IN :ids AND c.status = com.be.scamshield.constant.ConfirmedIndicatorStatus.ACTIVE
              AND c.retractedAt IS NULL AND c.confirmedAt <= :now ORDER BY c.id
            """)
    List<ConfirmedIndicator> findActiveForCheck(Collection<Long> ids, LocalDateTime now);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("""
            SELECT c FROM ConfirmedIndicator c JOIN FETCH c.indicator i
            WHERE i.type IN :types AND i.normalizedValue IN :values
            ORDER BY c.id
            """)
    List<ConfirmedIndicator> findForDispute(Collection<IndicatorType> types, Collection<String> values);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT c FROM ConfirmedIndicator c WHERE c.id = :id")
    Optional<ConfirmedIndicator> findLockedById(Long id);

    Optional<ConfirmedIndicator> findByIndicatorId(Long indicatorId);

    interface IndicatorConfirmation {
        Long getIndicatorId();
        Long getId();
    }

    @Query("SELECT c.indicator.id AS indicatorId, c.id AS id FROM ConfirmedIndicator c WHERE c.indicator.id IN :ids")
    List<IndicatorConfirmation> findConfirmationsByIndicatorIds(@Param("ids") Collection<Long> ids);

    @Query("""
            SELECT c.indicator.id FROM ConfirmedIndicator c
            WHERE c.indicator.id IN :ids
              AND c.status = com.be.scamshield.constant.ConfirmedIndicatorStatus.ACTIVE
              AND c.retractedAt IS NULL
            """)
    Set<Long> findActiveIndicatorIds(@Param("ids") Collection<Long> ids);
}
