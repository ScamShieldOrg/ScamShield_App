package com.be.scamshield.controller;

import com.be.scamshield.dto.BaseResponse;
import com.be.scamshield.dto.request.AudioRecordingUploadMetadata;
import com.be.scamshield.dto.response.AudioPlaybackUrlResponse;
import com.be.scamshield.dto.response.AudioRecordingResponse;
import com.be.scamshield.security.UserPrincipal;
import com.be.scamshield.service.IAudioRecordingService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RequestPart;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/audio/recordings")
@Tag(name = "Audio Recordings", description = "Lưu trữ và phân tích bản ghi âm cuộc gọi cho người dùng đã đăng nhập")
@RequiredArgsConstructor
public class AudioRecordingController {

    private final IAudioRecordingService audioRecordings;

    @PostMapping(consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @Operation(
            summary = "Tải lên bản ghi âm kèm lời thoại sẵn có",
            description = "Xác thực JWT, kiểm định tệp âm thanh (M4A/MP3/WAV, tối đa 100 MB và 60 phút), "
                    + "lưu S3 private bucket và PostgreSQL theo khóa idempotency (userId, clientRecordingId). Không gọi STT hay AI."
    )
    public ResponseEntity<BaseResponse<AudioRecordingResponse>> uploadWithTranscript(
            @AuthenticationPrincipal UserPrincipal user,
            @RequestPart("audio") MultipartFile audio,
            @RequestPart("transcript") byte[] transcriptBytes,
            @Valid @RequestPart("metadata") AudioRecordingUploadMetadata metadata
    ) {
        String transcript = transcriptBytes == null ? null : new String(transcriptBytes, StandardCharsets.UTF_8);
        AudioRecordingResponse data = audioRecordings.uploadWithTranscript(
                user == null ? null : user.getId(), audio, transcript, metadata);
        return ResponseEntity.ok(new BaseResponse<>(true, "Tải lên bản ghi âm thành công", data));
    }

    @PostMapping(value = "/analyze", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @Operation(
            summary = "Tải lên bản ghi âm, chuyển lời thoại A/B và phân tích AI 2 tầng",
            description = "Xác thực JWT, kiểm định tệp âm thanh, lưu S3 và PostgreSQL, "
                    + "chạy Gemini STT tách người nói A/B rồi gửi văn bản sang AI Pipeline (POST /api/v1/scan)."
    )
    public ResponseEntity<BaseResponse<AudioRecordingResponse>> uploadAndAnalyze(
            @AuthenticationPrincipal UserPrincipal user,
            @RequestPart("audio") MultipartFile audio,
            @Valid @RequestPart("metadata") AudioRecordingUploadMetadata metadata
    ) {
        AudioRecordingResponse data = audioRecordings.uploadAndAnalyze(
                user == null ? null : user.getId(), audio, metadata);
        return ResponseEntity.ok(new BaseResponse<>(true, "Phân tích bản ghi âm hoàn tất", data));
    }

    @GetMapping
    @Operation(summary = "Danh sách bản ghi âm của người dùng hiện tại")
    public ResponseEntity<BaseResponse<List<AudioRecordingResponse>>> listMine(
            @AuthenticationPrincipal UserPrincipal user,
            @RequestParam(name = "limit", defaultValue = "50") int limit
    ) {
        List<AudioRecordingResponse> items = audioRecordings.listMine(
                user == null ? null : user.getId(), limit);
        return ResponseEntity.ok(new BaseResponse<>(true, "Lấy danh sách bản ghi âm thành công", items));
    }

    @GetMapping("/{id}")
    @Operation(summary = "Xem chi tiết metadata, lời thoại và trạng thái của bản ghi âm (chỉ chủ sở hữu)")
    public ResponseEntity<BaseResponse<AudioRecordingResponse>> getById(
            @AuthenticationPrincipal UserPrincipal user,
            @PathVariable("id") UUID id
    ) {
        AudioRecordingResponse data = audioRecordings.getById(user == null ? null : user.getId(), id);
        return ResponseEntity.ok(new BaseResponse<>(true, "Lấy thông tin bản ghi âm thành công", data));
    }

    @GetMapping("/{id}/playback-url")
    @Operation(summary = "Cấp URL S3 có thời hạn để phát lại bản ghi âm (chỉ chủ sở hữu)")
    public ResponseEntity<BaseResponse<AudioPlaybackUrlResponse>> getPlaybackUrl(
            @AuthenticationPrincipal UserPrincipal user,
            @PathVariable("id") UUID id
    ) {
        AudioPlaybackUrlResponse data = audioRecordings.createPlaybackUrl(
                user == null ? null : user.getId(), id);
        return ResponseEntity.ok(new BaseResponse<>(true, "Tạo đường dẫn phát lại thành công", data));
    }

    @DeleteMapping("/{id}")
    @Operation(summary = "Xóa bản ghi âm thuộc sở hữu người dùng hiện tại")
    public ResponseEntity<BaseResponse<Void>> delete(
            @AuthenticationPrincipal UserPrincipal user,
            @PathVariable("id") UUID id
    ) {
        audioRecordings.delete(user == null ? null : user.getId(), id);
        return ResponseEntity.ok(new BaseResponse<>(true, "Đã xóa bản ghi âm", null));
    }
}
