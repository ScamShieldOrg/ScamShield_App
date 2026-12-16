package com.be.scamshield.dto.admin;

import io.swagger.v3.oas.annotations.media.Schema;
import lombok.Data;

@Data
@Schema(description = "Yêu cầu chạy thu thập và nạp dữ liệu cộng đồng")
public class DataCollectorRunRequest {
    @Schema(description = "Có chạy Playwright crawler trước khi nạp DB hay không", example = "true")
    private boolean runCrawler = true;

    @Schema(description = "Nguồn crawler (tinnhiemmang-blacklist, tinnhiemmang, chongluadao, facebook)", example = "tinnhiemmang-blacklist")
    private String site = "tinnhiemmang-blacklist";

    @Schema(description = "Số trang tối đa để quét mới nhất (ưu tiên trang 1 trở đi)", example = "2")
    private int maxPages = 2;

    @Schema(description = "URL nhóm Facebook cần thu thập (tùy chọn khi site=facebook; bỏ trống dùng config/facebook.local.json)", example = "https://www.facebook.com/groups/canhbaoluadao")
    private String facebookGroupUrl;

    @Schema(description = "Số bài viết tối đa khi thu thập từ nhóm Facebook (1-100)", example = "25")
    private int maxPosts = 25;

    @Schema(description = "Chỉ lấy dữ liệu mới chưa từng thu thập ở các lần trước", example = "true")
    private boolean onlyNew = true;
}
