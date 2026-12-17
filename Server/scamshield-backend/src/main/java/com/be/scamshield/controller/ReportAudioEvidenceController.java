package com.be.scamshield.controller;

import com.be.scamshield.dto.BaseResponse;
import com.be.scamshield.security.UserPrincipal;
import com.be.scamshield.dto.response.ReportAudioEvidenceResponse;
import com.be.scamshield.service.IReportAudioEvidenceService;
import io.swagger.v3.oas.annotations.tags.Tag;
import lombok.RequiredArgsConstructor;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

@RestController
@RequiredArgsConstructor
@Tag(name = "Minh chứng ghi âm", description = "Xem phân tích và phát bản ghi âm đính kèm báo cáo")
public class ReportAudioEvidenceController {
    private final IReportAudioEvidenceService evidence;

    @GetMapping("/api/user/reports/{id}/audio-evidence")
    @PreAuthorize("isAuthenticated()")
    public ResponseEntity<BaseResponse<ReportAudioEvidenceResponse>> owner(
            @PathVariable Long id, @RequestParam(defaultValue = "false") boolean playback,
            @AuthenticationPrincipal UserPrincipal user) {
        return response(evidence.forOwner(id, user, playback));
    }

    @GetMapping("/api/moderator/reports/{id}/audio-evidence")
    @PreAuthorize("hasAnyRole('MODERATOR', 'ADMINISTRATOR')")
    public ResponseEntity<BaseResponse<ReportAudioEvidenceResponse>> moderator(
            @PathVariable Long id, @RequestParam(defaultValue = "false") boolean playback,
            @AuthenticationPrincipal UserPrincipal user) {
        return response(evidence.forModerator(id, user, playback));
    }

    private ResponseEntity<BaseResponse<ReportAudioEvidenceResponse>> response(ReportAudioEvidenceResponse audio) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore())
                .body(new BaseResponse<>(true, "Đã kiểm tra minh chứng ghi âm", audio));
    }
}
