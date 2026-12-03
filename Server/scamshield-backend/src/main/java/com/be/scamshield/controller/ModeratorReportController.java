package com.be.scamshield.controller;

import com.be.scamshield.dto.BaseResponse;
import com.be.scamshield.dto.PaginatedResponse;
import com.be.scamshield.dto.request.ModeratorDecisionRequest;
import com.be.scamshield.dto.request.ModeratorReportFilterRequest;
import com.be.scamshield.dto.response.ModeratorQueueCountsResponse;
import com.be.scamshield.dto.response.ModeratorReportResponse;
import com.be.scamshield.security.UserPrincipal;
import com.be.scamshield.service.IModeratorReportService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springdoc.core.annotations.ParameterObject;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.http.HttpStatus;
import org.springframework.http.CacheControl;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.web.multipart.MultipartFile;

import java.util.List;
import java.util.Set;

@RestController
@RequestMapping("/api/moderator/reports")
@RequiredArgsConstructor
@Tag(name = "Moderator Report Queue", description = "API quản lý hàng đợi xét duyệt báo cáo lừa đảo dành cho kiểm duyệt viên")
@SecurityRequirement(name = "bearerAuth")
@PreAuthorize("hasAnyRole('MODERATOR', 'ADMINISTRATOR')")
public class ModeratorReportController {

    private static final Set<String> ALLOWED_SORT_PROPERTIES = Set.of(
            "id",
            "createdAt",
            "updatedAt",
            "status"
    );

    private final IModeratorReportService moderatorReportService;

    @GetMapping
    @Operation(summary = "Lấy danh sách hàng đợi xét duyệt báo cáo lừa đảo",
            description = "Hỗ trợ phân trang, tìm kiếm theo ID (CS-YYYY-XXXX), đối tượng, danh mục, người gửi; lọc theo tab (ALL, PENDING, IN_REVIEW, APPROVED, REJECTED, WITHDRAWN)")
    public ResponseEntity<BaseResponse<PaginatedResponse<ModeratorReportResponse>>> getReportQueue(
            @Valid @ModelAttribute @ParameterObject ModeratorReportFilterRequest filter,
            @AuthenticationPrincipal UserPrincipal currentUser) {

        Pageable pageable = createPageable(filter);
        PaginatedResponse<ModeratorReportResponse> reports = moderatorReportService.getReportQueue(filter, pageable, currentUser);

        return ResponseEntity.ok(new BaseResponse<>(true, "Lấy danh sách hàng đợi xét duyệt thành công", reports));
    }

    @GetMapping("/counts")
    @Operation(summary = "Lấy số lượng hồ sơ theo từng tab trong hàng đợi",
            description = "Trả về tổng số ca, số ca đang chờ duyệt (Pending) và đang xem xét (In Review)")
    public ResponseEntity<BaseResponse<ModeratorQueueCountsResponse>> getQueueCounts(@AuthenticationPrincipal UserPrincipal currentUser) {
        ModeratorQueueCountsResponse counts = moderatorReportService.getQueueCounts(currentUser);
        return ResponseEntity.ok(new BaseResponse<>(true, "Lấy số lượng hàng đợi xét duyệt thành công", counts));
    }

    @GetMapping("/{id}")
    @Operation(summary = "Lấy thông tin chi tiết một ca báo cáo lừa đảo",
            description = "Trả về thông tin chi tiết của một ca báo cáo theo ID bao gồm đối tượng, danh mục, bằng chứng, người báo cáo và mức độ ưu tiên")
    public ResponseEntity<BaseResponse<ModeratorReportResponse>> getReportById(
            @Parameter(description = "ID gốc của hồ sơ báo cáo (ví dụ: 1891)")
            @PathVariable Long id, @AuthenticationPrincipal UserPrincipal currentUser) {
        ModeratorReportResponse report = moderatorReportService.getReportById(id, currentUser);
        return ResponseEntity.ok(new BaseResponse<>(true, "Lấy chi tiết hồ sơ báo cáo thành công", report));
    }

    @PostMapping("/{id}/review")
    @Operation(summary = "Chuyển báo cáo sang IN_REVIEW một lần khi bắt đầu duyệt")
    public ResponseEntity<BaseResponse<ModeratorReportResponse>> startReview(
            @PathVariable Long id, @AuthenticationPrincipal UserPrincipal currentUser) {
        return ResponseEntity.ok(new BaseResponse<>(true, "Báo cáo đang được kiểm duyệt",
                moderatorReportService.startReview(id, currentUser)));
    }

    @PutMapping(value = "/{id}", consumes = MediaType.APPLICATION_JSON_VALUE)
    @Operation(summary = "Kiểm duyệt viên ra quyết định thẩm định ca báo cáo",
            description = "Chỉ xử lý một báo cáo IN_REVIEW. Mọi quyết định APPROVE, REJECT, MERGE đều bắt buộc mã lý do (reasonCode) và lý do chi tiết từ 20 đến 2000 ký tự.")
    public ResponseEntity<BaseResponse<ModeratorReportResponse>> submitDecision(
            @Parameter(description = "ID gốc của hồ sơ báo cáo (ví dụ: 1891)")
            @PathVariable Long id,
            @AuthenticationPrincipal UserPrincipal currentUser,
            @Valid @RequestBody ModeratorDecisionRequest request) {

        ModeratorReportResponse response = moderatorReportService.makeDecision(id, currentUser, request);
        return ResponseEntity.ok(new BaseResponse<>(true, "Xác nhận quyết định kiểm duyệt thành công", response));
    }

    @GetMapping("/{id}/evidence/{evidenceId}/image-source")
    @Operation(summary = "Tải ảnh minh chứng để rà soát trước khi công khai")
    public ResponseEntity<BaseResponse<String>> getEvidenceImageSource(
            @PathVariable Long id, @PathVariable Long evidenceId,
            @AuthenticationPrincipal UserPrincipal currentUser) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore())
                .body(new BaseResponse<>(true, "Đã tải ảnh minh chứng",
                        moderatorReportService.getEvidenceImageSource(id, evidenceId, currentUser)));
    }

    @GetMapping("/{id}/evidence/{evidenceId}/published-image")
    @Operation(summary = "Mở bản ảnh minh chứng đã công khai")
    public ResponseEntity<BaseResponse<String>> getPublishedEvidenceImage(
            @PathVariable Long id, @PathVariable Long evidenceId,
            @AuthenticationPrincipal UserPrincipal currentUser) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore())
                .body(new BaseResponse<>(true, "Đã tải ảnh minh chứng công khai",
                        moderatorReportService.getPublishedEvidenceImage(id, evidenceId, currentUser)));
    }

    @PutMapping(value = "/{id}", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @Operation(summary = "Phê duyệt báo cáo kèm ảnh minh chứng đã rà soát")
    public ResponseEntity<BaseResponse<ModeratorReportResponse>> submitDecisionWithImage(
            @PathVariable Long id,
            @AuthenticationPrincipal UserPrincipal currentUser,
            @Valid @RequestPart("request") ModeratorDecisionRequest request,
            @RequestParam("publicEvidenceId") List<Long> publicEvidenceIds,
            @RequestParam("publicImageConfirmed") boolean publicImageConfirmed,
            @RequestPart("publicImage") List<MultipartFile> publicImages) {
        if (!publicImageConfirmed) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Cần xác nhận đã rà soát thông tin nhạy cảm trong ảnh");
        }
        return ResponseEntity.ok(new BaseResponse<>(true, "Xác nhận quyết định kiểm duyệt thành công",
                moderatorReportService.makeDecision(id, currentUser, request, publicEvidenceIds, publicImages)));
    }

    private Pageable createPageable(ModeratorReportFilterRequest filter) {
        if (filter.getPage() < 0) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Page index must not be less than zero");
        }
        if (filter.getSize() < 1) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Page size must not be less than one");
        }
        int cappedSize = Math.min(filter.getSize(), 100);

        String sort = filter.getSort();
        if (sort == null || sort.trim().isEmpty()) {
            sort = "createdAt,desc";
        }

        String[] sortParams = sort.split(",");
        Sort.Direction direction = (sortParams.length > 1 && "asc".equalsIgnoreCase(sortParams[1].trim()))
                ? Sort.Direction.ASC
                : Sort.Direction.DESC;
        String sortProperty = sortParams[0].trim();
        if (!ALLOWED_SORT_PROPERTIES.contains(sortProperty)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Unsupported sort field: " + sortProperty);
        }

        return PageRequest.of(filter.getPage(), cappedSize, Sort.by(direction, sortProperty));
    }
}
