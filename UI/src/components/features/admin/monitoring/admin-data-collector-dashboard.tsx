"use client"

import { useEffect, useState } from "react"
import {
  ArrowClockwise,
  Clock,
  Database,
  Play,
  ShieldCheck,
} from "@phosphor-icons/react"
import {
  adminDataCollector,
  type DataCollectorStatus,
} from "@/features/admin/services/admin-data-collector"

const FRESHNESS_BADGE: Record<string, string> = {
  FRESH: "bg-emerald-100 text-emerald-800 border-emerald-200",
  RECENT: "bg-sky-100 text-sky-800 border-sky-200",
  OLD: "bg-amber-100 text-amber-800 border-amber-200",
  UNKNOWN: "bg-slate-100 text-slate-700 border-slate-200",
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
  const [runCrawler, setRunCrawler] = useState(true)
  const [onlyNew, setOnlyNew] = useState(true)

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
    void loadStatus()
  }, [])

  async function handleRunManual() {
    setRunningManual(true)
    setError(null)
    try {
      const updated = await adminDataCollector.runManual({
        runCrawler,
        site,
        maxPages,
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

        <div className="flex items-center gap-2">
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
      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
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
            </select>
          </label>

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
            Đã lọc ngữ cảnh VN & chuẩn hóa theo schema ScamShield
          </p>
        </div>
      </div>

      {/* Bảng dữ liệu vừa thu thập */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="border-b border-slate-200 px-4 py-3">
          <h2 className="text-sm font-semibold text-slate-900">
            Dữ liệu cộng đồng mới nhất (Top 30 bản ghi)
          </h2>
        </div>

        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
            <thead className="bg-slate-50 text-xs font-semibold uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Loại</th>
                <th className="px-4 py-3">Giá trị</th>
                <th className="px-4 py-3">Phân loại VN</th>
                <th className="px-4 py-3">Độ mới nguồn</th>
                <th className="px-4 py-3">Trạng thái</th>
                <th className="px-4 py-3">Ngày nguồn</th>
                <th className="px-4 py-3">Nguồn / Bài viết</th>
                <th className="px-4 py-3">Tóm tắt bằng chứng</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-slate-500">
                    Đang tải dữ liệu...
                  </td>
                </tr>
              ) : !status?.recentItems?.length ? (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-slate-500">
                    Chưa có dữ liệu sạch. Bấm &quot;Chạy thu thập ngay&quot; để bắt đầu.
                  </td>
                </tr>
              ) : (
                status.recentItems.map((item) => (
                  <tr
                    key={`${item.indicatorType}-${item.normalizedValue}`}
                    className="hover:bg-slate-50"
                  >
                    <td className="px-4 py-3 font-mono text-xs text-slate-600">
                      {item.indicatorType}
                    </td>
                    <td className="px-4 py-3 font-medium text-slate-900">
                      {item.displayValue}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-700">
                      {item.primaryCategory}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-flex rounded-full border px-2 py-0.5 text-xs font-medium ${
                          FRESHNESS_BADGE[item.freshness] ??
                          FRESHNESS_BADGE.UNKNOWN
                        }`}
                      >
                        {item.freshness}
                        {item.ageDays != null ? ` (${item.ageDays}d)` : ""}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-xs font-medium text-slate-700">
                      {item.crawlStatus}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-500">
                      {item.reportedAt ? item.reportedAt.slice(0, 10) : "—"}
                    </td>
                    <td className="px-4 py-3 text-xs">
                      {item.sourceUrls?.[0] ? (
                        <a
                          href={item.sourceUrls[0]}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="font-medium text-sky-600 underline hover:text-sky-800"
                        >
                          {item.sources?.[0] || "Xem bài viết"} ↗
                        </a>
                      ) : (
                        <span className="text-slate-400">—</span>
                      )}
                    </td>
                    <td className="max-w-xs truncate px-4 py-3 text-xs text-slate-600">
                      {item.evidenceSummary}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}
