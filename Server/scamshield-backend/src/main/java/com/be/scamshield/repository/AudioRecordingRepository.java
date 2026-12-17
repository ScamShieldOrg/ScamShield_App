package com.be.scamshield.repository;

import com.be.scamshield.constant.AudioRecordingStatus;
import com.be.scamshield.entity.AudioRecording;
import jakarta.persistence.LockModeType;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface AudioRecordingRepository extends JpaRepository<AudioRecording, UUID> {
    Optional<AudioRecording> findByUserIdAndClientRecordingId(Long userId, String clientRecordingId);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT r FROM AudioRecording r WHERE r.userId = :userId AND r.clientRecordingId = :clientRecordingId")
    Optional<AudioRecording> findLockedByUserIdAndClientRecordingId(
            @Param("userId") Long userId,
            @Param("clientRecordingId") String clientRecordingId);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT r FROM AudioRecording r WHERE r.id = :id")
    Optional<AudioRecording> findLockedById(@Param("id") UUID id);

    @Modifying(clearAutomatically = true, flushAutomatically = true)
    @Query("""
            UPDATE AudioRecording r
            SET r.status = :targetStatus, r.updatedAt = :now, r.version = r.version + 1
            WHERE r.id = :id
              AND r.status = com.be.scamshield.constant.AudioRecordingStatus.UPLOADING
              AND r.version = :expectedVersion
            """)
    int transitionFromUploadingIfOwned(
            @Param("id") UUID id,
            @Param("expectedVersion") long expectedVersion,
            @Param("targetStatus") AudioRecordingStatus targetStatus,
            @Param("now") Instant now);

    @Modifying(clearAutomatically = true, flushAutomatically = true)
    @Query("""
            UPDATE AudioRecording r
            SET r.status = :targetStatus, r.updatedAt = :now, r.version = r.version + 1
            WHERE r.id = :id
              AND r.status = com.be.scamshield.constant.AudioRecordingStatus.UPLOADING
              AND r.version = :expectedVersion
              AND r.updatedAt < :cutoff
              AND r.transcript IS NOT NULL
              AND TRIM(r.transcript) <> ''
            """)
    int claimStaleWithTranscript(
            @Param("id") UUID id,
            @Param("expectedVersion") long expectedVersion,
            @Param("cutoff") Instant cutoff,
            @Param("targetStatus") AudioRecordingStatus targetStatus,
            @Param("now") Instant now);

    @Modifying(clearAutomatically = true, flushAutomatically = true)
    @Query("""
            UPDATE AudioRecording r
            SET r.status = com.be.scamshield.constant.AudioRecordingStatus.FAILED,
                r.updatedAt = :now,
                r.version = r.version + 1
            WHERE r.id = :id
              AND r.status = com.be.scamshield.constant.AudioRecordingStatus.UPLOADING
              AND r.version = :expectedVersion
              AND r.updatedAt < :cutoff
              AND (r.transcript IS NULL OR TRIM(r.transcript) = '')
            """)
    int claimStaleIncompleteForCleanup(
            @Param("id") UUID id,
            @Param("expectedVersion") long expectedVersion,
            @Param("cutoff") Instant cutoff,
            @Param("now") Instant now);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT a FROM AudioRecording a WHERE a.id = :id AND a.userId = :userId")
    Optional<AudioRecording> findLockedByIdAndUserId(@Param("id") UUID id, @Param("userId") Long userId);

    @Query("SELECT CASE WHEN COUNT(r) > 0 THEN true ELSE false END FROM ReportEvidence r WHERE r.audioRecording.id = :id")
    boolean isAttachedToReport(@Param("id") UUID id);

    Optional<AudioRecording> findByIdAndUserId(UUID id, Long userId);

    @Query(value = """
            SELECT r.* FROM audio_recordings r WHERE r.user_id = ?1
              AND r.result_erased IS NOT TRUE
              AND NOT EXISTS (SELECT 1 FROM protection_entries p WHERE p.owner_id = r.user_id
                AND p.kind = 'CALL' AND p.item_key = CAST(r.id AS text)
                AND (p.deleted OR p.expires_at <= EXTRACT(EPOCH FROM CURRENT_TIMESTAMP) * 1000))
            ORDER BY r.created_at DESC
            """, nativeQuery = true)
    List<AudioRecording> findByUserIdOrderByCreatedAtDesc(Long userId, Pageable pageable);

    List<AudioRecording> findByStatusAndUpdatedAtBefore(AudioRecordingStatus status, Instant cutoff);

    boolean existsByStorageKey(String storageKey);
}
