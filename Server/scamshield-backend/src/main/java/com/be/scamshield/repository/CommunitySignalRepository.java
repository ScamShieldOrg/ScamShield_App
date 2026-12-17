package com.be.scamshield.repository;

import com.be.scamshield.constant.IndicatorType;
import com.be.scamshield.constant.RagSyncStatus;
import com.be.scamshield.entity.CommunitySignal;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.stereotype.Repository;

import java.util.Collection;
import java.util.List;
import java.util.Optional;

@Repository
public interface CommunitySignalRepository
        extends JpaRepository<CommunitySignal, Long>, JpaSpecificationExecutor<CommunitySignal> {

    Optional<CommunitySignal> findByIndicatorTypeAndNormalizedValue(IndicatorType indicatorType, String normalizedValue);

    Optional<CommunitySignal> findFirstByIndicatorTypeAndNormalizedValueInOrderByRiskScoreDescUpdatedAtDesc(
            IndicatorType indicatorType,
            Collection<String> normalizedValues
    );

    List<CommunitySignal> findTop200ByOrderByUpdatedAtDescIdDesc();

    long countByRagSyncStatus(RagSyncStatus ragSyncStatus);
}
