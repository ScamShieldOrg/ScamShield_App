package com.be.scamshield.controller;

import com.be.scamshield.dto.BaseResponse;
import com.be.scamshield.exception.BadRequestException;
import com.be.scamshield.dto.request.CreateReportRequest;
import com.be.scamshield.dto.request.PresignedUrlRequest;
import com.be.scamshield.dto.response.ReportAudioEvidenceResponse;
import com.be.scamshield.dto.response.PresignedUrlResponse;
import com.be.scamshield.dto.response.ReportResponse;
import com.be.scamshield.security.UserPrincipal;
import com.be.scamshield.service.IReportAudioEvidenceService;
import com.be.scamshield.service.IReportService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import java.util.List;

@RestController
@RequestMapping("/api")
@RequiredArgsConstructor
@Tag(name = "Report Scam API", description = "API Tiếp nhận báo cáo hành vi lừa đảo")
public class ReportController {

    private final IReportService reportService;
    private final IReportAudioEvidenceService audioEvidenceService;

    @PreAuthorize("isAuthenticated() and !hasRole('MODERATOR')")
    @PostMapping(value = "/reports/presigned-url", consumes = MediaType.APPLICATION_JSON_VALUE)
    @Operation(summary = "Tạo liên kết tải minh chứng khi cập nhật báo cáo")
    public ResponseEntity<BaseResponse<PresignedUrlResponse>> createEvidenceUploadUrl(
            @Valid @RequestBody PresignedUrlRequest request, @AuthenticationPrincipal UserPrincipal currentUser) {
        return ResponseEntity.ok(new BaseResponse<>(true, "Tạo liên kết tải minh chứng thành công",
                reportService.createEvidenceUploadUrl(request, currentUser)));
    }

    @PreAuthorize("isAuthenticated() and !hasRole('MODERATOR')")
    @PostMapping(value = "/reports", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @Operation(summary = "Nộp báo cáo lừa đảo kèm tệp bằng chứng",
               description = "Gửi ít nhất một tệp JPG, PNG, PDF hoặc tham chiếu audioRecordingId hợp lệ. Có thể gửi cả hai.")
    public ResponseEntity<BaseResponse<ReportResponse>> createReportWithFiles(
            @Valid @RequestPart("request") CreateReportRequest request,
            @RequestPart(value = "files", required = false) List<MultipartFile> files,
            @RequestPart(value = "originalImages", required = false) List<MultipartFile> originals,
            @AuthenticationPrincipal UserPrincipal currentUser) {

        if ((files == null || files.isEmpty()) && request.getAudioRecordingId() == null) {
            throw new BadRequestException("Vui lòng tải lên ít nhất một tệp bằng chứng hoặc đính kèm bản ghi âm");
        }
        ReportResponse response = originals == null
                ? reportService.createReport(request, files, currentUser)
                : reportService.createReport(request, files, originals, currentUser);
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(new BaseResponse<>(true, "Gửi báo cáo lừa đảo thành công!", response));
    }

    @PreAuthorize("isAuthenticated()")
    @GetMapping("/reports/{id}")
    @Operation(summary = "Chi tiết báo cáo lừa đảo", description = "Chỉ người gửi được xem nội dung và bằng chứng của báo cáo; báo cáo không thuộc người đăng nhập trả 404.")
    public ResponseEntity<BaseResponse<ReportResponse>> getReportById(@PathVariable Long id, @AuthenticationPrincipal UserPrincipal currentUser) {
        ReportResponse response = reportService.getReportById(id, currentUser);
        return ResponseEntity.ok(new BaseResponse<>(true, "Lấy thông tin báo cáo thành công", response));
    }

    @PreAuthorize("isAuthenticated()")
    @GetMapping("/reports/my-reports")
    @Operation(summary = "Danh sách báo cáo của tôi", description = "Lấy lịch sử các báo cáo lừa đảo do cá nhân đã nộp.")
    public ResponseEntity<BaseResponse<List<ReportResponse>>> getMyReports(
            @AuthenticationPrincipal UserPrincipal currentUser) {

        List<ReportResponse> response = reportService.getMyReports(currentUser);
        return ResponseEntity.ok(new BaseResponse<>(true, "Lấy danh sách báo cáo của tôi thành công", response));
    }

    @GetMapping("/user/reports/{id}/audio-evidence")
    @PreAuthorize("isAuthenticated()")
    public ResponseEntity<BaseResponse<ReportAudioEvidenceResponse>> getOwnerAudioEvidence(
            @PathVariable Long id, @RequestParam(defaultValue = "false") boolean playback,
            @AuthenticationPrincipal UserPrincipal user) {
        return audioEvidenceResponse(audioEvidenceService.forOwner(id, user, playback));
    }

    @GetMapping("/moderator/reports/{id}/audio-evidence")
    @PreAuthorize("hasAnyRole('MODERATOR', 'ADMINISTRATOR')")
    public ResponseEntity<BaseResponse<ReportAudioEvidenceResponse>> getModeratorAudioEvidence(
            @PathVariable Long id, @RequestParam(defaultValue = "false") boolean playback,
            @AuthenticationPrincipal UserPrincipal user) {
        return audioEvidenceResponse(audioEvidenceService.forModerator(id, user, playback));
    }

    private ResponseEntity<BaseResponse<ReportAudioEvidenceResponse>> audioEvidenceResponse(ReportAudioEvidenceResponse audio) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore())
                .body(new BaseResponse<>(true, "Đã kiểm tra minh chứng ghi âm", audio));
    }
}
