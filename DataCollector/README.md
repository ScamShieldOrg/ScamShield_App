# ScamShield DataCollector (Playwright Community Scam Crawler & Cleaner)

Công cụ thu thập (crawl), lọc ngữ cảnh Việt Nam, làm sạch và chuẩn hóa dữ liệu số điện thoại lừa đảo/spam từ cộng đồng mạng để nạp vào hệ thống **ScamShield**.

## Tính năng chính

1. **Cào dữ liệu đa nguồn bằng Playwright (`src/crawlers/`)**:
   - **Truecaller (`truecaller-crawler.mjs`)**: Tra cứu danh tiếng, nhãn spam, số lượt báo cáo, nhà mạng trên `truecaller.com/search/vn/<phone>`. Hỗ trợ lưu phiên đăng nhập (`--profile ./.pw-profile`) để bạn đăng nhập 1 lần qua trình duyệt thật (`--headed`).
   - **Web chống lừa đảo & tra cứu SĐT Việt Nam (`vn-scam-web-crawler.mjs`)**: Hỗ trợ các preset (`chongluadao`, `tinnhiemmang`, `checkscam`, `sodienthoai`) hoặc bất kỳ `--url` tùy chỉnh nào. Tự động trích xuất SĐT và ngữ cảnh mô tả lừa đảo.
   - **Hội nhóm Facebook chống lừa đảo (`facebook-group-crawler.mjs`)**: Cuộn feed nhóm, tự động bấm `"Xem thêm"` / `"See more"`, trích xuất bài đăng, liên kết bài viết và bóc tách SĐT lừa đảo kèm ngữ cảnh.

2. **Lọc, làm sạch & chuẩn hóa ngữ cảnh Việt Nam (`src/cleaner/`)**:
   - Chuẩn hóa SĐT Việt Nam (`+84`, `84`, `0xxx`, số bàn `02x`, tổng đài `1800/1900`), loại bỏ số rác/trùng lặp.
   - Phân loại theo đúng danh mục `scam_categories` của ScamShield (`GIA_DANH_CQCN`, `GIA_DANH_NGAN_HANG`, `VIEN_THONG`, `VIEC_LAM`, `TRUNG_THUONG`, `OTHER_SPAM`).
   - Gộp trùng từ nhiều nguồn, tính `riskScore` và gán `verdict` (`SCAM` / `SUSPICIOUS` / `SPAM`).

3. **Xuất dữ liệu đa định dạng (`src/exporter/scamshield-exporter.mjs`)**:
   - `cleaned_scam_phones.json`: Dữ liệu sạch có cấu trúc (dùng cho AI/RAG hoặc kiểm tra).
   - `cleaned_scam_phones.csv`: File CSV có UTF-8 BOM để mở trực tiếp bằng Excel, rà soát/làm sạch thủ công.
   - `cleaned_scam_phones_scamshield.sql`: Script PostgreSQL `INSERT ... WHERE NOT EXISTS` nạp thẳng vào bảng `indicators` và `confirmed_indicators` của `Server/scamshield-backend`.

## Cách sử dụng

```bash
cd DataCollector
npm install
```

### 1. Cào từ Truecaller (khuyên dùng `--headed` lần đầu để đăng nhập)
```bash
node src/cli.mjs crawl truecaller --phones "0912345678,0987654321" --headed --profile ./.pw-profile
```

### 2. Cào từ các web cộng đồng chống lừa đảo Việt Nam
```bash
node src/cli.mjs crawl vn-web --site tinnhiemmang
# Hoặc chongluadao.vn / URL tùy chọn:
node src/cli.mjs crawl vn-web --site chongluadao
```

### 3. Cào từ hội nhóm chống lừa đảo trên Facebook
```bash
node src/cli.mjs crawl facebook --group-url https://www.facebook.com/groups/canhbaoluadao --max-posts 30 --headed --profile ./.pw-profile
```

### 4. Làm sạch, lọc ngữ cảnh VN và xuất JSON / CSV / SQL
```bash
node src/cli.mjs clean --input output/raw --out output/cleaned --require-vn --min-signal 20
```

### 5. Chạy kiểm thử đơn vị
```bash
npm test
```
