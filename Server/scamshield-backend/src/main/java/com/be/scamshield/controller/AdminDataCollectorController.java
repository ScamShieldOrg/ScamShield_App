package com.be.scamshield.controller;

import com.be.scamshield.dto.BaseResponse;
import com.be.scamshield.dto.admin.AdminCommunitySignalActionResponse;
import com.be.scamshield.dto.admin.DataCollectorRunRequest;
import com.be.scamshield.dto.admin.DataCollectorStatusResponse;
import com.be.scamshield.dto.request.AdminCommunitySignalActionRequest;
import com.be.scamshield.security.UserPrincipal;
import com.be.scamshield.service.ICommunitySignalService;
import com.be.scamshield.service.IDataCollectorService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/admin/data-collector")
@RequiredArgsConstructor
@PreAuthorize("hasRole('ADMINISTRATOR')")
@SecurityRequirement(name = "bearerAuth")
@Tag(name = "Admin data collector", description = "Thu thập và đồng bộ dữ liệu lừa đảo cộng đồng")
public class AdminDataCollectorController {

    private final IDataCollectorService dataCollectorService;
    private final ICommunitySignalService communitySignalService;

    @GetMapping("/status")
    @Operation(summary = "Xem trạng thái cron, lịch sử chạy và danh sách dữ liệu thu thập gần nhất")
    public ResponseEntity<BaseResponse<DataCollectorStatusResponse>> status() {
        return ResponseEntity.ok(
                new BaseResponse<>(true, "Lấy trạng thái DataCollector thành công", dataCollectorService.getStatus())
        );
    }

    @PostMapping("/run")
    @Operation(summary = "Chạy thủ công DataCollector và nạp bản ghi vào kho tín hiệu cộng đồng (community_signals)")
    public ResponseEntity<BaseResponse<DataCollectorStatusResponse>> runManual(
            @RequestBody(required = false) DataCollectorRunRequest request,
            @AuthenticationPrincipal UserPrincipal principal) {
        Long actorId = principal != null ? principal.getId() : null;
        DataCollectorStatusResponse result = dataCollectorService.triggerRun(request, "MANUAL", actorId);
        return ResponseEntity.ok(new BaseResponse<>(true, result.getLastMessage(), result));
    }

    @PostMapping("/signals/promote")
    @Operation(summary = "Đẩy các tín hiệu cộng đồng đã chọn vào hàng chờ kiểm duyệt Blacklist (WF-02 Report PENDING)")
    public ResponseEntity<BaseResponse<AdminCommunitySignalActionResponse>> promoteSignals(
            @Valid @RequestBody AdminCommunitySignalActionRequest request,
            @AuthenticationPrincipal UserPrincipal principal) {
        Long actorId = principal != null ? principal.getId() : null;
        AdminCommunitySignalActionResponse response = communitySignalService.promoteToModerationQueue(actorId, request);
        String msg = String.format(
                "Đã xử lý %d tín hiệu: %d đưa vào hàng chờ duyệt, %d bỏ qua, %d lỗi.",
                response.getTotalRequested(), response.getSucceeded(), response.getSkipped(), response.getFailed()
        );
        return ResponseEntity.ok(new BaseResponse<>(true, msg, response));
    }

    @PostMapping("/signals/sync-rag")
    @Operation(summary = "Ẩn PII và đồng bộ kịch bản từ các tín hiệu cộng đồng sang AI RAG (pgvector)")
    public ResponseEntity<BaseResponse<AdminCommunitySignalActionResponse>> syncSignalsToRag(
            @Valid @RequestBody AdminCommunitySignalActionRequest request,
            @AuthenticationPrincipal UserPrincipal principal) {
        Long actorId = principal != null ? principal.getId() : null;
        AdminCommunitySignalActionResponse response = communitySignalService.syncToRag(actorId, request);
        String msg = String.format(
                "Đồng bộ AI RAG: %d/%d thành công, %d thất bại.",
                response.getSucceeded(), response.getTotalRequested(), response.getFailed()
        );
        return ResponseEntity.ok(new BaseResponse<>(true, msg, response));
    }
}
