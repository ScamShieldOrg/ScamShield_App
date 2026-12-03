package com.be.scamshield.dto.partner;

import io.swagger.v3.oas.annotations.media.Schema;
import java.util.List;

@Schema(description = "Đối tác đã xác minh có thông tin nhận diện khớp nội dung hồ sơ. Gợi ý không phải kết luận mạo danh.")
public record PartnerSuggestionResponse(Long id, String name, List<String> reasons, List<MatchSource> matchSources) {
    public PartnerSuggestionResponse(Long id, String name, List<String> reasons) {
        this(id, name, reasons, List.of());
    }

    @Schema(description = "Nguồn nội dung khớp, chỉ dành cho moderator đối chiếu")
    public record MatchSource(String sourceType, Long evidenceId, String sourceLabel,
                              @Schema(description = "Nội dung đối chiếu; không trả văn bản OCR của bằng chứng")
                              String sourceText, List<String> reasons) { }
}
