package com.be.scamshield.dto.request;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.Instant;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class AudioRecordingUploadMetadata {
    @NotBlank(message = "clientRecordingId không được để trống")
    @Size(max = 128, message = "clientRecordingId tối đa 128 ký tự")
    private String clientRecordingId;

    @Size(max = 32, message = "callerNumber tối đa 32 ký tự")
    private String callerNumber;

    @Size(max = 16, message = "callDirection tối đa 16 ký tự")
    private String callDirection;

    private Instant callStartedAt;

    private Boolean forceTier2;
}
