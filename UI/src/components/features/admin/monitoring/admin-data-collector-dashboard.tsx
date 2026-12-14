"use client"

import { useEffect, useMemo, useState } from "react"
import {
  ArrowClockwise,
  Clock,
  Database,
  Play,
  ShieldCheck,
} from "@phosphor-icons/react"
import {
  adminDataCollector,
  type CollectedIndicatorPreview,
  type DataCollectorStatus,
} from "@/features/admin/services/admin-data-collector"
import { CommunityImportDialog } from "./community-import-dialog"

const CATEGORY_LABELS_VI: Record<string, string> = {
  GIA_DANH_CQCN: "Giả danh cơ quan chức năng",
  GIA_DANH_NGAN_HANG: "Mạo danh ngân hàng",
  VIEN_THONG: "Giả mạo viễn thông",
  VIEC_LAM: "Lừa đảo việc làm, CTV",
  TRUNG_THUONG: "Lừa đảo trúng thưởng",
  OTHER_SPAM: "Lừa đảo / Spam khác",
}

const EXTRACTED_FROM_LABELS: Record<string, string> = {
  post_text: "Bài viết",
  comment: "Bình luận",
  image_ocr: "OCR ảnh",
}

type SourceFilterKey = "ALL" | "FACEBOOK" | "TINNHIEMMANG" | "CHONGLUADAO" | "OTHER"

function getCategoryVietnameseLabel(item: CollectedIndicatorPreview): string {
  if (item.primaryCategoryName?.trim()) {
    return item.primaryCategoryName.trim()
  }
  const code = (item.primaryCategory || "").trim().toUpperCase()
  return CATEGORY_LABELS_VI[code] ?? (code || "Lừa đảo / Spam khác")
}

function classifySourceKey(item: CollectedIndicatorPreview): Exclude<SourceFilterKey, "ALL"> {
  const joined = [
    ...(item.sources ?? []),
    ...(item.sourceUrls ?? []),
  ]
    .join(" ")
    .toLowerCase()
  if (joined.includes("facebook")) return "FACEBOOK"
  if (joined.includes("tinnhiemmang")) return "TINNHIEMMANG"
  if (joined.includes("chongluadao")) return "CHONGLUADAO"
  return "OTHER"
}

function getSourceBadge(sourceKey: Exclude<SourceFilterKey, "ALL">, rawSource?: string) {
  switch (sourceKey) {
    case "FACEBOOK":
      return {
        label: "Facebook Group",
        className: "border-blue-200 bg-blue-50 text-blue-700",
      }
    case "TINNHIEMMANG":
      return {
        label: "Tín Nhiệm Mạng",
        className: "border-emerald-200 bg-emerald-50 text-emerald-700",
      }
    case "CHONGLUADAO":
      return {
        label: "Chống Lừa Đảo",
        className: "border-violet-200 bg-violet-50 text-violet-700",
      }
    default:
      return {
        label: rawSource || "Nguồn cộng đồng",
        className: "border-slate-200 bg-slate-100 text-slate-700",
      }
  }
}

const DOW_LABELS: Record<string, string> = {
  SUN: "Chủ Nhật",
  "0": "Chủ Nhật",
  "7": "Chủ Nhật",
  MON: "Thứ Hai",
  "1": "Thứ Hai",
  TUE: "Thứ Ba",
  "2": "Thứ Ba",
  WED: "Thứ Tư",
  "3": "Thứ Tư",
  THU: "Thứ Năm",
  "4": "Thứ Năm",
  FRI: "Thứ Sáu",
  "5": "Thứ Sáu",
  SAT: "Thứ Bảy",
  "6": "Thứ Bảy",
}

function formatCronToVietnamese(cron?: string): string {
  const raw = (cron || "0 0 2 * * SUN").trim()
  const parts = raw.split(/\s+/)
  if (parts.length === 6) {
    const [, min, hour, dom, mon, dow] = parts
    const hh = /^\d+$/.test(hour) ? hour.padStart(2, "0") : "02"
    const mm = /^\d+$/.test(min) ? min.padStart(2, "0") : "00"

    if (dom === "*" && mon === "*" && dow !== "*") {
      const dayLabel = DOW_LABELS[dow.toUpperCase()] ?? "Cuối tuần"
      return `Hằng tuần vào ${dayLabel} lúc ${hh}:${mm} (GMT+7)`
    }
    if (dom === "*" && mon === "*" && dow === "*") {
      if (hour.startsWith("*/")) {
        return `Mỗi ${hour.slice(2)} giờ một lần`
      }
      if (min.startsWith("*/")) {
        return `Mỗi ${min.slice(2)} phút một lần`
      }
      if (/^\d+$/.test(hour) && /^\d+$/.test(min)) {
        return `Hằng ngày lúc ${hh}:${mm} (GMT+7)`
      }
    }
  }
  return "Hằng tuần vào Chủ Nhật lúc 02:00 (GMT+7)"
}

export function AdminDataCollectorDashboard() {
  const [status, setStatus] = useState<DataCollectorStatus | null>(null)
  const [loading, setLoading] = useState(true)
  const [runningManual, setRunningManual] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const [site, setSite] = useState("tinnhiemmang-blacklist")
  const [maxPages, setMaxPages] = useState(2)
  const [facebookGroupUrl, setFacebookGroupUrl] = useState("")
  const [maxPosts, setMaxPosts] = useState(25)
  const [runCrawler, setRunCrawler] = useState(true)
  const [onlyNew, setOnlyNew] = useState(true)
  const [sourceFilter, setSourceFilter] = useState<SourceFilterKey>("ALL")

  const isFacebookSource = site === "facebook"

  async function loadStatus() {
    setLoading(true)
    try {
      const data = await adminDataCollector.getStatus()
      setStatus(data)
      setError(null)
    } catch (cause: unknown) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Không thể tải trạng thái DataCollector."
      )
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    let active = true
    adminDataCollector
      .getStatus()
      .then((data) => {
        if (!active) return
        setStatus(data)
        setError(null)
      })
      .catch((cause: unknown) => {
        if (!active) return
        setError(
          cause instanceof Error
            ? cause.message
            : "Không thể tải trạng thái DataCollector."
        )
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [])

  async function handleRunManual() {
    setRunningManual(true)
    setError(null)
    try {
      const updated = await adminDataCollector.runManual({
        runCrawler,
        site,
        maxPages,
        ...(isFacebookSource
          ? {
              facebookGroupUrl: facebookGroupUrl.trim() || undefined,
              maxPosts,
            }
          : {}),
        onlyNew,
      })
      setStatus(updated)
    } catch (cause: unknown) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Chạy DataCollector thất bại."
      )
    } finally {
      setRunningManual(false)
    }
  }

  const recentItems = useMemo(
    () => status?.recentItems ?? [],
    [status?.recentItems]
  )

  const sourceCounts = useMemo(() => {
    const counts: Record<SourceFilterKey, number> = {
      ALL: recentItems.length,
      FACEBOOK: 0,
      TINNHIEMMANG: 0,
      CHONGLUADAO: 0,
      OTHER: 0,
    }
    for (const item of recentItems) {
      counts[classifySourceKey(item)]++
    }
    return counts
  }, [recentItems])

  const filteredItems = useMemo(() => {
    if (sourceFilter === "ALL") return recentItems
    return recentItems.filter((item) => classifySourceKey(item) === sourceFilter)
  }, [recentItems, sourceFilter])

  const sourceFilterOptions: { key: SourceFilterKey; label: string }[] = [
    { key: "ALL", label: "Tất cả" },
    { key: "FACEBOOK", label: "Facebook" },
    { key: "TINNHIEMMANG", label: "Tín Nhiệm Mạng" },
    { key: "CHONGLUADAO", label: "Chống Lừa Đảo" },
    { key: "OTHER", label: "Nguồn khác" },
  ]

  return (
    <div className="mx-auto max-w-6xl space-y-6 p-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            Thu thập Dữ liệu Cộng đồng (Playwright DataCollector)
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Cào tự động theo lịch Cron hoặc bấm chạy thủ công để đồng bộ dữ liệu
            lừa đảo mới (tự động bỏ qua dữ liệu đã lấy từ các lần trước).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <CommunityImportDialog
            onImported={() => void loadStatus()}
            buttonClassName="h-9 border-slate-300 bg-white text-slate-800 hover:bg-slate-50"
          />

          <button
            type="button"
            onClick={() => void loadStatus()}
            disabled={loading || runningManual}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
          >
            <ArrowClockwise className="h-4 w-4" />
            Làm mới
          </button>

          <button
            type="button"
            onClick={() => void handleRunManual()}
            disabled={runningManual || Boolean(status?.running)}
            className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-medium text-white shadow-sm hover:bg-emerald-700 disabled:opacity-50"
          >
            <Play className="h-4 w-4" weight="fill" />
            {runningManual ? "Đang cào & nạp..." : "Chạy thu thập ngay (Chỉ lấy mới)"}
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {/* Cấu hình chạy thủ công cho Demo */}
      <div className="space-y-4 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-4">
          <label className="block text-sm">
            <span className="font-medium text-slate-700">Nguồn dữ liệu</span>
            <select
              value={site}
              onChange={(e) => setSite(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
            >
              <option value="tinnhiemmang-blacklist">
                Tín Nhiệm Mạng (Blacklist)
              </option>
              <option value="tinnhiemmang">Tín Nhiệm Mạng (Cảnh báo)</option>
              <option value="chongluadao">Chống Lừa Đảo (chongluadao.vn)</option>
              <option value="facebook">
                Hội nhóm Facebook (Cảnh báo lừa đảo)
              </option>
            </select>
          </label>

          {isFacebookSource ? (
            <label className="block text-sm">
              <span className="font-medium text-slate-700">
                Số bài viết tối đa
              </span>
              <input
                type="number"
                min={1}
                max={100}
                value={maxPosts}
                onChange={(e) => setMaxPosts(Number(e.target.value) || 25)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </label>
          ) : (
            <label className="block text-sm">
              <span className="font-medium text-slate-700">
                Số trang mới nhất
              </span>
              <input
                type="number"
                min={1}
                max={10}
                value={maxPages}
                onChange={(e) => setMaxPages(Number(e.target.value) || 1)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </label>
          )}

          <label className="flex items-center gap-2 pt-6 text-sm font-medium text-slate-700">
            <input
              type="checkbox"
              checked={runCrawler}
              onChange={(e) => setRunCrawler(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300"
            />
            Chạy Playwright cào mới
          </label>

          <label className="flex items-center gap-2 pt-6 text-sm font-medium text-slate-700">
            <input
              type="checkbox"
              checked={onlyNew}
              onChange={(e) => setOnlyNew(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300"
            />
            Chỉ lấy dữ liệu mới (bỏ qua cũ)
          </label>
        </div>

        {isFacebookSource && (
          <div className="rounded-lg border border-blue-200 bg-blue-50/60 p-3">
            <label className="block text-sm">
              <span className="font-medium text-blue-900">
                URL nhóm Facebook cần thu thập (tùy chọn)
              </span>
              <input
                type="url"
                value={facebookGroupUrl}
                onChange={(e) => setFacebookGroupUrl(e.target.value)}
                placeholder="https://www.facebook.com/groups/canhbaoluadao (để trống sẽ dùng danh sách trong config/facebook.local.json)"
                className="mt-1 w-full rounded-lg border border-blue-200 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400"
              />
            </label>
            <p className="mt-1.5 text-xs text-blue-800">
              Crawler Facebook tự động bấm &quot;Xem thêm&quot;, mở rộng bình
              luận, chạy OCR ảnh chụp (nếu cài Tesseract) và sử dụng phiên đăng
              nhập đã lưu trong <code className="font-mono">.pw-profile</code>{" "}
              hoặc <code className="font-mono">config/facebook.local.json</code>.
            </p>
          </div>
        )}
      </div>

      {/* Thẻ trạng thái Cron & Chống trùng */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex items-center gap-2 text-sm font-medium text-slate-500">
            <Clock className="h-4 w-4 text-sky-600" />
            Lịch Cron tự động
          </div>
          <div className="mt-2 text-lg font-semibold text-slate-900">
            {status?.cronEnabled ? "Đang bật" : "Đang tắt"} ·{" "}
            {formatCronToVietnamese(status?.cronExpression)}
          </div>
          <p className="mt-1 text-xs text-slate-500">
            Lần gần nhất: {status?.lastTriggerType ?? "NONE"} —{" "}
            {status?.lastRunStatus ?? "IDLE"}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex items-center gap-2 text-sm font-medium text-slate-500">
            <ShieldCheck className="h-4 w-4 text-emerald-600" />
            Kết quả đồng bộ (Chỉ lấy mới)
          </div>
          <div className="mt-2 text-lg font-semibold text-slate-900">
            +{status?.lastInsertedCount ?? 0} mới /{" "}
            {status?.lastSkippedExistingCount ?? 0} đã bỏ qua
          </div>
          <p className="mt-1 truncate text-xs text-slate-500">
            {status?.lastMessage ?? "Sẵn sàng chạy"}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex items-center gap-2 text-sm font-medium text-slate-500">
            <Database className="h-4 w-4 text-violet-600" />
            Kho dữ liệu đã làm sạch
          </div>
          <div className="mt-2 text-lg font-semibold text-slate-900">
            {status?.totalCleanedFileRecords ?? 0} bản ghi
          </div>
          <p className="mt-1 text-xs text-slate-500">
            Đã lọc ngữ cảnh VN &amp; chuẩn hóa theo schema ScamShield
          </p>
        </div>
      </div>

      {/* Bảng dữ liệu vừa thu thập */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-col gap-3 border-b border-slate-200 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
          <h2 className="text-sm font-semibold text-slate-900">
            Dữ liệu cộng đồng mới nhất (Top 30 bản ghi)
          </h2>

          <div className="flex flex-wrap items-center gap-1.5">
            {sourceFilterOptions.map((opt) => {
              const active = sourceFilter === opt.key
              return (
                <button
                  key={opt.key}
                  type="button"
                  onClick={() => setSourceFilter(opt.key)}
                  className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs font-medium transition-colors ${
                    active
                      ? "border-slate-900 bg-slate-900 text-white"
                      : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                  }`}
                >
                  <span>{opt.label}</span>
                  <span className="opacity-75">({sourceCounts[opt.key]})</span>
                </button>
              )
            })}
          </div>
        </div>

        <div>
          <table className="w-full table-fixed divide-y divide-slate-200 text-left text-sm">
            <thead className="bg-slate-50 text-xs font-semibold uppercase text-slate-500">
              <tr>
                <th className="w-16 px-3 py-3">Loại</th>
                <th className="w-[21%] px-3 py-3">Giá trị</th>
                <th className="w-[18%] px-3 py-3">Phân loại</th>
                <th className="w-24 px-3 py-3">Ngày đăng tin</th>
                <th className="w-[18%] px-3 py-3">Nguồn / Bài viết</th>
                <th className="px-3 py-3">Tóm tắt bằng chứng</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-slate-500">
                    Đang tải dữ liệu...
                  </td>
                </tr>
              ) : filteredItems.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-slate-500">
                    {sourceFilter === "ALL"
                      ? 'Chưa có dữ liệu sạch. Bấm "Chạy thu thập ngay" để bắt đầu.'
                      : "Chưa có bản ghi nào thuộc nguồn đã chọn trong Top 30 gần nhất."}
                  </td>
                </tr>
              ) : (
                filteredItems.map((item) => {
                  const sourceKey = classifySourceKey(item)
                  const badge = getSourceBadge(sourceKey, item.sources?.[0])
                  const extractedTags = (item.extractedFrom ?? [])
                    .map((origin) => EXTRACTED_FROM_LABELS[origin])
                    .filter(Boolean)

                  return (
                    <tr
                      key={`${item.indicatorType}-${item.normalizedValue}`}
                      className="align-top hover:bg-slate-50"
                    >
                      <td className="px-3 py-3 font-mono text-xs text-slate-600">
                        {item.indicatorType}
                      </td>
                      <td className="px-3 py-3 font-medium break-all text-slate-900">
                        {item.displayValue}
                      </td>
                      <td
                        title={item.primaryCategory}
                        className="px-3 py-3 text-xs break-words text-slate-700"
                      >
                        {getCategoryVietnameseLabel(item)}
                      </td>
                      <td className="px-3 py-3 text-xs whitespace-nowrap text-slate-500">
                        {item.reportedAt ? item.reportedAt.slice(0, 10) : "—"}
                      </td>
                      <td className="px-3 py-3 text-xs break-words">
                        <div className="flex flex-col items-start gap-1">
                          <span
                            className={`inline-flex rounded-full border px-2 py-0.5 text-[11px] font-medium ${badge.className}`}
                          >
                            {badge.label}
                          </span>
                          {extractedTags.length > 0 && (
                            <span className="text-[11px] text-slate-500">
                              {extractedTags.join(" · ")}
                            </span>
                          )}
                          {item.sourceUrls?.[0] && (
                            <a
                              href={item.sourceUrls[0]}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-[11px] font-medium text-sky-600 underline hover:text-sky-800"
                            >
                              Mở bài gốc ↗
                            </a>
                          )}
                        </div>
                      </td>
                      <td
                        title={item.evidenceSummary}
                        className="px-3 py-3 text-xs text-slate-600"
                      >
                        <p className="line-clamp-2 break-words">
                          {item.evidenceSummary}
                        </p>
                      </td>
                    </tr>
                  )
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}
