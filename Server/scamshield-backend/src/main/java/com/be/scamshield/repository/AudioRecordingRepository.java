package com.be.scamshield.repository;

import com.be.scamshield.constant.AudioRecordingStatus;
import com.be.scamshield.entity.AudioRecording;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;

import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface AudioRecordingRepository extends JpaRepository<AudioRecording, UUID> {
    Optional<AudioRecording> findByUserIdAndClientRecordingId(Long userId, String clientRecordingId);

    Optional<AudioRecording> findByIdAndUserId(UUID id, Long userId);

    List<AudioRecording> findByUserIdOrderByCreatedAtDesc(Long userId, Pageable pageable);

    List<AudioRecording> findByStatusAndUpdatedAtBefore(AudioRecordingStatus status, Instant cutoff);

    boolean existsByStorageKey(String storageKey);
}
