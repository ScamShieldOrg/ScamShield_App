package com.be.scamshield.dto.response;

import com.be.scamshield.constant.AudioRecordingStatus;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class AudioRecordingResponse {
    private UUID recordingId;
    private String clientRecordingId;
    private AudioRecordingStatus status;
    private String originalFilename;
    private String mimeType;
    private Long sizeBytes;
    private Integer durationSeconds;
    private String callerNumber;
    private String callDirection;
    private Instant callStartedAt;
    private String checksum;
    private String transcript;
    private String verdict;
    private Double riskScore;
    private Integer tierExecuted;
    private String scamType;
    private String summary;
    private List<String> evidence;
    private ScamCheckAiDetails aiDetails;
    private String sttProvider;
    private String sttModel;
    private Double sttLatencyMs;
    private Double aiLatencyMs;
    private Instant createdAt;
    private Instant updatedAt;
}
