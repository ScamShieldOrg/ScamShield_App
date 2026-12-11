package com.be.scamshield.service;

import com.be.scamshield.dto.request.AudioRecordingUploadMetadata;
import com.be.scamshield.dto.response.AudioPlaybackUrlResponse;
import com.be.scamshield.dto.response.AudioRecordingResponse;
import org.springframework.web.multipart.MultipartFile;

import java.util.List;
import java.util.UUID;

public interface IAudioRecordingService {
    AudioRecordingResponse uploadWithTranscript(
            Long userId,
            MultipartFile audio,
            String transcript,
            AudioRecordingUploadMetadata metadata
    );

    AudioRecordingResponse uploadAndAnalyze(
            Long userId,
            MultipartFile audio,
            AudioRecordingUploadMetadata metadata
    );

    List<AudioRecordingResponse> listMine(Long userId, int limit);

    AudioRecordingResponse getById(Long userId, UUID recordingId);

    AudioPlaybackUrlResponse createPlaybackUrl(Long userId, UUID recordingId);

    void delete(Long userId, UUID recordingId);
}
