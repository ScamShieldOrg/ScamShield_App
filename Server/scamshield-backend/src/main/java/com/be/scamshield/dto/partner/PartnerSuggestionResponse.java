package com.be.scamshield.dto.partner;

import io.swagger.v3.oas.annotations.media.Schema;
import java.util.List;

@Schema(description = "Đối tác đã xác minh có thông tin nhận diện khớp nội dung hồ sơ. Gợi ý không phải kết luận mạo danh.")
public record PartnerSuggestionResponse(Long id, String name, List<String> reasons) {
}
