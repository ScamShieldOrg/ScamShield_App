# ScamShield DataCollector (Playwright Community Scam Crawler & Cleaner)

Công cụ thu thập (crawl), lọc ngữ cảnh Việt Nam, làm sạch và chuẩn hóa dữ liệu số điện thoại lừa đảo/spam từ cộng đồng mạng để nạp vào hệ thống **ScamShield**.

## Tính năng chính

1. **Cào dữ liệu đa nguồn bằng Playwright (`src/crawlers/`)**:
   - **Truecaller (`truecaller-crawler.mjs`)**: Tra cứu danh tiếng, nhãn spam, số lượt báo cáo, nhà mạng trên `truecaller.com/search/vn/<phone>`. Hỗ trợ lưu phiên đăng nhập (`--profile ./.pw-profile`) để bạn đăng nhập 1 lần qua trình duyệt thật (`--headed`).
   - **Web chống lừa đảo & tra cứu SĐT Việt Nam (`vn-scam-web-crawler.mjs`)**: Hỗ trợ các nguồn công khai (`chongluadao`, `tinnhiemmang`, `tinnhiemmang-blacklist`, `checkscam`, `sodienthoai`) hoặc bất kỳ `--url` tùy chỉnh nào. Tự động trích xuất SĐT/URL và ngữ cảnh mô tả lừa đảo.

2. **Lọc, làm sạch & chuẩn hóa ngữ cảnh Việt Nam (`src/cleaner/`)**:
   - Chuẩn hóa SĐT Việt Nam (`+84`, `84`, `0xxx`, số bàn `02x`, tổng đài `1800/1900`), loại bỏ số rác/trùng lặp.
   - Phân vai trò từng SĐT theo ngữ cảnh cục bộ (`src/cleaner/phone-role-classifier.mjs`): phân biệt `SCAMMER_CANDIDATE`, `OFFICIAL_HOTLINE`, `VICTIM`, `UNCLEAR` để chặn gắn oan tổng đài chính thức và số nạn nhân.
   - Phân loại theo đúng danh mục `scam_categories` của ScamShield (`GIA_DANH_CQCN`, `GIA_DANH_NGAN_HANG`, `VIEN_THONG`, `VIEC_LAM`, `TRUNG_THUONG`, `OTHER_SPAM`).
   - Gộp trùng từ nhiều nguồn, tính `riskScore` và gán `verdict` (`SCAM` / `SUSPICIOUS` / `SPAM` / `NEEDS_MANUAL_VERIFY`).

3. **Xuất dữ liệu & nạp qua Staging API (`src/exporter/`)**:
   - `cleaned_scam_phones.json`: Dữ liệu sạch có cấu trúc (dùng cho AI/RAG hoặc đẩy vào Admin Import API).
   - `cleaned_scam_phones.csv`: File CSV có UTF-8 BOM để mở trực tiếp bằng Excel, rà soát/làm sạch thủ công.
   - `cleaned_scam_phones_scamshield.sql`: Script PostgreSQL `INSERT ... WHERE NOT EXISTS` có guard chặn ghi đè `whitelist_entries` (`VERIFIED`).
   - **Staging Import API (`api-importer.mjs`)**: Đẩy trực tiếp file JSON sạch lên `POST /api/admin/community-imports` (mặc định tạo báo cáo `PENDING` vào hàng chờ Moderator, bảo vệ Whitelist, ghi `AuditLog` bất biến và xóa Redis cache khi xác nhận trực tiếp).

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
node src/cli.mjs crawl vn-web --site tinnhiemmang-blacklist --url "https://tinnhiemmang.vn/website-lua-dao?page=1"
# Hoặc tin cảnh báo / chongluadao.vn:
node src/cli.mjs crawl vn-web --site tinnhiemmang
node src/cli.mjs crawl vn-web --site chongluadao
```

### 3. Làm sạch, lọc ngữ cảnh VN và xuất JSON / CSV / SQL
```bash
node src/cli.mjs clean --input output/raw --out output/cleaned --require-vn --min-signal 20
```

### 4. Nạp dữ liệu sạch vào ScamShield Backend qua Admin Staging API (khuyên dùng thay cho SQL trực tiếp)
```bash
node src/cli.mjs import --input output/cleaned/cleaned_scam_phones.json --api-url http://localhost:8080 --token "<ADMIN_JWT>" --mode STAGING_QUEUE
```

### 5. Chạy kiểm thử đơn vị & Playwright E2E
```bash
npm test
```
