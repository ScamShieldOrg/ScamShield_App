"use client"

import { useCallback, useEffect, useMemo, useState } from "react"
import {
  ArrowClockwise,
  Brain,
  CaretLeft,
  CaretRight,
  Clock,
  Database,
  PaperPlaneRight,
  Play,
  ShieldCheck,
  SpinnerGap,
} from "@phosphor-icons/react"
import { toast } from "react-toastify"
import {
  adminDataCollector,
  CommunitySignalBatchError,
  type CollectedIndicatorPreview,
  type DataCollectorStatus,
} from "@/features/admin/services/admin-data-collector"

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
  image_ocr: "Ảnh chụp",
}

type SourceFilterKey = "ALL" | "TINNHIEMMANG" | "CHONGLUADAO"
type ClassifiedSource = "TINNHIEMMANG" | "CHONGLUADAO" | "OTHER"

const SITE_LABELS: Record<string, string> = {
  "tinnhiemmang-blacklist": "Tín Nhiệm Mạng (Danh sách cảnh báo)",
  tinnhiemmang: "Tín Nhiệm Mạng (Tin cảnh báo)",
  chongluadao: "Chống Lừa Đảo (chongluadao.vn)",
}

const PAGE_SIZE = 15

// Tạm ẩn nút nạp dữ liệu AI trên giao diện Admin/Moderator (giữ nguyên toàn bộ logic & API).
const SHOW_AI_RAG_SYNC_BUTTON = false

function formatElapsedTime(totalSeconds: number): string {
  const mins = Math.floor(totalSeconds / 60)
  const secs = totalSeconds % 60
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`
}

function getCategoryVietnameseLabel(item: CollectedIndicatorPreview): string {
  if (item.primaryCategoryName?.trim()) {
    return item.primaryCategoryName.trim()
  }
  const code = (item.primaryCategory || "").trim().toUpperCase()
  return CATEGORY_LABELS_VI[code] ?? (code || "Lừa đảo / Spam khác")
}

function classifySourceKey(item: CollectedIndicatorPreview): ClassifiedSource {
  const joined = [
    ...(item.sources ?? []),
    ...(item.sourceUrls ?? []),
  ]
    .join(" ")
    .toLowerCase()
  if (joined.includes("tinnhiemmang")) return "TINNHIEMMANG"
  if (joined.includes("chongluadao")) return "CHONGLUADAO"
  return "OTHER"
}

function getSourceBadge(sourceKey: ClassifiedSource, rawSource?: string) {
  switch (sourceKey) {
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

function getBlacklistStatusBadge(status?: string) {
  switch ((status || "UNVERIFIED").toUpperCase()) {
    case "CONFIRMED":
      return {
        label: "Đã vào Danh sách đen",
        className: "border-red-200 bg-red-50 text-red-700",
      }
    case "QUEUED_REPORT":
      return {
        label: "Chờ kiểm duyệt",
        className: "border-amber-200 bg-amber-50 text-amber-800",
      }
    default:
      return {
        label: "Chưa duyệt",
        className: "border-slate-200 bg-slate-50 text-slate-600",
      }
  }
}

function getRagStatusBadge(status?: string) {
  switch ((status || "NOT_SYNCED").toUpperCase()) {
    case "SYNCED":
      return {
        label: "Đã nạp AI",
        className: "border-emerald-200 bg-emerald-50 text-emerald-700",
      }
    case "FAILED":
      return {
        label: "Lỗi nạp AI",
        className: "border-rose-200 bg-rose-50 text-rose-700",
      }
    default:
      return {
        label: "Chưa nạp AI",
        className: "border-slate-200 bg-slate-50 text-slate-500",
      }
  }
}

export function AdminDataCollectorDashboard() {
  const [status, setStatus] = useState<DataCollectorStatus | null>(null)
  const [loading, setLoading] = useState(true)
  const [runningManual, setRunningManual] = useState(false)
  const [promoting, setPromoting] = useState(false)
  const [syncingRag, setSyncingRag] = useState(false)
  const [selectedSignalIds, setSelectedSignalIds] = useState<number[]>([])
  const [error, setError] = useState<string | null>(null)

  const [site, setSite] = useState("tinnhiemmang-blacklist")
  const [maxPages, setMaxPages] = useState(2)
  const [runCrawler, setRunCrawler] = useState(true)
  const [onlyNew, setOnlyNew] = useState(true)
  const [sourceFilter, setSourceFilter] = useState<SourceFilterKey>("ALL")
  const [currentPage, setCurrentPage] = useState(1)
  const [elapsedSeconds, setElapsedSeconds] = useState(0)
  const [pollError, setPollError] = useState<string | null>(null)
  const [retryingPoll, setRetryingPoll] = useState(false)
  const [overlayDismissed, setOverlayDismissed] = useState(false)

  const isCollecting = runningManual || Boolean(status?.running)

  const handlePolledStatus = useCallback((data: DataCollectorStatus) => {
    setStatus(data)
    setPollError(null)
    if (!data.running) {
      setElapsedSeconds(0)
      setOverlayDismissed(false)
      if (data.lastRunStatus === "FAILED") {
        const message = data.lastMessage || "Thu thập dữ liệu thất bại."
        setError(message)
        toast.error(message)
      } else if (data.lastInsertedCount > 0) {
        setError(null)
        toast.success(
          `Đã thu thập thêm ${data.lastInsertedCount} bản ghi mới (bỏ qua ${data.lastSkippedExistingCount} bản ghi đã có).`
        )
      } else {
        setError(null)
        toast.info(
          `Hoàn tất quét nguồn — không có thêm bản ghi mới (bỏ qua ${data.lastSkippedExistingCount} bản ghi đã có).`
        )
      }
    }
  }, [])

  async function loadStatus() {
    setLoading(true)
    try {
      const data = await adminDataCollector.getStatus()
      setStatus(data)
      setPollError(null)
      if (!data.running) {
        setOverlayDismissed(false)
      }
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

  async function handleRetryPoll() {
    setRetryingPoll(true)
    try {
      const data = await adminDataCollector.getStatus()
      handlePolledStatus(data)
    } catch (cause: unknown) {
      setPollError(
        cause instanceof Error
          ? cause.message
          : "Không thể kiểm tra trạng thái tiến trình thu thập."
      )
    } finally {
      setRetryingPoll(false)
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

  useEffect(() => {
    if (!isCollecting) return
    const timer = window.setInterval(() => {
      setElapsedSeconds((prev) => prev + 1)
    }, 1000)
    return () => {
      window.clearInterval(timer)
    }
  }, [isCollecting])

  useEffect(() => {
    if (!status?.running || runningManual) return
    let active = true
    const poller = window.setInterval(() => {
      adminDataCollector
        .getStatus()
        .then((data) => {
          if (!active) return
          handlePolledStatus(data)
        })
        .catch((cause: unknown) => {
          if (!active) return
          setPollError(
            cause instanceof Error
              ? cause.message
              : "Không thể kiểm tra trạng thái tiến trình thu thập."
          )
        })
    }, 3000)
    return () => {
      active = false
      window.clearInterval(poller)
    }
  }, [status?.running, runningManual, handlePolledStatus])

  async function handleRunManual() {
    setElapsedSeconds(0)
    setOverlayDismissed(false)
    setPollError(null)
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
      setCurrentPage(1)
      if (updated.lastRunStatus === "FAILED") {
        const message = updated.lastMessage || "Thu thập dữ liệu thất bại."
        setError(message)
        toast.error(message)
      } else if (updated.lastInsertedCount > 0) {
        toast.success(
          `Đã thu thập và cập nhật ${updated.lastInsertedCount} bản ghi mới (bỏ qua ${updated.lastSkippedExistingCount} bản ghi đã có).`
        )
      } else {
        toast.info(
          `Hoàn tất kiểm tra nguồn — không có thêm bản ghi mới (bỏ qua ${updated.lastSkippedExistingCount} bản ghi đã có).`
        )
      }
    } catch (cause: unknown) {
      const message =
        cause instanceof Error
          ? cause.message
          : "Thu thập dữ liệu thất bại. Vui lòng thử lại."
      setError(message)
      toast.error(message)
      void loadStatus()
    } finally {
      setRunningManual(false)
      setElapsedSeconds(0)
    }
  }

  const recentItems = useMemo(
    () => status?.recentItems ?? [],
    [status?.recentItems]
  )

  const sourceCounts = useMemo(() => {
    const counts: Record<SourceFilterKey, number> = {
      ALL: recentItems.length,
      TINNHIEMMANG: 0,
      CHONGLUADAO: 0,
    }
    for (const item of recentItems) {
      const key = classifySourceKey(item)
      if (key !== "OTHER") {
        counts[key]++
      }
    }
    return counts
  }, [recentItems])

  const filteredItems = useMemo(() => {
    if (sourceFilter === "ALL") return recentItems
    return recentItems.filter((item) => classifySourceKey(item) === sourceFilter)
  }, [recentItems, sourceFilter])

  const totalPages = Math.max(1, Math.ceil(filteredItems.length / PAGE_SIZE))
  const safePage = Math.min(currentPage, totalPages)
  const paginatedItems = useMemo(() => {
    const start = (safePage - 1) * PAGE_SIZE
    return filteredItems.slice(start, start + PAGE_SIZE)
  }, [filteredItems, safePage])

  const selectableIds = useMemo(
    () =>
      paginatedItems
        .map((item) => item.signalId)
        .filter((id): id is number => typeof id === "number"),
    [paginatedItems]
  )

  const allFilteredSelectableIds = useMemo(
    () =>
      filteredItems
        .map((item) => item.signalId)
        .filter((id): id is number => typeof id === "number"),
    [filteredItems]
  )

  const allSelectableChecked =
    selectableIds.length > 0 &&
    selectableIds.every((id) => selectedSignalIds.includes(id))

  const allFilteredSelected =
    allFilteredSelectableIds.length > 0 &&
    allFilteredSelectableIds.every((id) => selectedSignalIds.includes(id))

  function toggleSelectAll() {
    if (allSelectableChecked) {
      setSelectedSignalIds((prev) =>
        prev.filter((id) => !selectableIds.includes(id))
      )
    } else {
      setSelectedSignalIds((prev) =>
        Array.from(new Set([...prev, ...selectableIds]))
      )
    }
  }

  function toggleSelectAllFiltered() {
    if (allFilteredSelected) {
      setSelectedSignalIds((prev) =>
        prev.filter((id) => !allFilteredSelectableIds.includes(id))
      )
    } else {
      setSelectedSignalIds((prev) =>
        Array.from(new Set([...prev, ...allFilteredSelectableIds]))
      )
    }
  }

  function toggleSelectRow(signalId: number) {
    setSelectedSignalIds((prev) =>
      prev.includes(signalId)
        ? prev.filter((id) => id !== signalId)
        : [...prev, signalId]
    )
  }

  async function handlePromoteSelected() {
    if (selectedSignalIds.length === 0) return
    setPromoting(true)
    setError(null)
    try {
      const res = await adminDataCollector.promoteSignals(selectedSignalIds)
      if (res.succeeded > 0) {
        toast.success(
          `Đã chuyển ${res.succeeded}/${res.totalRequested} bản ghi sang hàng chờ kiểm duyệt.`
        )
      } else {
        toast.info(
          `Không có bản ghi mới nào được chuyển (${res.skipped} bỏ qua, ${res.failed} lỗi).`
        )
      }
      setSelectedSignalIds([])
      await loadStatus()
    } catch (cause: unknown) {
      if (cause instanceof CommunitySignalBatchError) {
        const completedSet = new Set(cause.completedSignalIds)
        setSelectedSignalIds((prev) =>
          prev.filter((id) => !completedSet.has(id))
        )
        const { succeeded, skipped } = cause.partialSummary
        const message = `Đã xử lý một phần (${succeeded} chuyển duyệt, ${skipped} bỏ qua); còn ${cause.remainingSignalIds.length} bản ghi chưa hoàn tất: ${cause.message}`
        await loadStatus()
        setError(message)
        toast.warning(message)
      } else {
        const message =
          cause instanceof Error
            ? cause.message
            : "Không thể đẩy tín hiệu vào hàng chờ kiểm duyệt."
        setError(message)
        toast.error(message)
      }
    } finally {
      setPromoting(false)
    }
  }

  async function handleSyncRagSelected() {
    if (selectedSignalIds.length === 0) return
    setSyncingRag(true)
    setError(null)
    try {
      const res = await adminDataCollector.syncSignalsToRag(selectedSignalIds)
      let operationError: string | null = null
      if (res.succeeded > 0 && res.failed === 0) {
        toast.success(
          `Đã nạp ${res.succeeded} kịch bản (đã che SĐT, STK, email theo mẫu) vào kho dữ liệu AI.`
        )
        setSelectedSignalIds([])
      } else if (res.succeeded > 0) {
        const firstReason = res.items?.find(
          (item) => item.status === "FAILED"
        )?.message
        operationError = firstReason
          ? `Đồng bộ dữ liệu AI: ${res.succeeded} thành công, ${res.failed} thất bại (${firstReason}).`
          : `Đồng bộ dữ liệu AI: ${res.succeeded} thành công, ${res.failed} thất bại.`
        toast.warning(operationError)
        const failedIds = new Set(
          res.items
            ?.filter((item) => item.status === "FAILED")
            .map((item) => item.signalId) ?? []
        )
        setSelectedSignalIds((prev) => prev.filter((id) => failedIds.has(id)))
      } else {
        const firstReason =
          res.items?.find((item) => item.status === "FAILED")?.message ??
          res.items?.[0]?.message
        operationError =
          firstReason ||
          `Đồng bộ dữ liệu AI thất bại (${res.failed}/${res.totalRequested}).`
        toast.error(operationError)
      }
      await loadStatus()
      if (operationError) {
        setError(operationError)
      }
    } catch (cause: unknown) {
      if (cause instanceof CommunitySignalBatchError) {
        const completedSet = new Set(cause.completedSignalIds)
        setSelectedSignalIds((prev) =>
          prev.filter((id) => !completedSet.has(id))
        )
        const { succeeded, failed } = cause.partialSummary
        const message = `Đã đồng bộ một phần (${succeeded} thành công${failed > 0 ? `, ${failed} lỗi` : ""}); còn ${cause.remainingSignalIds.length} bản ghi chưa hoàn tất: ${cause.message}`
        await loadStatus()
        setError(message)
        toast.warning(message)
      } else {
        const message =
          cause instanceof Error
            ? cause.message
            : "Không thể đồng bộ dữ liệu sang AI RAG."
        setError(message)
        toast.error(message)
      }
    } finally {
      setSyncingRag(false)
    }
  }

  const sourceFilterOptions: { key: SourceFilterKey; label: string }[] = [
    { key: "ALL", label: "Tất cả" },
    { key: "TINNHIEMMANG", label: "Tín Nhiệm Mạng" },
    { key: "CHONGLUADAO", label: "Chống Lừa Đảo" },
  ]

  return (
    <div className="mx-auto max-w-6xl space-y-6 p-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            Thu thập Dữ liệu Cộng đồng
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Thu thập dữ liệu tự động định kì hoặc thu thập thủ công để đồng bộ
            dữ liệu lừa đảo mới
          </p>
        </div>

        <div className="flex shrink-0 flex-nowrap items-center gap-2">
          <button
            type="button"
            onClick={() => void loadStatus()}
            disabled={loading || runningManual}
            className="inline-flex shrink-0 items-center gap-2 whitespace-nowrap rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
          >
            <ArrowClockwise className="h-4 w-4" />
            Làm mới
          </button>

          <button
            type="button"
            onClick={() => void handleRunManual()}
            disabled={runningManual || Boolean(status?.running)}
            className="inline-flex shrink-0 items-center gap-2 whitespace-nowrap rounded-lg bg-emerald-600 px-4 py-2 text-sm font-medium text-white shadow-sm hover:bg-emerald-700 disabled:opacity-50"
          >
            <Play className="h-4 w-4" weight="fill" />
            {runningManual || status?.running
              ? "Đang thu thập..."
              : "Chạy thu thập ngay"}
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {/* Cấu hình thu thập thủ công */}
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
                Tín Nhiệm Mạng (Danh sách cảnh báo)
              </option>
              <option value="tinnhiemmang">Tín Nhiệm Mạng (Tin cảnh báo)</option>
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
            Quét mới từ trang nguồn
          </label>

          <label className="flex items-center gap-2 pt-6 text-sm font-medium text-slate-700">
            <input
              type="checkbox"
              checked={onlyNew}
              onChange={(e) => setOnlyNew(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300"
            />
            Chỉ lấy tin mới (bỏ qua tin đã có)
          </label>
        </div>
      </div>

      {/* Thẻ tổng quan thu thập & đồng bộ */}
      <div
        className={`grid grid-cols-1 gap-4 md:grid-cols-2 ${
          SHOW_AI_RAG_SYNC_BUTTON ? "lg:grid-cols-4" : "lg:grid-cols-3"
        }`}
      >
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex items-center gap-2 text-sm font-medium text-slate-500">
            <Clock className="h-4 w-4 text-sky-600" />
            Lịch thu thập tự động
          </div>
          <div className="mt-2 text-base font-semibold text-slate-900">
            {status?.cronEnabled ? "Đang bật" : "Đang tắt"} ·{" "}
            {formatCronToVietnamese(status?.cronExpression)}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex items-center gap-2 text-sm font-medium text-slate-500">
            <ShieldCheck className="h-4 w-4 text-emerald-600" />
            Lần thu thập gần nhất
          </div>
          <div className="mt-2 text-lg font-semibold text-slate-900">
            +{status?.lastInsertedCount ?? 0} mới /{" "}
            {status?.lastSkippedExistingCount ?? 0} đã bỏ qua
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex items-center gap-2 text-sm font-medium text-slate-500">
            <Database className="h-4 w-4 text-violet-600" />
            Tổng dữ liệu cộng đồng
          </div>
          <div className="mt-2 text-lg font-semibold text-slate-900">
            {status?.totalSignalsCount ?? status?.totalCleanedFileRecords ?? 0}{" "}
            bản ghi
          </div>
        </div>

        {SHOW_AI_RAG_SYNC_BUTTON && (
          <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
            <div className="flex items-center gap-2 text-sm font-medium text-slate-500">
              <Brain className="h-4 w-4 text-indigo-600" />
              Dữ liệu hỗ trợ AI
            </div>
            <div className="mt-2 text-lg font-semibold text-slate-900">
              {status?.ragSyncedCount ?? 0} / {status?.totalSignalsCount ?? 0}{" "}
              bản ghi
            </div>
          </div>
        )}
      </div>

      {/* Bảng dữ liệu vừa thu thập */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-col gap-3 border-b border-slate-200 px-4 py-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="min-w-0">
            <h2 className="text-sm font-semibold text-slate-900">
              Dữ liệu cộng đồng mới nhất ({filteredItems.length} bản ghi)
            </h2>
            <p className="text-xs text-slate-500">
              {SHOW_AI_RAG_SYNC_BUTTON
                ? "Chọn bản ghi để chuyển sang hàng chờ kiểm duyệt Danh sách đen hoặc bổ sung vào kho dữ liệu hỗ trợ AI."
                : "Chọn bản ghi để chuyển sang hàng chờ kiểm duyệt Danh sách đen."}
            </p>
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-1.5">
            {allFilteredSelectableIds.length > 0 && (
              <button
                type="button"
                onClick={toggleSelectAllFiltered}
                disabled={promoting || syncingRag}
                className={`inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full border px-2.5 py-1 text-xs font-medium transition-colors disabled:opacity-50 ${
                  allFilteredSelected
                    ? "border-indigo-600 bg-indigo-600 text-white hover:bg-indigo-700 dark:border-indigo-500 dark:bg-indigo-500 dark:hover:bg-indigo-400"
                    : "border-indigo-200 bg-indigo-50 text-indigo-700 hover:bg-indigo-100 dark:border-indigo-800 dark:bg-indigo-950/60 dark:text-indigo-300 dark:hover:bg-indigo-900/60"
                }`}
              >
                {allFilteredSelected
                  ? `Bỏ chọn tất cả (${allFilteredSelectableIds.length})`
                  : `Chọn tất cả (${allFilteredSelectableIds.length})`}
              </button>
            )}
            {sourceFilterOptions.map((opt) => {
              const active = sourceFilter === opt.key
              return (
                <button
                  key={opt.key}
                  type="button"
                  onClick={() => {
                    setSourceFilter(opt.key)
                    setCurrentPage(1)
                  }}
                  className={`inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full border px-2.5 py-1 text-xs font-medium transition-colors ${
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

        {selectedSignalIds.length > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-indigo-200 bg-indigo-50/70 px-4 py-2.5">
            <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-indigo-950">
              <span>Đã chọn {selectedSignalIds.length} bản ghi</span>
              {!allFilteredSelected && allFilteredSelectableIds.length > selectedSignalIds.length && (
                <button
                  type="button"
                  onClick={toggleSelectAllFiltered}
                  className="text-indigo-700 underline hover:text-indigo-900 dark:text-indigo-300 dark:hover:text-indigo-200"
                >
                  Chọn tất cả {allFilteredSelectableIds.length} bản ghi
                </button>
              )}
              <button
                type="button"
                onClick={() => setSelectedSignalIds([])}
                className="text-indigo-700 underline hover:text-indigo-900"
              >
                Bỏ chọn
              </button>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => void handlePromoteSelected()}
                disabled={promoting || syncingRag}
                className="inline-flex items-center gap-1.5 rounded-lg border border-amber-300 bg-amber-50 px-3 py-1.5 text-xs font-medium text-amber-900 hover:bg-amber-100 disabled:opacity-50"
              >
                <PaperPlaneRight className="h-3.5 w-3.5" />
                {promoting
                  ? "Đang chuyển duyệt..."
                  : "Chuyển sang hàng chờ kiểm duyệt"}
              </button>
              {SHOW_AI_RAG_SYNC_BUTTON && (
                <button
                  type="button"
                  onClick={() => void handleSyncRagSelected()}
                  disabled={promoting || syncingRag}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white shadow-sm hover:bg-indigo-700 disabled:opacity-50"
                >
                  <Brain className="h-3.5 w-3.5" />
                  {syncingRag
                    ? "Đang nạp dữ liệu AI..."
                    : "Nạp vào kho dữ liệu AI"}
                </button>
              )}
            </div>
          </div>
        )}

        <div>
          <table className="w-full table-fixed divide-y divide-slate-200 text-left text-sm">
            <thead className="bg-slate-50 text-xs font-semibold uppercase text-slate-500">
              <tr>
                <th className="w-10 px-3 py-3 text-center">
                  <input
                    type="checkbox"
                    aria-label="Chọn tất cả tín hiệu"
                    checked={allSelectableChecked}
                    disabled={selectableIds.length === 0}
                    onChange={toggleSelectAll}
                    className="h-4 w-4 rounded border-slate-300"
                  />
                </th>
                <th className="w-[21%] px-3 py-3">Giá trị</th>
                <th className="w-[15%] px-3 py-3">Phân loại</th>
                <th className="w-24 px-3 py-3">Ngày đăng tin</th>
                <th className="w-[16%] px-3 py-3">Nguồn / Bài viết</th>
                <th className="w-[15%] px-3 py-3">Đồng bộ</th>
                <th className="px-3 py-3">Tóm tắt bằng chứng</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-slate-500">
                    Đang tải dữ liệu...
                  </td>
                </tr>
              ) : filteredItems.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-slate-500">
                    {sourceFilter === "ALL"
                      ? 'Chưa có dữ liệu. Bấm "Chạy thu thập ngay" để bắt đầu.'
                      : "Chưa có bản ghi nào thuộc nguồn đã chọn."}
                  </td>
                </tr>
              ) : (
                paginatedItems.map((item) => {
                  const sourceKey = classifySourceKey(item)
                  const badge = getSourceBadge(sourceKey, item.sources?.[0])
                  const blBadge = getBlacklistStatusBadge(item.blacklistStatus)
                  const ragBadge = getRagStatusBadge(item.ragSyncStatus)
                  const extractedTags = (item.extractedFrom ?? [])
                    .map((origin) => EXTRACTED_FROM_LABELS[origin])
                    .filter(Boolean)
                  const isSelectable = typeof item.signalId === "number"
                  const isChecked =
                    isSelectable && selectedSignalIds.includes(item.signalId!)

                  return (
                    <tr
                      key={`${item.signalId ?? "file"}-${item.indicatorType}-${item.normalizedValue}`}
                      className={`align-top hover:bg-slate-50 ${
                        isChecked ? "bg-indigo-50/40" : ""
                      }`}
                    >
                      <td className="px-3 py-3 text-center">
                        <input
                          type="checkbox"
                          aria-label={`Chọn ${item.displayValue}`}
                          checked={isChecked}
                          disabled={!isSelectable}
                          title={
                            isSelectable
                              ? "Chọn tín hiệu để đồng bộ"
                              : 'Bấm "Chạy thu thập ngay" để lưu bản ghi vào cơ sở dữ liệu trước khi chọn'
                          }
                          onChange={() =>
                            isSelectable && toggleSelectRow(item.signalId!)
                          }
                          className="h-4 w-4 rounded border-slate-300 disabled:opacity-40"
                        />
                      </td>
                      <td className="px-3 py-3">
                        <span className="mb-1 inline-block rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-slate-600">
                          {item.indicatorType}
                        </span>
                        <div className="font-medium break-all text-slate-900">
                          {item.displayValue}
                        </div>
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
                      <td className="px-3 py-3 text-xs">
                        <div className="flex flex-col items-start gap-1">
                          <span
                            className={`inline-flex rounded-full border px-2 py-0.5 text-[10px] font-medium ${blBadge.className}`}
                          >
                            {blBadge.label}
                          </span>
                          {SHOW_AI_RAG_SYNC_BUTTON && (
                            <span
                              className={`inline-flex rounded-full border px-2 py-0.5 text-[10px] font-medium ${ragBadge.className}`}
                            >
                              {ragBadge.label}
                            </span>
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

        {!loading && filteredItems.length > PAGE_SIZE && (
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 bg-slate-50/60 px-4 py-2.5 text-xs text-slate-600">
            <span>
              Hiển thị{" "}
              <strong className="text-slate-900">
                {(safePage - 1) * PAGE_SIZE + 1}–
                {Math.min(safePage * PAGE_SIZE, filteredItems.length)}
              </strong>{" "}
              / <strong className="text-slate-900">{filteredItems.length}</strong>{" "}
              bản ghi
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                disabled={safePage <= 1}
                className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1 font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40"
              >
                <CaretLeft className="h-3.5 w-3.5" />
                Trước
              </button>
              <span className="font-medium text-slate-800">
                Trang {safePage} / {totalPages}
              </span>
              <button
                type="button"
                onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                disabled={safePage >= totalPages}
                className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1 font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40"
              >
                Sau
                <CaretRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        )}
      </div>

      {isCollecting && !overlayDismissed && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="collector-loading-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 p-4 backdrop-blur-xs"
        >
          <div className="w-full max-w-md space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-xl">
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
                <SpinnerGap className="h-5 w-5 animate-spin" weight="bold" />
              </div>
              <div className="min-w-0">
                <h3
                  id="collector-loading-title"
                  className="text-base font-semibold text-slate-900"
                >
                  Đang thu thập dữ liệu cộng đồng...
                </h3>
                <p className="mt-0.5 text-xs text-slate-600">
                  Nguồn đang quét:{" "}
                  <span className="font-medium text-slate-900">
                    {SITE_LABELS[site] ?? site}
                  </span>
                </p>
              </div>
            </div>

            {pollError && (
              <div
                role="alert"
                className="space-y-2.5 rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800"
              >
                <p className="font-medium">
                  Không thể kiểm tra trạng thái thu thập: {pollError}
                </p>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void handleRetryPoll()}
                    disabled={retryingPoll}
                    className="inline-flex items-center gap-1.5 rounded-md bg-rose-700 px-3 py-1.5 font-medium text-white hover:bg-rose-800 disabled:opacity-50"
                  >
                    {retryingPoll ? "Đang thử lại..." : "Thử lại"}
                  </button>
                  <button
                    type="button"
                    onClick={() => setOverlayDismissed(true)}
                    className="inline-flex items-center gap-1.5 rounded-md border border-rose-300 bg-white px-3 py-1.5 font-medium text-rose-800 hover:bg-rose-100"
                  >
                    Đóng hộp thoại
                  </button>
                </div>
              </div>
            )}

            <div className="space-y-2">
              <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                <div
                  className="h-full rounded-full bg-emerald-600 transition-all duration-500"
                  style={{
                    width: `${Math.min(92, Math.max(12, Math.round((elapsedSeconds / 60) * 100)))}%`,
                  }}
                />
              </div>
              <div className="flex items-center justify-between text-xs text-slate-500">
                <span>
                  Thời gian đã chờ:{" "}
                  <strong className="font-mono text-slate-800">
                    {formatElapsedTime(elapsedSeconds)}
                  </strong>
                </span>
                <span>Ước tính: 15–90 giây</span>
              </div>
            </div>

            <ul className="space-y-1.5 rounded-lg border border-slate-100 bg-slate-50 p-3 text-xs text-slate-600">
              <li className="flex items-center gap-2">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                <span>
                  {runCrawler
                    ? "Đang truy cập trang nguồn và trích xuất danh sách cảnh báo"
                    : "Đang đọc bộ dữ liệu đã thu thập gần nhất"}
                </span>
              </li>
              <li className="flex items-center gap-2">
                <span className="h-1.5 w-1.5 rounded-full bg-sky-500" />
                <span>
                  Lọc trùng lặp, kiểm tra Danh sách trắng và chuẩn hóa phân loại
                </span>
              </li>
              <li className="flex items-center gap-2">
                <span className="h-1.5 w-1.5 rounded-full bg-indigo-500" />
                <span>
                  Tự động đóng và cập nhật bảng ngay khi hoàn tất (kể cả khi
                  không có thêm bản ghi mới)
                </span>
              </li>
            </ul>
          </div>
        </div>
      )}
    </div>
  )
}
