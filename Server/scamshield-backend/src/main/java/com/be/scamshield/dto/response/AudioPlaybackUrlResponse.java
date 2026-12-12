package com.be.scamshield.dto.response;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.util.UUID;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class AudioPlaybackUrlResponse {
    private UUID recordingId;
    private String playbackUrl;
    private long expiresInSeconds;
}
