package com.be.scamshield.serviceImpl;

import com.be.scamshield.dto.response.ReportAudioEvidenceResponse;
import com.be.scamshield.service.IReportAudioEvidenceService;
import com.be.scamshield.exception.ResourceNotFoundException;
import com.be.scamshield.entity.AudioRecording;
import com.be.scamshield.repository.ReportRepository;
import com.be.scamshield.repository.ReportEvidenceRepository;
import com.be.scamshield.entity.ReportEvidence;
import com.be.scamshield.security.UserPrincipal;
import com.be.scamshield.service.IAudioRecordingService;
import com.be.scamshield.util.ModeratorReportScope;
import tools.jackson.core.type.TypeReference;
import tools.jackson.databind.ObjectMapper;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.StringUtils;

import java.util.List;

@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class ReportAudioEvidenceService implements IReportAudioEvidenceService {
    private final ReportRepository reports;
    private final ReportEvidenceRepository evidence;
    private final IAudioRecordingService recordings;
    private final ObjectMapper json;

    @Override
    public ReportAudioEvidenceResponse forOwner(Long reportId, UserPrincipal user, boolean playback) {
        ModeratorReportScope.requireViewer(user);
        reports.findByIdAndReporterUserId(reportId, user.getId())
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy báo cáo"));
        return evidence.findAudio(reportId).map(ReportEvidence::getAudioRecording)
                .map(audio -> load(audio, playback)).orElse(null);
    }

    @Override
    public ReportAudioEvidenceResponse forModerator(Long reportId, UserPrincipal user, boolean playback) {
        ModeratorReportScope.requireViewer(user);
        reports.findById(reportId)
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy báo cáo"));
        return evidence.findAudio(reportId).filter(item -> !item.isAudioRemovalPending())
                .map(ReportEvidence::getAudioRecording).map(audio -> load(audio, playback)).orElse(null);
    }

    private ReportAudioEvidenceResponse load(AudioRecording audio, boolean playback) {
        if (audio == null) return null;
        return new ReportAudioEvidenceResponse(
                audio.getId(), audio.getDurationSeconds(), audio.getVerdict(), audio.getRiskScore(),
                audio.getScamType(), audio.getSummary(),
                audio.getTranscript(), parseEvidence(audio.getEvidenceJson()),
                playback ? recordings.createPlaybackUrl(audio.getUserId(), audio.getId()) : null
        );
    }

    private List<String> parseEvidence(String raw) {
        if (!StringUtils.hasText(raw)) return List.of();
        try {
            return json.readValue(raw, new TypeReference<List<String>>() { });
        } catch (Exception ex) {
            return List.of();
        }
    }
}
