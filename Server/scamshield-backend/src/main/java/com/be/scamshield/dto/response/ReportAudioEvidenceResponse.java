package com.be.scamshield.dto.response;

import java.util.List;
import java.util.UUID;

public record ReportAudioEvidenceResponse(UUID recordingId, Integer durationSeconds, String verdict,
                                          Double riskScore, String scamType, String summary,
                                          String transcript, List<String> evidence,
                                          AudioPlaybackUrlResponse playback) {}
