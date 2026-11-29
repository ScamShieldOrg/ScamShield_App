package com.be.scamshield.dto.request;

import com.fasterxml.jackson.annotation.JsonIgnore;
import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.AssertTrue;
import jakarta.validation.constraints.Positive;
import lombok.Data;
import java.util.stream.Stream;

@Data
@Schema(description = "Nguồn hồ sơ để hệ thống gợi ý đối tác; truyền đúng một ID, không gửi nội dung báo cáo từ client")
public class PartnerSuggestionRequest {
    @Positive(message = "ID báo cáo không hợp lệ")
    private Long reportId;
    @Positive(message = "ID hồ sơ đối tác không hợp lệ")
    private Long partnerSubmissionId;
    @Positive(message = "ID chỉ báo không hợp lệ")
    private Long confirmedIndicatorId;
    @Positive(message = "ID phản bác không hợp lệ")
    private Long disputeId;

    @JsonIgnore
    @AssertTrue(message = "Cần đúng một nguồn hồ sơ để tìm đối tác liên quan")
    public boolean isSingleSource() {
        return Stream.of(reportId, partnerSubmissionId, confirmedIndicatorId, disputeId)
                .filter(id -> id != null).count() == 1;
    }
}
