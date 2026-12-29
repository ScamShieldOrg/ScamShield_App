package com.be.scamshield.dto.admin;

import io.swagger.v3.oas.annotations.media.Schema;
import lombok.Data;

@Data
@Schema(description = "Yêu cầu chạy thu thập và nạp dữ liệu cộng đồng")
public class DataCollectorRunRequest {
    @Schema(description = "Có chạy Playwright crawler trước khi nạp DB hay không", example = "true")
    private boolean runCrawler = true;

    @Schema(description = "Nguồn crawler công khai hợp lệ (tinnhiemmang-blacklist, tinnhiemmang, chongluadao)", example = "tinnhiemmang-blacklist")
    private String site = "tinnhiemmang-blacklist";

    @Schema(description = "Số trang tối đa để quét mới nhất (ưu tiên trang 1 trở đi)", example = "2")
    private int maxPages = 2;

    @Schema(description = "Chỉ lấy dữ liệu mới chưa từng thu thập ở các lần trước", example = "true")
    private boolean onlyNew = true;
}
