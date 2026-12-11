package com.be.scamshield.controller;

import com.be.scamshield.dto.BaseResponse;
import com.be.scamshield.dto.request.SubmitPublicDisputeRequest;
import com.be.scamshield.dto.response.PublicDisputeSubmissionResponse;
import com.be.scamshield.dto.response.PublicDisputeTrackingResponse;
import com.be.scamshield.exception.BadRequestException;
import com.be.scamshield.service.IDisputeSubmissionService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.media.ArraySchema;
import io.swagger.v3.oas.annotations.media.Content;
import io.swagger.v3.oas.annotations.media.Encoding;
import io.swagger.v3.oas.annotations.media.Schema;
import io.swagger.v3.oas.annotations.parameters.RequestBody;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.ConstraintViolation;
import jakarta.validation.ConstraintViolationException;
import jakarta.validation.Validator;
import lombok.Data;
import lombok.RequiredArgsConstructor;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RequestPart;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;
import tools.jackson.core.JacksonException;
import tools.jackson.databind.ObjectMapper;

import java.util.List;
import java.util.Set;

@RestController
@RequestMapping("/api/public/disputes")
@RequiredArgsConstructor
@Tag(name = "Public Disputes", description = "Cổng nộp và tra cứu khiếu nại công khai không cần đăng nhập")
public class PublicDisputeController {

    private final IDisputeSubmissionService submissionService;
    private final ObjectMapper objectMapper;
    private final Validator validator;

    @PostMapping(consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @Operation(
            summary = "Nộp hồ sơ khiếu nại công khai (không cần tài khoản)",
            description = "Cho phép chủ sở hữu số điện thoại, tên miền/URL, tài khoản ngân hàng hoặc brandname nộp đơn khiếu nại kèm bằng chứng mà không cần đăng nhập. "
                    + "Trả về mã hồ sơ (DSP-ID) và mã theo dõi bí mật (trackingToken) chỉ hiển thị một lần.",
            requestBody = @RequestBody(required = true, content = @Content(
                    mediaType = MediaType.MULTIPART_FORM_DATA_VALUE,
                    schema = @Schema(implementation = PublicSubmitMultipartRequest.class),
                    encoding = @Encoding(name = "request", contentType = MediaType.APPLICATION_JSON_VALUE)
            ))
    )
    public ResponseEntity<BaseResponse<PublicDisputeSubmissionResponse>> submitPublic(
            @RequestPart("request") String requestJson,
            @RequestPart(value = "files", required = false) List<MultipartFile> files,
            HttpServletRequest servletRequest
    ) {
        SubmitPublicDisputeRequest parsed = parseAndValidate(requestJson);
        String clientIp = servletRequest != null ? servletRequest.getRemoteAddr() : null;
        PublicDisputeSubmissionResponse response = submissionService.submitPublic(parsed, files, clientIp);
        return ResponseEntity.status(HttpStatus.CREATED)
                .cacheControl(CacheControl.noStore())
                .body(new BaseResponse<>(true, "Hồ sơ khiếu nại công khai đã được tiếp nhận và đang chờ thẩm định", response));
    }

    @GetMapping("/track")
    @Operation(
            summary = "Tra cứu trạng thái hồ sơ khiếu nại công khai",
            description = "Tra cứu tiến độ xử lý, trạng thái blacklist và lý do phán quyết bằng mã hồ sơ (DSP-ID) và mã theo dõi bí mật."
    )
    public ResponseEntity<BaseResponse<PublicDisputeTrackingResponse>> trackPublicDispute(
            @RequestParam("code") String code,
            @RequestParam("token") String token
    ) {
        PublicDisputeTrackingResponse response = submissionService.trackPublicDispute(code, token);
        return ResponseEntity.ok()
                .cacheControl(CacheControl.noStore())
                .body(new BaseResponse<>(true, "Lấy trạng thái hồ sơ khiếu nại thành công", response));
    }

    private SubmitPublicDisputeRequest parseAndValidate(String json) {
        SubmitPublicDisputeRequest parsed;
        try {
            parsed = objectMapper.readValue(json, SubmitPublicDisputeRequest.class);
        } catch (JacksonException ex) {
            throw new BadRequestException("Part request phải là JSON hợp lệ với giá trị enum đúng định dạng");
        }
        if (parsed == null) {
            throw new BadRequestException("Part request không được để trống");
        }
        Set<ConstraintViolation<SubmitPublicDisputeRequest>> violations = validator.validate(parsed);
        if (!violations.isEmpty()) {
            throw new ConstraintViolationException(violations);
        }
        return parsed;
    }

    @Data
    public static class PublicSubmitMultipartRequest {
        @Schema(implementation = SubmitPublicDisputeRequest.class, requiredMode = Schema.RequiredMode.REQUIRED)
        private SubmitPublicDisputeRequest request;

        @ArraySchema(schema = @Schema(type = "string", format = "binary"))
        private List<MultipartFile> files;
    }
}
