package com.be.scamshield.entity;

import com.be.scamshield.constant.AudioRecordingStatus;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Id;
import jakarta.persistence.Index;
import jakarta.persistence.PrePersist;
import jakarta.persistence.PreUpdate;
import jakarta.persistence.Table;
import jakarta.persistence.UniqueConstraint;
import jakarta.persistence.Version;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;
import org.hibernate.annotations.ColumnDefault;

import java.time.Instant;
import java.util.UUID;

@Entity
@Table(
        name = "audio_recordings",
        uniqueConstraints = @UniqueConstraint(
                name = "uk_audio_recordings_user_client_id",
                columnNames = {"user_id", "client_recording_id"}
        ),
        indexes = {
                @Index(name = "idx_audio_recordings_user_created", columnList = "user_id, created_at"),
                @Index(name = "idx_audio_recordings_status_updated", columnList = "status, updated_at"),
                @Index(name = "idx_audio_recordings_storage_key", columnList = "storage_key")
        }
)
@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class AudioRecording {

    @Id
    @Column(name = "id", nullable = false, updatable = false)
    private UUID id;

    @Column(name = "user_id", nullable = false)
    private Long userId;

    @Column(name = "client_recording_id", nullable = false, length = 128)
    private String clientRecordingId;

    @Column(name = "storage_key", nullable = false, length = 512)
    private String storageKey;

    @Column(name = "original_filename", nullable = false, length = 255)
    private String originalFilename;

    @Column(name = "mime_type", nullable = false, length = 64)
    private String mimeType;

    @Column(name = "size_bytes", nullable = false)
    private Long sizeBytes;

    @Column(name = "duration_seconds", nullable = false)
    private Integer durationSeconds;

    @Column(name = "transcript", columnDefinition = "TEXT")
    private String transcript;

    @Column(name = "caller_number", length = 32)
    private String callerNumber;

    @Column(name = "call_direction", length = 16)
    private String callDirection;

    @Column(name = "call_started_at")
    private Instant callStartedAt;

    @Column(name = "checksum", nullable = false, length = 64)
    private String checksum;

    @Enumerated(EnumType.STRING)
    @Column(name = "status", nullable = false, length = 16)
    private AudioRecordingStatus status;

    @Column(name = "verdict", length = 24)
    private String verdict;

    private Boolean resultErased;

    @Column(name = "risk_score")
    private Double riskScore;

    @Column(name = "tier_executed")
    private Integer tierExecuted;

    @Column(name = "scam_type", length = 255)
    private String scamType;

    @Column(name = "summary", columnDefinition = "TEXT")
    private String summary;

    @Column(name = "evidence_json", columnDefinition = "TEXT")
    private String evidenceJson;

    @Column(name = "ai_details_json", columnDefinition = "TEXT")
    private String aiDetailsJson;

    @Column(name = "stt_provider", length = 32)
    private String sttProvider;

    @Column(name = "stt_model", length = 64)
    private String sttModel;

    @Column(name = "stt_latency_ms")
    private Double sttLatencyMs;

    @Column(name = "ai_latency_ms")
    private Double aiLatencyMs;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    @Version
    @Column(name = "version", nullable = false)
    @ColumnDefault("0")
    private long version;

    @PrePersist
    void onCreate() {
        Instant now = Instant.now();
        if (id == null) id = UUID.randomUUID();
        if (createdAt == null) createdAt = now;
        if (updatedAt == null) updatedAt = now;
        if (status == null) status = AudioRecordingStatus.UPLOADING;
    }

    @PreUpdate
    void onUpdate() {
        updatedAt = Instant.now();
    }
}
