"use client"

import { useEffect, useState, useMemo, useCallback } from "react"
import { toast } from "react-toastify"
import {
  MagnifyingGlass,
  CheckCircle,
  WarningCircle,
  CircleNotch,
  ArrowsClockwise,
  Flag,
} from "@phosphor-icons/react"
import { cn } from "@/lib/utils"
import {
  moderatorAbuseService,
  type AbuseFlagType,
  type ModeratorAbuseSuspectItem,
  type SuspectPreviousEscalationItem,
} from "@/features/moderator/services/moderator-abuse.service"

interface SuspectView extends ModeratorAbuseSuspectItem {
  id: string
  badge: "CẦN XEM XÉT" | "CHỜ XỬ LÝ" | "ĐÃ XỬ LÝ"
}

const FLAG_TYPE_OPTIONS: { value: AbuseFlagType; label: string }[] = [
  { value: "BULK_REPORTING", label: "Báo cáo hàng loạt (Bulk Reporting)" },
  {
    value: "REPEATED_UNFOUNDED_REPORTING",
    label: "Lặp lại báo cáo vô căn cứ / bị từ chối",
  },
  { value: "OTHER", label: "Hành vi lạm dụng khác" },
]

function formatUserStatusLabel(status?: string | null): string {
  switch (status?.toUpperCase()) {
    case "ACTIVE":
      return "ĐANG HOẠT ĐỘNG"
    case "SUSPENDED":
      return "TẠM KHÓA"
    case "BANNED":
      return "ĐÃ CẤM"
    default:
      return status || "KHÔNG RÕ"
  }
}

const REPORT_PAGE_SIZE = 10

export function ModeratorAbuseWorkspace() {
  const [suspects, setSuspects] = useState<SuspectView[]>([])
  const [selectedId, setSelectedId] = useState<string>("")
  const [search, setSearch] = useState("")
  const [filter, setFilter] = useState<"ALL" | "PENDING" | "ESCALATED">("PENDING")
  const [isLoading, setIsLoading] = useState(true)
  const [isQueueError, setIsQueueError] = useState(false)
  const [queueErrorMessage, setQueueErrorMessage] = useState<string | null>(null)
  const [isRetrying, setIsRetrying] = useState(false)

  // Form state
  const [selectedReportIds, setSelectedReportIds] = useState<number[]>([])
  const [reportPage, setReportPage] = useState(1)
  const [viewingPrevEscalation, setViewingPrevEscalation] =
    useState<SuspectPreviousEscalationItem | null>(null)
  const [flagType, setFlagType] = useState<AbuseFlagType>("BULK_REPORTING")
  const [reason, setReason] = useState("")
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [feedback, setFeedback] = useState<{
    type: "success" | "error"
    message: string
  } | null>(null)

  const loadQueue = useCallback(async () => {
    setIsLoading(true)
    setIsRetrying(true)
    try {
      const items = await moderatorAbuseService.getSuspects({ tab: "ALL" })
      const mapped: SuspectView[] = items.map((item, idx) => {
        const badge: SuspectView["badge"] = item.escalated
          ? "ĐÃ XỬ LÝ"
          : item.rejectedRate >= 50 || item.reports24h >= 3
            ? "CẦN XEM XÉT"
            : "CHỜ XỬ LÝ"
        return {
          ...item,
          id: item.latestEscalationCode || `AB-2026-${String(idx + 1).padStart(4, "0")}`,
          badge,
        }
      })

      setSuspects(mapped)
      if (mapped.length > 0) {
        setSelectedId((curr) => (curr && mapped.some((m) => m.id === curr) ? curr : mapped[0].id))
      } else {
        setSelectedId("")
        setSelectedReportIds([])
      }
      setIsQueueError(false)
      setQueueErrorMessage(null)
    } catch (err) {
      setSuspects([])
      setSelectedId("")
      setSelectedReportIds([])
      setIsQueueError(true)
      setQueueErrorMessage(
        err instanceof Error ? err.message : "Không thể tải danh sách tài khoản nghi ngờ."
      )
    } finally {
      setIsLoading(false)
      setIsRetrying(false)
    }
  }, [])

  useEffect(() => {
    loadQueue()
  }, [loadQueue])

  const pendingCount = suspects.filter((s) => !s.escalated).length
  const escalatedCount = suspects.filter((s) => s.escalated).length

  const filteredSuspects = useMemo(() => {
    return suspects.filter((item) => {
      if (filter === "PENDING" && item.escalated) return false
      if (filter === "ESCALATED" && !item.escalated) return false
      if (!search.trim()) return true
      const q = search.toLowerCase()
      return (
        item.id.toLowerCase().includes(q) ||
        item.userCode.toLowerCase().includes(q) ||
        item.fullName.toLowerCase().includes(q) ||
        item.email.toLowerCase().includes(q)
      )
    })
  }, [suspects, filter, search])

  const selected = useMemo(() => {
    return (
      filteredSuspects.find((s) => s.id === selectedId) ??
      filteredSuspects[0] ??
      null
    )
  }, [filteredSuspects, selectedId])

  useEffect(() => {
    if (selected) {
      setSelectedReportIds(selected.relatedReports.map((r) => r.id))
      setReportPage(1)
      setFlagType(selected.suggestedFlagType || "BULK_REPORTING")
      setReason(
        selected.detectionReason
          ? `${selected.detectionReason}. Đề nghị Quản trị viên kiểm tra lịch sử báo cáo và xem xét xử lý tài khoản.`
          : "Tài khoản có dấu hiệu gửi báo cáo bất thường hoặc trùng lặp nhiều lần; đề nghị Quản trị viên xem xét."
      )
      setFeedback(null)
    }
  }, [selected?.userId])

  const totalReportPages = selected
    ? Math.max(1, Math.ceil(selected.relatedReports.length / REPORT_PAGE_SIZE))
    : 1

  const paginatedReports = useMemo(() => {
    if (!selected) return []
    const start = (reportPage - 1) * REPORT_PAGE_SIZE
    return selected.relatedReports.slice(start, start + REPORT_PAGE_SIZE)
  }, [selected, reportPage])

  const allReportsSelected = Boolean(
    selected &&
      selected.relatedReports.length > 0 &&
      selected.relatedReports.every((r) => selectedReportIds.includes(r.id))
  )

  function toggleAllReports() {
    if (!selected) return
    if (allReportsSelected) {
      setSelectedReportIds([])
    } else {
      setSelectedReportIds(selected.relatedReports.map((r) => r.id))
    }
  }

  function toggleReport(id: number) {
    setSelectedReportIds((current) =>
      current.includes(id) ? current.filter((x) => x !== id) : [...current, id]
    )
  }

  async function handleEscalate() {
    if (!selected) return

    if (isQueueError) {
      const msg =
        "Không thể chuyển hồ sơ khi danh sách hàng đợi đang bị lỗi kết nối. Vui lòng thử lại kết nối máy chủ."
      setFeedback({ type: "error", message: msg })
      toast.error(msg)
      return
    }

    if (selectedReportIds.length === 0) {
      setFeedback({
        type: "error",
        message: "Vui lòng chọn ít nhất một báo cáo làm bằng chứng liên quan.",
      })
      return
    }
    if (reason.trim().length < 20) {
      setFeedback({
        type: "error",
        message: "Lý do chuyển xử lý phải có tối thiểu 20 ký tự.",
      })
      return
    }

    setIsSubmitting(true)
    setFeedback(null)

    try {
      const res = await moderatorAbuseService.createEscalation(selected.userId, {
        flagType,
        reason: reason.trim(),
        evidence: `${selected.detectionReason}. Các báo cáo đối chiếu: ${selectedReportIds
          .map((id) => `RPT-${id}`)
          .join(", ")}`,
        reportIds: selectedReportIds,
      })

      const successMsg = `Đã gắn cờ và chuyển hồ sơ thành công cho Quản trị viên xét duyệt (Mã hồ sơ: ${res.escalationCode})!`
      setFeedback({ type: "success", message: successMsg })
      toast.success(successMsg)

      setSuspects((current) =>
        current.map((item) =>
          item.userId === selected.userId
            ? {
                ...item,
                escalated: true,
                latestEscalationCode: res.escalationCode,
                latestEscalationStatus: "PENDING",
                badge: "ĐÃ XỬ LÝ",
              }
            : item
        )
      )
      setFilter("ESCALATED")
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Đã xảy ra lỗi khi chuyển hồ sơ."
      if (
        msg.includes("đã có hồ sơ đang chờ") ||
        msg.includes("Conflict") ||
        msg.includes("409")
      ) {
        const conflictMsg = "Tài khoản này đã có hồ sơ đang chờ Quản trị viên xét duyệt."
        toast.info(conflictMsg)
        setFeedback({ type: "success", message: conflictMsg })
        setSuspects((current) =>
          current.map((item) =>
            item.userId === selected.userId
              ? { ...item, escalated: true, badge: "ĐÃ XỬ LÝ" }
              : item
          )
        )
        setFilter("ESCALATED")
      } else {
        toast.error(msg)
        setFeedback({ type: "error", message: msg })
      }
    } finally {
      setIsSubmitting(false)
    }
  }

  async function handleDismissSuspect() {
    if (!selected || selected.escalated || isQueueError) return
    setIsSubmitting(true)
    setFeedback(null)
    try {
      await moderatorAbuseService.dismissSuspect(
        selected.userId,
        reason.trim() || undefined
      )
      const successMsg = `Đã bỏ qua nghi vấn lạm dụng cho tài khoản ${selected.fullName}.`
      toast.success(successMsg)
      setFeedback({ type: "success", message: successMsg })
      setReason("")
      setSuspects((current) =>
        current.filter((item) => item.userId !== selected.userId)
      )
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Không thể bỏ qua nghi vấn lạm dụng."
      setFeedback({ type: "error", message: msg })
      toast.error(msg)
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <div
      data-report-workspace
      className="flex flex-1 min-h-0 w-full flex-col overflow-hidden bg-background lg:flex-row"
    >
      {/* Left Panel: Queue */}
      <aside className="flex flex-col w-full shrink-0 border-b border-border bg-card lg:w-80 lg:border-r lg:border-b-0 lg:h-full lg:min-h-0">
        <div className="p-4 pb-3 shrink-0">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="font-heading text-lg font-bold tracking-tight text-foreground">
                Dấu hiệu lạm dụng
              </h2>
              <p className="mt-0.5 text-xs text-muted-foreground">
                {pendingCount} tài khoản cần kiểm tra
              </p>
            </div>
            <button
              type="button"
              onClick={loadQueue}
              disabled={isRetrying}
              title="Làm mới danh sách"
              className="inline-flex size-8 items-center justify-center rounded-lg border border-border bg-background text-muted-foreground hover:bg-muted hover:text-foreground disabled:opacity-50"
            >
              <ArrowsClockwise size={15} className={cn(isRetrying && "animate-spin")} />
            </button>
          </div>

          {/* Search */}
          <div className="relative mt-3.5">
            <MagnifyingGlass
              size={16}
              aria-hidden="true"
              className="pointer-events-none absolute top-2.5 left-3 text-muted-foreground"
            />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Tìm theo mã, tên, email..."
              className="h-9 w-full rounded-lg border border-input bg-background pr-3 pl-9 text-xs text-foreground placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
            />
          </div>

          {/* Filter Tabs */}
          <div className="mt-3 grid grid-cols-3 gap-1 rounded-lg bg-muted p-1 text-center text-xs">
            <button
              type="button"
              onClick={() => setFilter("ALL")}
              className={cn(
                "rounded-md py-1 font-semibold transition-colors",
                filter === "ALL"
                  ? "bg-card text-foreground shadow-xs"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              Tất cả {suspects.length}
            </button>
            <button
              type="button"
              onClick={() => setFilter("PENDING")}
              className={cn(
                "rounded-md py-1 font-semibold transition-colors",
                filter === "PENDING"
                  ? "bg-card text-foreground shadow-xs"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              Chờ xử lý {pendingCount}
            </button>
            <button
              type="button"
              onClick={() => setFilter("ESCALATED")}
              className={cn(
                "rounded-md py-1 font-semibold transition-colors",
                filter === "ESCALATED"
                  ? "bg-card text-foreground shadow-xs"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              Đã chuyển {escalatedCount}
            </button>
          </div>
        </div>

        {/* Queue items */}
        <div className="flex-1 min-h-0 space-y-2 overflow-y-auto px-3 pb-3">
          {isLoading ? (
            <div className="flex flex-col items-center justify-center py-12 text-muted-foreground">
              <CircleNotch size={24} className="animate-spin text-primary" />
              <p className="mt-2 text-xs">Đang phân tích dữ liệu báo cáo...</p>
            </div>
          ) : filteredSuspects.length === 0 ? (
            <p className="rounded-xl border border-dashed border-border p-6 text-center text-xs text-muted-foreground">
              Không tìm thấy tài khoản có dấu hiệu lạm dụng nào.
            </p>
          ) : (
            filteredSuspects.map((item) => {
              const isSelected = item.id === selected?.id
              return (
                <button
                  key={item.userId}
                  type="button"
                  onClick={() => setSelectedId(item.id)}
                  className={cn(
                    "block w-full rounded-xl border p-3.5 text-left transition-all",
                    isSelected
                      ? "border-primary bg-accent/60 shadow-xs"
                      : "border-border bg-card hover:bg-muted/50"
                  )}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[10px] font-semibold text-muted-foreground">
                      {item.id} · {item.userCode}
                    </span>
                    <span
                      className={cn(
                        "rounded-full px-2 py-0.5 text-[9px] font-bold uppercase",
                        item.badge === "CẦN XEM XÉT"
                          ? "bg-amber-100 text-amber-900 dark:bg-amber-950/80 dark:text-amber-300"
                          : item.badge === "CHỜ XỬ LÝ"
                            ? "bg-secondary text-secondary-foreground"
                            : "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/80 dark:text-emerald-300"
                      )}
                    >
                      {item.badge}
                    </span>
                  </div>

                  <h3 className="mt-1.5 font-heading text-sm font-bold text-foreground truncate">
                    {item.fullName}
                  </h3>
                  <p className="mt-0.5 text-[11px] text-muted-foreground line-clamp-2">
                    {item.detectionReason}
                  </p>

                  <div className="mt-2 flex items-center justify-between text-[11px] font-semibold">
                    <span
                      className={cn(
                        item.reports24h >= 3
                          ? "text-destructive"
                          : "text-muted-foreground"
                      )}
                    >
                      {item.reports24h} báo cáo / 24h
                    </span>
                    <span className="text-muted-foreground">
                      Từ chối: {item.rejectedRate}%
                    </span>
                  </div>
                </button>
              )
            })
          )}
        </div>

        <div className="shrink-0 border-t border-border p-3.5 text-[11px] text-muted-foreground">
          Ngưỡng: ≥ 3 báo cáo/24h, ≥ 5 báo cáo/7 ngày, hoặc ≥ 2 bị từ chối (≥ 50% trong 7 ngày).
        </div>
      </aside>

      {/* Center / Right Workspace */}
      <main className="flex-1 min-h-0 overflow-y-auto bg-background p-4 sm:p-6 lg:p-8">
        {isQueueError && (
          <div
            role="alert"
            className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50/90 p-4 text-xs text-rose-900 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-200"
          >
            <div className="flex items-start gap-2.5">
              <WarningCircle size={20} weight="fill" className="text-rose-600 shrink-0 mt-0.5 dark:text-rose-400" />
              <div>
                <p className="font-bold text-rose-950 dark:text-rose-100">
                  Không thể tải danh sách hàng đợi trực tiếp từ máy chủ ({queueErrorMessage || "Lỗi kết nối"})
                </p>
                <p className="mt-0.5 text-rose-800/90 dark:text-rose-300/90">
                  Danh sách hàng đợi đã bị xóa do tải thất bại. Vui lòng bấm thử lại để tải lại dữ liệu từ máy chủ.
                </p>
              </div>
            </div>
            <button
              type="button"
              disabled={isRetrying}
              onClick={loadQueue}
              className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white shadow-xs hover:bg-rose-700 disabled:cursor-not-allowed disabled:opacity-60"
            >
              <ArrowsClockwise size={14} className={cn(isRetrying && "animate-spin")} />
              {isRetrying ? "Đang kết nối lại..." : "Thử lại kết nối"}
            </button>
          </div>
        )}

        {!selected ? (
          <div className="flex h-full min-h-[400px] items-center justify-center rounded-xl border border-dashed border-border bg-card p-8 text-center text-xs text-muted-foreground">
            {filter === "PENDING"
              ? "Hiện không có tài khoản nào vượt ngưỡng nghi ngờ chờ xử lý."
              : "Vui lòng chọn một tài khoản từ danh sách để xem chi tiết và thực hiện chuyển xử lý."}
          </div>
        ) : (
          <div className="mx-auto max-w-5xl space-y-5">
            {/* Breadcrumb */}
            <nav
              aria-label="Breadcrumb"
              className="text-[10px] font-mono tracking-wider text-muted-foreground uppercase"
            >
              KIỂM DUYỆT VIÊN / XỬ LÝ LẠM DỤNG
            </nav>

            {/* Header */}
            <header className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h1 className="font-heading text-xl font-bold tracking-tight text-foreground sm:text-2xl">
                  Hồ sơ nghi ngờ lạm dụng báo cáo
                </h1>
                <p className="mt-1 font-mono text-[11px] text-muted-foreground">
                  {selected.id} · {selected.userCode} · {selected.email}
                </p>
              </div>
              <span
                className={cn(
                  "rounded-full border px-3 py-1 text-[10px] font-bold tracking-wider uppercase",
                  selected.escalated
                    ? "border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300"
                    : "border-amber-300 bg-amber-100 text-amber-900 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-300"
                )}
              >
                {selected.escalated ? "ĐÃ CHUYỂN ADMIN" : "CẦN KIỂM TRA"}
              </span>
            </header>

            {/* Feedback banners */}
            {feedback && (
              <div
                role="alert"
                className={cn(
                  "flex items-center gap-2 rounded-xl border p-3.5 text-xs font-medium",
                  feedback.type === "success"
                    ? "border-emerald-200 bg-emerald-50 text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300"
                    : "border-rose-200 bg-rose-50 text-rose-900 dark:border-rose-800 dark:bg-rose-950/40 dark:text-rose-300"
                )}
              >
                {feedback.type === "success" ? (
                  <CheckCircle size={18} weight="fill" className="text-emerald-600 shrink-0" />
                ) : (
                  <WarningCircle size={18} weight="fill" className="text-rose-600 shrink-0" />
                )}
                <span>{feedback.message}</span>
              </div>
            )}

            {/* Alert detection banner */}
            <div className="rounded-xl border border-amber-300 bg-amber-50/80 p-4 dark:border-amber-900/70 dark:bg-amber-950/30">
              <p className="text-xs font-bold text-amber-950 dark:text-amber-200">
                Lý do hệ thống gắn cảnh báo
              </p>
              <p className="mt-1 text-xs leading-5 text-amber-900/90 dark:text-amber-300/90">
                {selected.detectionReason}
              </p>
            </div>

            {/* 1. TÀI KHOẢN BỊ XEM XÉT */}
            <section className="rounded-xl border border-border bg-card p-5 shadow-2xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-[11px] font-bold tracking-wider text-muted-foreground uppercase">
                  1. TÀI KHOẢN BỊ XEM XÉT
                </h2>
                <span className="rounded-full border border-border bg-secondary px-2.5 py-0.5 text-[10px] font-bold tracking-wide text-secondary-foreground uppercase">
                  {formatUserStatusLabel(selected.userStatus)}
                </span>
              </div>

              <div className="mt-3">
                <h3 className="font-heading text-lg font-bold text-foreground">
                  {selected.fullName}
                </h3>
                <p className="mt-0.5 font-mono text-xs text-muted-foreground">
                  {selected.userCode} · {selected.email}
                </p>
              </div>

              <div className="mt-4 flex flex-wrap gap-x-6 gap-y-2 border-t border-border pt-3 text-xs text-muted-foreground">
                <span>
                  Tham gia:{" "}
                  <strong className="text-foreground">
                    {selected.joinedAt
                      ? new Date(selected.joinedAt).toLocaleDateString("vi-VN")
                      : "—"}
                  </strong>
                </span>
                <span>
                  Điểm uy tín:{" "}
                  <strong className="text-foreground">{selected.reputationPoints ?? 0}</strong>
                </span>
                <span>
                  Tổng báo cáo:{" "}
                  <strong className="text-foreground">{selected.totalReports}</strong>
                </span>
              </div>
            </section>

            {/* 2. TÍN HIỆU HOẠT ĐỘNG */}
            <section className="rounded-xl border border-border bg-card p-5 shadow-2xs">
              <h2 className="text-[11px] font-bold tracking-wider text-muted-foreground uppercase">
                2. TÍN HIỆU HOẠT ĐỘNG
              </h2>

              <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <div className="rounded-lg border border-border/80 bg-muted/40 p-3.5">
                  <span className="text-[10px] font-bold tracking-wide text-muted-foreground uppercase">
                    BÁO CÁO / 24 GIỜ
                  </span>
                  <p className="mt-1.5 font-heading text-3xl font-extrabold text-foreground">
                    {selected.reports24h}
                  </p>
                  <p className="mt-1 text-[11px] text-muted-foreground">
                    Tổng {selected.totalReports} báo cáo
                  </p>
                </div>

                <div className="rounded-lg border border-border/80 bg-muted/40 p-3.5">
                  <span className="text-[10px] font-bold tracking-wide text-muted-foreground uppercase">
                    TỶ LỆ BỊ TỪ CHỐI
                  </span>
                  <p className="mt-1.5 font-heading text-3xl font-extrabold text-destructive">
                    {selected.rejectedRate}%
                  </p>
                  <p className="mt-1 text-[11px] text-muted-foreground">
                    {selected.rejectedReports}/{selected.reports7d ?? selected.totalReports} báo cáo (7 ngày)
                  </p>
                </div>

                <div className="rounded-lg border border-border/80 bg-muted/40 p-3.5">
                  <span className="text-[10px] font-bold tracking-wide text-muted-foreground uppercase">
                    ĐỐI TƯỢNG KHÁC NHAU
                  </span>
                  <p className="mt-1.5 font-heading text-3xl font-extrabold text-foreground">
                    {selected.distinctTargetsCount}
                  </p>
                  <p className="mt-1 text-[11px] text-muted-foreground">
                    {selected.verifiedTargetsCount} đối tượng đã xác minh
                  </p>
                </div>

                <div className="rounded-lg border border-border/80 bg-muted/40 p-3.5">
                  <span className="text-[10px] font-bold tracking-wide text-muted-foreground uppercase">
                    TRẠNG THÁI HỒ SƠ
                  </span>
                  <p className="mt-1.5 font-heading text-lg font-bold text-foreground">
                    {selected.latestEscalationStatus || "CHƯA LẬP"}
                  </p>
                  <p className="mt-1 text-[11px] text-muted-foreground">
                    {selected.latestEscalationCode
                      ? `Mã hồ sơ: ${selected.latestEscalationCode}`
                      : "Chờ kiểm duyệt viên"}
                  </p>
                </div>
              </div>
            </section>

            {/* 2b. LỊCH SỬ HỒ SƠ ĐÃ CHUYỂN TRƯỚC ĐÂY (NẾU CÓ) */}
            {selected.previousEscalations && selected.previousEscalations.length > 0 && (
              <section className="rounded-xl border border-border bg-card p-5 shadow-2xs">
                <h2 className="text-[11px] font-bold tracking-wider text-muted-foreground uppercase">
                  HỒ SƠ ĐÃ CHUYỂN TRƯỚC ĐÂY ({selected.previousEscalations.length})
                </h2>
                <div className="mt-3 space-y-2">
                  {selected.previousEscalations.map((prev) => (
                    <div
                      key={prev.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border/80 bg-muted/30 px-3 py-2.5 text-xs"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setViewingPrevEscalation(prev)}
                            className="font-mono font-bold text-primary hover:underline"
                          >
                            {prev.escalationCode}
                          </button>
                          <span className="rounded-full bg-secondary px-2 py-0.5 text-[10px] font-semibold text-secondary-foreground">
                            {prev.status}
                          </span>
                          <span className="font-mono text-[10px] text-muted-foreground">
                            {new Date(prev.createdAt).toLocaleDateString("vi-VN")}
                          </span>
                        </div>
                        {prev.reason && (
                          <p className="mt-0.5 line-clamp-1 text-[11px] text-muted-foreground">
                            {prev.reason}
                          </p>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => setViewingPrevEscalation(prev)}
                        className="shrink-0 rounded-md border border-border bg-background px-2.5 py-1 text-[11px] font-semibold text-foreground hover:bg-muted"
                      >
                        Xem chi tiết
                      </button>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {/* 3. BÁO CÁO LIÊN QUAN */}
            <section className="rounded-xl border border-border bg-card p-5 shadow-2xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-[11px] font-bold tracking-wider text-muted-foreground uppercase">
                  3. CHỌN BÁO CÁO ĐÍNH KÈM LÀM BẰNG CHỨNG
                </h2>
                <span className="font-mono text-[11px] text-muted-foreground">
                  Đã chọn {selectedReportIds.length}/{selected.relatedReports.length} báo cáo
                </span>
              </div>

              <div className="mt-3 overflow-x-auto">
                <table className="w-full min-w-[540px] border-collapse text-left text-xs">
                  <thead className="border-y border-border text-[10px] tracking-wider text-muted-foreground uppercase">
                    <tr>
                      <th className="w-10 py-2.5 pr-3 font-semibold">
                        <input
                          type="checkbox"
                          checked={allReportsSelected}
                          disabled={selected.escalated || selected.relatedReports.length === 0}
                          onChange={toggleAllReports}
                          title="Chọn / bỏ chọn tất cả báo cáo"
                          aria-label="Chọn tất cả báo cáo"
                          className="block size-4 cursor-pointer rounded border-input accent-primary disabled:cursor-not-allowed"
                        />
                      </th>
                      <th className="w-28 py-2.5 pr-3 font-semibold">MÃ</th>
                      <th className="py-2.5 pr-3 font-semibold">ĐỐI TƯỢNG</th>
                      <th className="py-2.5 font-semibold">TRẠNG THÁI / LÝ DO</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/60">
                    {paginatedReports.map((report) => {
                      const checked = selectedReportIds.includes(report.id)
                      return (
                        <tr key={report.id} className="hover:bg-muted/30">
                          <td className="py-2.5 pr-3">
                            <input
                              type="checkbox"
                              checked={checked}
                              disabled={selected.escalated}
                              onChange={() => toggleReport(report.id)}
                              className="block size-4 cursor-pointer rounded border-input accent-primary disabled:cursor-not-allowed"
                            />
                          </td>
                          <td className="py-2.5 font-mono font-semibold text-foreground">
                            {report.reportCode}
                          </td>
                          <td className="py-2.5 pr-3 text-foreground/90">
                            {report.targetValue}
                          </td>
                          <td className="py-2.5">
                            <span
                              className={cn(
                                "font-medium",
                                report.status === "REJECTED"
                                  ? "text-destructive"
                                  : report.status === "APPROVED"
                                    ? "text-emerald-600 dark:text-emerald-400"
                                    : "text-muted-foreground"
                              )}
                            >
                              {report.status === "REJECTED"
                                ? report.moderationReason
                                  ? `Từ chối: ${report.moderationReason}`
                                  : "Đã từ chối"
                                : report.status === "APPROVED"
                                  ? "Đã xác nhận"
                                  : report.status === "IN_REVIEW"
                                    ? "Đang kiểm duyệt"
                                    : report.status === "MERGED"
                                      ? "Đã gộp trùng"
                                      : report.status === "WITHDRAWN"
                                        ? "Đã rút lại"
                                        : "Đang chờ duyệt"}
                            </span>
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>

              {selected.relatedReports.length > REPORT_PAGE_SIZE && (
                <div className="mt-3 flex items-center justify-between border-t border-border pt-3 text-xs text-muted-foreground">
                  <span>
                    Trang {reportPage}/{totalReportPages} ({selected.relatedReports.length} báo cáo)
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={reportPage <= 1}
                      onClick={() => setReportPage((p) => Math.max(1, p - 1))}
                      className="rounded-md border border-border bg-background px-2.5 py-1 font-semibold text-foreground hover:bg-muted disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      Trước
                    </button>
                    <button
                      type="button"
                      disabled={reportPage >= totalReportPages}
                      onClick={() => setReportPage((p) => Math.min(totalReportPages, p + 1))}
                      className="rounded-md border border-border bg-background px-2.5 py-1 font-semibold text-foreground hover:bg-muted disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      Sau
                    </button>
                  </div>
                </div>
              )}
            </section>

            {/* 4. GẮN CỜ & CHUYỂN QUẢN TRỊ VIÊN */}
            <section className="rounded-xl border border-border bg-card p-5 shadow-2xs">
              <div className="flex items-center gap-2">
                <Flag size={16} weight="fill" className="text-primary" />
                <h2 className="text-[11px] font-bold tracking-wider text-muted-foreground uppercase">
                  4. GẮN CỜ & CHUYỂN QUẢN TRỊ VIÊN XỬ LÝ
                </h2>
              </div>

              <div className="mt-4 space-y-4">
                <div>
                  <label
                    htmlFor="abuse-flag-type"
                    className="block text-xs font-semibold text-foreground"
                  >
                    Phân loại hành vi lạm dụng
                  </label>
                  <select
                    id="abuse-flag-type"
                    value={flagType}
                    disabled={selected.escalated || isSubmitting}
                    onChange={(e) => setFlagType(e.target.value as AbuseFlagType)}
                    className="mt-1.5 h-10 w-full rounded-lg border border-input bg-background px-3 text-xs text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none disabled:opacity-60"
                  >
                    {FLAG_TYPE_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="abuse-reason"
                    className="block text-xs font-semibold text-foreground"
                  >
                    Lý do chuyển Quản trị viên (tối thiểu 20 ký tự)
                  </label>
                  <textarea
                    id="abuse-reason"
                    rows={3}
                    disabled={selected.escalated || isSubmitting}
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                    placeholder="Mô tả chi tiết dấu hiệu lạm dụng để Quản trị viên đối chiếu..."
                    className="mt-1.5 w-full rounded-lg border border-input bg-background p-3 text-xs text-foreground placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none disabled:opacity-60"
                  />
                </div>

                <div className="flex flex-col gap-2.5 sm:flex-row">
                  <button
                    type="button"
                    disabled={
                      isSubmitting ||
                      isQueueError ||
                      reason.trim().length < 20 ||
                      selected.escalated ||
                      selectedReportIds.length === 0
                    }
                    onClick={handleEscalate}
                    className="flex min-h-11 flex-1 items-center justify-center gap-2 rounded-lg bg-primary px-4 text-xs font-bold text-primary-foreground shadow-sm transition-all hover:opacity-95 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {isSubmitting && <CircleNotch size={16} className="animate-spin" />}
                    {isQueueError
                      ? "Mất kết nối máy chủ · Vui lòng thử lại kết nối"
                      : selected.escalated
                        ? `Hồ sơ đã chuyển (${selected.latestEscalationCode || "PENDING"})`
                        : isSubmitting
                          ? "Đang xử lý..."
                          : "Gắn cờ & chuyển Quản trị viên"}
                  </button>
                  {!selected.escalated && (
                    <button
                      type="button"
                      disabled={isSubmitting || isQueueError}
                      onClick={handleDismissSuspect}
                      className="flex min-h-11 items-center justify-center gap-2 rounded-lg border border-border bg-background px-4 text-xs font-semibold text-foreground transition-colors hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      Bỏ qua (Không phải lạm dụng)
                    </button>
                  )}
                </div>
              </div>
            </section>
          </div>
        )}
      </main>
      {/* Modal xem chi tiết hồ sơ lạm dụng trước đây */}
      {viewingPrevEscalation && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
        >
          <div className="w-full max-w-lg rounded-xl border border-border bg-card p-5 shadow-xl space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="font-mono text-sm font-bold text-primary">
                  {viewingPrevEscalation.escalationCode}
                </span>
                <span className="rounded-full bg-secondary px-2.5 py-0.5 text-[10px] font-semibold text-secondary-foreground">
                  {viewingPrevEscalation.status}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setViewingPrevEscalation(null)}
                className="rounded-md border border-border px-2.5 py-1 text-xs font-semibold text-muted-foreground hover:bg-muted hover:text-foreground"
              >
                Đóng
              </button>
            </div>
            <div className="space-y-2 text-xs">
              <p>
                <span className="font-semibold text-muted-foreground">Phân loại: </span>
                <span className="font-mono text-foreground">{viewingPrevEscalation.flagType}</span>
              </p>
              <p>
                <span className="font-semibold text-muted-foreground">Ngày chuyển: </span>
                <span className="text-foreground">
                  {new Date(viewingPrevEscalation.createdAt).toLocaleString("vi-VN")}
                </span>
              </p>
              <div className="rounded-lg border border-border bg-muted/30 p-3">
                <p className="text-[11px] font-semibold text-muted-foreground mb-1">
                  Lý do chuyển xử lý
                </p>
                <p className="leading-relaxed text-foreground">
                  {viewingPrevEscalation.reason || "Không có ghi chú."}
                </p>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
