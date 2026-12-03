package com.be.scamshield.dto.response;

import com.be.scamshield.constant.DisputeIndicatorType;
import com.be.scamshield.constant.DisputeLegalRelationship;
import com.be.scamshield.constant.DisputeStatus;
import com.be.scamshield.dto.response.DisputeListItemResponse.Attachment;
import io.swagger.v3.oas.annotations.media.Schema;

import java.time.LocalDateTime;
import java.util.List;

@Schema(description = "Kết quả nộp hồ sơ khiếu nại công khai không cần tài khoản")
public record PublicDisputeSubmissionResponse(
        Long id,
        String disputeCode,
        @Schema(description = "Mã bí mật dùng để tra cứu trạng thái hồ sơ; chỉ hiển thị một lần sau khi gửi")
        String trackingToken,
        DisputeStatus status,
        DisputeIndicatorType indicatorType,
        String indicatorValue,
        String submitterName,
        String submitterContactMasked,
        DisputeLegalRelationship legalRelationship,
        String reason,
        LocalDateTime declarationAcceptedAt,
        LocalDateTime createdAt,
        int evidenceCount,
        List<Attachment> attachments
) { }
