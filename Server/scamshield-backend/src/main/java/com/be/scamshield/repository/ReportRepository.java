package com.be.scamshield.repository;

import com.be.scamshield.entity.Report;
import com.be.scamshield.constant.ReportStatus;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.time.LocalDateTime;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import java.util.Set;

@Repository
public interface ReportRepository extends JpaRepository<Report, Long>, JpaSpecificationExecutor<Report> {

    Optional<Report> findFirstByReporterUser_IdAndIndicator_IdInAndStatusInOrderByIdDesc(
            Long reporterId, List<Long> indicatorIds, List<ReportStatus> statuses);

    boolean existsByIndicator_IdAndStatusIn(Long indicatorId, List<ReportStatus> statuses);

    @Query("SELECT DISTINCT r.indicator.id FROM Report r WHERE r.indicator.id IN :ids AND r.status IN :statuses")
    Set<Long> findIndicatorIdsWithReportStatusIn(
            @Param("ids") Collection<Long> ids,
            @Param("statuses") Collection<ReportStatus> statuses
    );

    List<Report> findByReporterUser_IdAndIndicator_IdInAndStatusOrderByIdDesc(
            Long reporterId, List<Long> indicatorIds, ReportStatus status);

    interface ReviewStats {
        String getBlacklistStatus();
        long getIndicatorReports();
        long getIndicatorApprovedReports();
        long getIndicatorRejectedReports();
        long getIndicatorDisputes();
        long getReporterReports();
        long getApprovedReports();
        long getDecidedReports();
        long getReporterDisputes();
        long getApprovedDisputes();
        long getDecidedDisputes();
        long getAbuseFlags();
        long getOpenFlags();
    }

    @Query(value = """
            SELECT ci.status AS "blacklistStatus",
                   ir.total AS "indicatorReports", ir.approved AS "indicatorApprovedReports",
                   ir.rejected AS "indicatorRejectedReports",
                   (SELECT count(*) FROM disputes d WHERE d.confirmed_indicator_id = ci.id AND d.status <> 'DRAFT') AS "indicatorDisputes",
                   rr.total AS "reporterReports", rr.approved AS "approvedReports", rr.decided AS "decidedReports",
                   rd.total AS "reporterDisputes", rd.approved AS "approvedDisputes", rd.decided AS "decidedDisputes",
                   af.total AS "abuseFlags", af.open_count AS "openFlags"
            FROM reports source
            LEFT JOIN confirmed_indicators ci ON ci.indicator_id = source.indicator_id
            CROSS JOIN LATERAL (
                SELECT count(*) AS total, count(*) FILTER (WHERE status = 'APPROVED') AS approved,
                       count(*) FILTER (WHERE status = 'REJECTED') AS rejected
                FROM reports WHERE indicator_id = source.indicator_id
            ) ir
            CROSS JOIN LATERAL (
                SELECT count(*) AS total, count(*) FILTER (WHERE status = 'APPROVED') AS approved,
                       count(*) FILTER (WHERE status IN ('APPROVED', 'REJECTED')) AS decided
                FROM reports WHERE reporter_user_id = source.reporter_user_id
            ) rr
            CROSS JOIN LATERAL (
                SELECT count(*) AS total, count(*) FILTER (WHERE status = 'APPROVED') AS approved,
                       count(*) FILTER (WHERE status IN ('APPROVED', 'REJECTED')) AS decided
                FROM disputes WHERE submitted_by_user_id = source.reporter_user_id AND status <> 'DRAFT'
            ) rd
            CROSS JOIN LATERAL (
                SELECT count(*) AS total, count(*) FILTER (WHERE status = 'OPEN') AS open_count
                FROM abuse_flags WHERE user_id = source.reporter_user_id
            ) af
            WHERE source.id = :reportId
            """, nativeQuery = true)
    Optional<ReviewStats> findReviewStats(@Param("reportId") Long reportId);

    List<Report> findByReporterUserIdAndIdIn(Long userId, List<Long> reportIds);

    interface AbuseReportActivity {
        long getTotalReports();
        long getRejectedReports();
        long getDistinctIndicators();
    }

    @Query("""
            select count(r) as totalReports,
                   coalesce(sum(case when r.status = com.be.scamshield.constant.ReportStatus.REJECTED then 1 else 0 end), 0) as rejectedReports,
                   count(distinct r.indicator.id) as distinctIndicators
            from Report r
            where r.reporterUser.id = :userId and r.createdAt >= :windowStart and r.createdAt <= :windowEnd
            """)
    AbuseReportActivity getAbuseReportActivity(@Param("userId") Long userId,
            @Param("windowStart") LocalDateTime windowStart, @Param("windowEnd") LocalDateTime windowEnd);

    @Override
    @EntityGraph(attributePaths = {"indicator", "category", "reporterUser"})
    Page<Report> findAll(Specification<Report> spec, Pageable pageable);

    @Override
    @EntityGraph(attributePaths = {"indicator", "category", "reporterUser"})
    Optional<Report> findById(Long id);

    @EntityGraph(attributePaths = {"indicator", "category", "reporterUser"})
    List<Report> findByIndicatorIdAndStatus(Long indicatorId, ReportStatus status);

    List<Report> findByReporterUserIdOrderByCreatedAtDesc(Long reporterUserId);
    long countByReporterUserId(Long reporterUserId);
    long countByReporterUserIdAndCreatedAtAfter(Long reporterUserId, LocalDateTime createdAt);
    long countByReporterUserIdAndStatus(Long reporterUserId, ReportStatus status);
    @Query("""
            select case when count(e) > 0 then true else false end from ReportEvidence e
            where e.report.reporterUser.id = :reporterId and e.report.indicator.id in :indicatorIds
              and e.report.status = :status and e.audioRecording.id = :audioRecordingId
            """)
    boolean existsByReporterUser_IdAndIndicator_IdInAndStatusAndAudioRecording_Id(
            @Param("reporterId") Long reporterId, @Param("indicatorIds") Collection<Long> indicatorIds,
            @Param("status") ReportStatus status, @Param("audioRecordingId") UUID audioRecordingId);

    Optional<Report> findByIdAndReporterUserId(Long id, Long reporterUserId);

    long countByStatus(ReportStatus status);

    @Query("select r from Report r where r.status in (com.be.scamshield.constant.ReportStatus.PENDING, com.be.scamshield.constant.ReportStatus.IN_REVIEW) order by r.id")
    List<Report> findPendingReportsForAssignment();

    @Query("""
            select count(r) from Report r
            where r.status = :status and exists (
                select a.id from ModerationAction a
                where a.report = r and a.action = 'IN_REVIEW'
            )
            """)
    long countStartedReviewsByStatus(@Param("status") ReportStatus status);

    interface AbuseReviewedStats {
        long getTotalReports();
        long getReviewedReports();
        long getRejectedReports();
        long getDistinctIndicators();
    }

    @Query("""
            select count(r) as totalReports,
                   coalesce(sum(case when r.status in (com.be.scamshield.constant.ReportStatus.APPROVED, com.be.scamshield.constant.ReportStatus.REJECTED) then 1 else 0 end), 0) as reviewedReports,
                   coalesce(sum(case when r.status = com.be.scamshield.constant.ReportStatus.REJECTED then 1 else 0 end), 0) as rejectedReports,
                   count(distinct r.indicator.id) as distinctIndicators
            from Report r
            where r.reporterUser.id = :userId and r.createdAt >= :windowStart and r.createdAt <= :windowEnd
            """)
    AbuseReviewedStats getAbuseReviewedStats(@Param("userId") Long userId,
            @Param("windowStart") LocalDateTime windowStart, @Param("windowEnd") LocalDateTime windowEnd);

    interface AbuseSuspectAggregate {
        Long getUserId();
        String getFullName();
        String getEmail();
        String getUserStatus();
        Integer getReputationPoints();
        LocalDateTime getJoinedAt();
        long getReports24h();
        long getReports7d();
        long getTotalReports();
        long getReviewedReports();
        long getRejectedReports();
        long getDistinctTargets();
        LocalDateTime getLatestReportAt();
    }

    @Query(value = """
            SELECT u.id AS "userId",
                   u.full_name AS "fullName",
                   u.email AS "email",
                   u.status AS "userStatus",
                   u.reputation_points AS "reputationPoints",
                   u.created_at AS "joinedAt",
                   count(r.id) FILTER (WHERE r.created_at >= :since24h) AS "reports24h",
                   count(r.id) FILTER (WHERE r.created_at >= :since7d) AS "reports7d",
                   count(r.id) AS "totalReports",
                   count(r.id) FILTER (WHERE r.created_at >= :since7d AND r.status IN ('APPROVED', 'REJECTED')) AS "reviewedReports",
                   count(r.id) FILTER (WHERE r.created_at >= :since7d AND r.status = 'REJECTED') AS "rejectedReports",
                   count(DISTINCT r.indicator_id) AS "distinctTargets",
                   max(r.created_at) AS "latestReportAt"
            FROM users u
            JOIN roles ro ON ro.id = u.role_id
            JOIN reports r ON r.reporter_user_id = u.id
            WHERE ro.name = 'REGISTERED_USER'
              AND r.created_at > COALESCE(
                    (SELECT max(COALESCE(af_d.resolved_at, af_d.created_at))
                     FROM abuse_flags af_d
                     WHERE af_d.user_id = u.id AND af_d.status = 'DISMISSED'),
                    TIMESTAMP '1970-01-01 00:00:00'
                  )
            GROUP BY u.id, u.full_name, u.email, u.status, u.reputation_points, u.created_at
            HAVING count(r.id) FILTER (WHERE r.created_at >= :since24h) >= :reports24hThreshold
                OR count(r.id) FILTER (WHERE r.created_at >= :since7d) >= :reports7dThreshold
                OR (
                    count(r.id) FILTER (WHERE r.created_at >= :since7d AND r.status = 'REJECTED') >= :rejectedCountThreshold
                    AND (
                        count(r.id) FILTER (WHERE r.created_at >= :since7d AND r.status = 'REJECTED') * 100.0
                        / NULLIF(count(r.id) FILTER (WHERE r.created_at >= :since7d), 0)
                    ) >= :rejectedRateThreshold
                )
                OR EXISTS (
                    SELECT 1 FROM abuse_flags af
                    WHERE af.user_id = u.id
                      AND (
                          af.status = 'PENDING'
                          OR (
                              af.status = 'OPEN'
                              AND NOT EXISTS (
                                  SELECT 1 FROM abuse_flags af_d
                                  WHERE af_d.user_id = u.id
                                    AND af_d.status = 'DISMISSED'
                                    AND COALESCE(af_d.resolved_at, af_d.created_at) >= af.created_at
                              )
                          )
                      )
                )
            ORDER BY max(r.created_at) DESC, u.id DESC
            """, nativeQuery = true)
    List<AbuseSuspectAggregate> findAbuseSuspectAggregates(
            @Param("since24h") LocalDateTime since24h,
            @Param("since7d") LocalDateTime since7d,
            @Param("reports24hThreshold") long reports24hThreshold,
            @Param("reports7dThreshold") long reports7dThreshold,
            @Param("rejectedCountThreshold") long rejectedCountThreshold,
            @Param("rejectedRateThreshold") double rejectedRateThreshold);

    @EntityGraph(attributePaths = {"indicator"})
    List<Report> findByReporterUserIdInOrderByCreatedAtDescIdDesc(java.util.Collection<Long> reporterUserIds);
}
