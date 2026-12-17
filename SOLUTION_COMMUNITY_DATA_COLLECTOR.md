# Giải pháp Thu thập, Làm sạch & Tích hợp Dữ liệu Lừa đảo Cộng đồng (ScamShield DataCollector)

## 1. Bối cảnh & Phản hồi từ Hội đồng

Trong quá trình đánh giá đồ án **ScamShield**, hệ thống gặp các góp ý trọng tâm:
1. **Thiếu nguồn dữ liệu thực tế từ cộng đồng mạng:** Chưa có cơ chế thu thập số điện thoại spam/lừa đảo và cảnh báo từ cộng đồng (Truecaller, các trang chống lừa đảo Việt Nam, hội nhóm Facebook chống lừa đảo).
2. **Dữ liệu mẫu/nước ngoài không khớp ngữ cảnh Việt Nam:** Phần lớn dataset công khai xuất phát từ nước ngoài; ngữ cảnh lừa đảo ở Việt Nam (giả danh công an/VNeID, giả mạo ngân hàng/sinh trắc học, CTV chốt đơn Shopee/TikTok, giả mạo nhà mạng khóa SIM) rất khác biệt và cần được lọc, chuẩn hóa.
3. **Thủ đoạn lừa đảo thay đổi liên tục theo thời gian:** Cần có công cụ thu thập định kỳ, làm sạch (tự động kết hợp rà soát thủ công), và phân biệt được dữ liệu mới hay cũ để hệ thống luôn ưu tiên cập nhật dữ liệu mới.

---

## 2. Kiến trúc tổng thể (Solution Architecture)

```mermaid
flowchart LR
    subgraph sources["Nguồn dữ liệu cộng đồng"]
      tc["Truecaller<br/>(truecaller.com/search/vn)"]
      vn["Web chống lừa đảo VN<br/>(tinnhiemmang.vn · chongluadao.vn)"]
      fb["Hội nhóm Facebook<br/>(Cảnh báo lừa đảo VN)"]
    end

    subgraph collector["DataCollector (Playwright + Node.js)"]
      crawl["Playwright Crawlers<br/>Persistent login profile · Rate jitter"]
      clean["Cleaner & VN Classifier<br/>Chuẩn hóa SĐT · Phân loại ngữ cảnh VN"]
      dedup["Incremental Filter (--only-new)<br/>seen_keys.json · Freshness (FRESH/RECENT/OLD)"]
    end

    subgraph app["ScamShield Application"]
      cron["Spring Boot Cron + Manual API<br/>@Scheduled · /api/admin/data-collector"]
      admin["Admin Monitoring UI<br/>(/admin/monitoring · Nút chạy thủ công)"]
      db[("Core PostgreSQL<br/>indicators · confirmed_indicators")]
      rag[("AI PostgreSQL + pgvector<br/>RAG ngữ cảnh lừa đảo VN")]
    end

    tc --> crawl
    vn --> crawl
    fb --> crawl
    crawl --> clean --> dedup
    dedup -->|"JSON / CSV / SQL"| cron
    admin <-->|"Trigger manual & xem kết quả"| cron
    cron -->|"Insert chỉ bản ghi mới"| db
    dedup -.->|"Tri thức sạch (FRESH/RECENT)"| rag
```

---

## 3. Cơ chế "Luôn lấy mới" & Đánh giá độ mới dữ liệu

Để đảm bảo **không lấy lại dữ liệu đã fetch từ các lần trước** và **ưu tiên dữ liệu mới**:

1. **Incremental State (`output/state/seen_keys.json`):**
   - Mỗi lần `clean` hoặc chạy `pipeline --only-new`, công cụ lưu tập khóa đã thu thập (`PHONE:09...`, `URL:domain...`) vào `seen_keys.json`.
   - Ở các lần chạy tiếp theo, những bản ghi đã tồn tại trong `seen_keys.json` (và trong bảng `indicators` của PostgreSQL) sẽ bị **bỏ qua ngay ở bước lọc (`--only-new`)** — chỉ xuất và nạp các bản ghi `crawlStatus = NEW`.
   - Đối với nguồn phân trang theo thứ tự mới nhất trước (như `tinnhiemmang.vn/website-lua-dao?page=1..N`), crawler ưu tiên quét từ trang 1 và có thể dừng sớm khi gặp trang toàn dữ liệu cũ.
2. **Độ mới theo ngày nguồn (`reportedAt` & `freshness`):**
   - Phân biệt `collectedAt` (ngày máy chạy cào) với `reportedAt` (ngày phát hiện/đăng bài thực tế trên nguồn).
   - Tự động tính `ageDays` và gắn nhãn `freshness`:
     - `FRESH`: ≤ 30 ngày
     - `RECENT`: 31–180 ngày
     - `OLD`: > 180 ngày
     - `UNKNOWN`: nguồn không ghi ngày

---

## 4. Các thành phần đã triển khai (POC trên nhánh `feature/scam-data-crawler-playwright`)

### A. `DataCollector/` (Playwright Crawler & Cleaner)
- **Crawlers (`src/crawlers/`):**
  - `truecaller-crawler.mjs`: Tra cứu SĐT trên Truecaller (hỗ trợ `--headed --profile` giữ phiên đăng nhập).
  - `vn-scam-web-crawler.mjs`: Cào `tinnhiemmang.vn/website-lua-dao` (preset `tinnhiemmang-blacklist`), `tinnhiemmang.vn/canh-bao-lua-dao`, `chongluadao.vn/posts`, hoặc URL tùy chỉnh; tự động lọc bỏ số điện thoại ở `header`/`footer`/`nav`/MST.
  - `facebook-group-crawler.mjs`: Cuộn feed group Facebook, tự bấm `"Xem thêm"`, tự điều hướng lại group sau khi đăng nhập, và trích xuất SĐT + nội dung bài viết.
- **Làm sạch & Xuất dữ liệu (`src/cleaner/`, `src/exporter/`):**
  - Chuẩn hóa SĐT VN (`+84`/`84`/`0xxx`/`02x`/`1800`/`1900`), phân loại theo `scam_categories` của ScamShield (`GIA_DANH_CQCN`, `GIA_DANH_NGAN_HANG`, `VIEN_THONG`, `VIEC_LAM`, `TRUNG_THUONG`).
  - Hỗ trợ `--only-new` + `seen_keys.json` để chỉ xuất dữ liệu mới chưa từng thu thập.
  - Xuất `cleaned_scam_phones.json`, `cleaned_scam_phones.csv` (UTF-8 BOM cho rà soát thủ công trên Excel), và `cleaned_scam_phones_scamshield.sql`.

### B. Backend Core (`Server/scamshield-backend`)
- Bật `@EnableScheduling` tại `ScamshieldBackendApplication.java`.
- `DataCollectorServiceImpl`:
  - Chạy lệnh `node src/cli.mjs` (hoặc đồng bộ từ `cleaned_scam_phones.json` với cờ `onlyNew = true`).
  - Đối chiếu trực tiếp với `IndicatorRepository` trong PostgreSQL: **chỉ insert những indicator chưa có trong DB**, đảm bảo không bao giờ ghi trùng dữ liệu đã fetch trước đó.
  - Tự động lưu `Indicator` (và `ConfirmedIndicator` với bản ghi `riskScore >= 70` hoặc `SCAM`).
- `DataCollectorScheduler`: Cron job `@Scheduled(cron = "${app.data-collector.cron:0 0 2 * * SUN}")` chạy tự động hằng tuần vào Chủ Nhật lúc 02:00 sáng (GMT+7).
- `AdminDataCollectorController` (`/api/admin/data-collector`):
  - `GET /api/admin/data-collector/status`: Trạng thái cron, lịch sử lần chạy gần nhất, số bản ghi mới đã nạp, danh sách bản ghi mới nhất.
  - `POST /api/admin/data-collector/run`: Endpoint để Admin bấm chạy thủ công ngay trên giao diện khi demo.

### C. Admin UI (`UI/src/app/(admin)/admin/monitoring/page.tsx`)
- Màn hình **Giám sát & Thu thập Dữ liệu Cộng đồng**:
  - Nút **"Chạy thu thập ngay (Chỉ lấy mới)"** gọi `POST /api/admin/data-collector/run` phục vụ demo trực tiếp.
  - Hiển thị trạng thái Cron tự động, bộ đếm `Mới thêm / Đã bỏ qua (trùng lần trước)`, và bảng dữ liệu vừa thu thập kèm nhãn `freshness` & `primaryCategory`.
