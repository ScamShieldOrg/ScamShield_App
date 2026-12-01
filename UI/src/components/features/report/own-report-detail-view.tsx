"use client"

import {
  reportStatusDotClasses,
  reportStatusLabels,
} from "@/features/report/utils/report-status"
import { formatReportHotline } from "@/features/report/utils/report-phone"
import { formatReportPhoneDisplay } from "./report-helpers"

import { useCallback, useEffect, useRef, useState } from "react"
import Link from "next/link"
import { MotionConfig } from "motion/react"
import { toast } from "react-toastify"
import {
  ArrowLeft,
  ArrowSquareOut,
  ArrowUUpLeft,
  ArrowsClockwise,
  Bank,
  CalendarBlank,
  CaretDown,
  Check,
  CircleNotch,
  Clock,
  ClipboardText,
  FileText,
  Globe,
  Info,
  MapPin,
  Paperclip,
  PencilSimple,
  Phone,
  ShieldCheck,
} from "@phosphor-icons/react"
import { cn } from "@/lib/utils"
import { ScamErrorCallout } from "@/components/features/check/scam-error-callout"
import { useScamCheckTheme } from "@/components/features/check/scam-check-theme"
import { ExpandableIconButton } from "@/components/shared/expandable-icon-action"
import {
  getOwnReport,
  getReportCategories,
  updateOwnReport,
  withdrawOwnReport,
  uploadOwnReportEvidence,
  ReportActionError,
} from "@/features/report/services/report.service"
import type {
  OwnReportDetail,
  OwnReportEvidence,
  ScamCategoryItem,
} from "@/features/report/types/report.types"
import { dashboardService } from "@/features/dashboard/services/dashboard.service"
import type { DashboardRegionOption } from "@/features/dashboard/types/dashboard.types"
import { useReportAttachments } from "@/features/report/hooks/use-report-attachments"
import { ReportFileUpload } from "./report-file-upload"
import { ReportAttachmentPrivacyNotice } from "./report-privacy-notice"
import { EvidenceImageEditor } from "./evidence-image-editor"

const statusNames: Record<string, string> = {
  PENDING: "Đang chờ duyệt",
  IN_REVIEW: "Đang kiểm duyệt",
  APPROVED: "Đã chấp nhận",
  REJECTED: "Bị từ chối",
  WITHDRAWN: "Đã thu hồi",
}
const bannerStatusClasses: Record<string, string> = {
  PENDING: "border-amber-300 bg-amber-100 text-amber-950",
  IN_REVIEW: "border-sky-300 bg-sky-100 text-sky-950",
  APPROVED: "border-emerald-300 bg-emerald-100 text-emerald-950",
  REJECTED: "border-rose-300 bg-rose-100 text-rose-950",
  WITHDRAWN: "border-slate-300 bg-slate-100 text-slate-900",
}
const buttonClass =
  "inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:cursor-not-allowed disabled:opacity-50 motion-reduce:transition-none"
const secondaryButton = cn(
  buttonClass,
  "border border-black/10 bg-card text-foreground hover:bg-muted dark:border-white/10"
)
const dangerButton = cn(
  buttonClass,
  "border border-destructive/30 bg-destructive/5 text-destructive hover:border-destructive/60 hover:bg-destructive/10"
)
const cardClass =
  "min-w-0 rounded-2xl border border-border bg-card p-4 shadow-xs sm:p-6"
const sectionHeadingClass =
  "flex items-center gap-2.5 font-heading text-lg leading-tight font-bold"
const sectionIconClass =
  "grid size-9 shrink-0 place-items-center rounded-lg bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-200"
function displayTarget(value: string, type: string) {
  if (type !== "PHONE") return value
  const hotline = formatReportHotline(value)
  if (hotline !== value) return hotline
  const compact = value.replace(/[\s().-]/g, "")
  return /^0\d{9}$/.test(compact)
    ? `${compact.slice(0, 4)} ${compact.slice(4, 7)} ${compact.slice(7)}`
    : value
}
const fieldClass =
  "min-h-11 w-full rounded-lg border border-input bg-background px-3 py-2.5 text-base text-foreground transition-colors hover:border-ring/50 focus:border-ring focus:outline-none focus:ring-2 focus:ring-ring/25 disabled:opacity-60 motion-reduce:transition-none dark:bg-muted/20 sm:text-sm"
function safeUrl(value: string | null | undefined) {
  if (!value) return undefined
  try {
    const url = new URL(value)
    return ["https:", "http:"].includes(url.protocol) ? url.href : undefined
  } catch {
    return undefined
  }
}

function formatDateTime(value: string) {
  return new Date(value).toLocaleString("vi-VN")
}

function FramedSelect({
  label,
  value,
  initialValue,
  options,
  onChange,
  disabled,
}: {
  label: string
  value: string
  initialValue: string
  options: Array<{ value: string; label: string }>
  onChange: (value: string) => void
  disabled?: boolean
}) {
  const [open, setOpen] = useState(false)
  const containerRef = useRef<HTMLDivElement>(null)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const selectedLabel =
    options.find((option) => option.value === value)?.label ??
    options[0]?.label ??
    ""

  useEffect(() => {
    if (!open) return
    function handlePointerDown(event: MouseEvent) {
      if (!containerRef.current?.contains(event.target as Node)) {
        setOpen(false)
      }
    }
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setOpen(false)
        triggerRef.current?.focus()
      }
    }
    document.addEventListener("mousedown", handlePointerDown)
    document.addEventListener("keydown", handleKeyDown)
    return () => {
      document.removeEventListener("mousedown", handlePointerDown)
      document.removeEventListener("keydown", handleKeyDown)
    }
  }, [open])

  return (
    <div ref={containerRef} className="relative space-y-2">
      <span className="block text-sm font-semibold">{label}</span>
      <button
        ref={triggerRef}
        type="button"
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={`${label}: ${selectedLabel}`}
        onClick={() => setOpen((current) => !current)}
        className={cn(
          fieldClass,
          "flex cursor-pointer items-center justify-between gap-2 text-left"
        )}
      >
        <span className="min-w-0 truncate">{selectedLabel}</span>
        <CaretDown
          size={16}
          aria-hidden="true"
          className={cn(
            "shrink-0 text-muted-foreground transition-transform duration-150 motion-reduce:transition-none",
            open && "rotate-180"
          )}
        />
      </button>
      {open && (
        <div
          role="listbox"
          aria-label={label}
          className="absolute z-30 mt-1.5 max-h-72 w-full space-y-2 overflow-y-auto rounded-xl border border-border bg-card p-2.5 shadow-lg"
        >
          {options.map((option) => {
            const isSelected = option.value === value
            const isInitial = option.value === initialValue
            if (isInitial) {
              return (
                <button
                  key={option.value}
                  type="button"
                  role="option"
                  aria-selected={isSelected}
                  onClick={() => {
                    onChange(option.value)
                    setOpen(false)
                    triggerRef.current?.focus()
                  }}
                  className={cn(
                    "relative mt-1.5 flex w-full cursor-pointer items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 text-left text-sm transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
                    isSelected
                      ? "border-[1.8px] border-sky-600 bg-sky-50 font-bold text-sky-800 dark:border-sky-400 dark:bg-sky-950/60 dark:text-sky-200"
                      : "border-sky-600 bg-background font-semibold text-foreground hover:bg-sky-50/50 dark:border-sky-400 dark:hover:bg-sky-950/30"
                  )}
                >
                  <span className="absolute -top-2.5 left-3 rounded-sm bg-card px-1.5 text-[11px] font-bold text-sky-700 dark:text-sky-300">
                    Đã chọn
                  </span>
                  <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">
                    {option.label}
                  </span>
                  {isSelected && (
                    <Check
                      size={16}
                      weight="bold"
                      aria-hidden="true"
                      className="shrink-0 text-sky-700 dark:text-sky-300"
                    />
                  )}
                </button>
              )
            }
            return (
              <button
                key={option.value}
                type="button"
                role="option"
                aria-selected={isSelected}
                onClick={() => {
                  onChange(option.value)
                  setOpen(false)
                  triggerRef.current?.focus()
                }}
                className={cn(
                  "flex w-full cursor-pointer items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 text-left text-sm transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
                  isSelected
                    ? "border-[1.8px] border-sky-600 bg-sky-50 font-bold text-sky-800 dark:border-sky-400 dark:bg-sky-950/60 dark:text-sky-200"
                    : "border-border bg-background font-medium text-foreground hover:border-ring/50 hover:bg-muted/50"
                )}
              >
                <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">
                  {option.label}
                </span>
                {isSelected && (
                  <Check
                    size={16}
                    weight="bold"
                    aria-hidden="true"
                    className="shrink-0 text-sky-700 dark:text-sky-300"
                  />
                )}
              </button>
            )
          })}
        </div>
      )}
    </div>
  )
}

function EvidenceThumbnail({
  item,
  src,
}: {
  item: OwnReportEvidence
  src?: string
}) {
  const [failed, setFailed] = useState(false)
  const url = src ?? safeUrl(item.readUrl)
  const isImage = ["JPG", "JPEG", "PNG", "IMAGE/JPEG", "IMAGE/PNG"].includes(
    item.evidenceType.toUpperCase()
  )
  return (
    <span className="flex size-14 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-border bg-muted text-muted-foreground">
      {isImage && url && !failed ? (
        // Original evidence URLs may be signed; load directly without an optimization proxy.
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={url}
          alt=""
          width={64}
          height={64}
          loading="lazy"
          decoding="async"
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
          className="size-full object-contain transition-transform group-hover:scale-105 motion-reduce:transform-none"
        />
      ) : (
        <FileText size={25} aria-hidden="true" />
      )}
    </span>
  )
}

const MODERATION_ACTION_META: Record<string, { label: string; dot: string }> = {
  APPROVE: {
    label: "Đã chấp nhận",
    dot: "bg-emerald-500 dark:bg-emerald-400",
  },
  REJECT: {
    label: "Từ chối",
    dot: "bg-rose-500 dark:bg-rose-400",
  },
  IN_REVIEW: {
    label: "Bắt đầu kiểm duyệt",
    dot: "bg-sky-500 dark:bg-sky-400",
  },
}

export function OwnReportDetailView({
  reportId,
  initialEdit = false,
}: {
  reportId: string
  initialEdit?: boolean
}) {
  const { theme } = useScamCheckTheme()
  const themedCardClass = cn(cardClass, theme.surfaceCard)
  const themedPrimaryButton = cn(buttonClass, "rounded-full", theme.ctaButton)
  const themedSecondaryButton = cn(buttonClass, "rounded-full border", theme.secondaryButton)
  const id = Number(reportId.replace(/^#?RPT-/i, ""))
  const validId = Number.isSafeInteger(id) && id > 0

  const [report, setReport] = useState<OwnReportDetail | null>(null)
  const [categories, setCategories] = useState<ScamCategoryItem[]>([])
  const [regions, setRegions] = useState<DashboardRegionOption[]>([])
  const [loading, setLoading] = useState(validId)
  const [error, setError] = useState(validId ? "" : "Mã báo cáo không hợp lệ.")
  const [editing, setEditing] = useState(false)
  const [busy, setBusy] = useState(false)
  const [copied, setCopied] = useState(false)
  const [description, setDescription] = useState("")
  const [categoryId, setCategoryId] = useState("")
  const [region, setRegion] = useState("")
  const [evidence, setEvidence] = useState<OwnReportEvidence[]>([])
  const [evidenceChanged, setEvidenceChanged] = useState(false)
  const [restores, setRestores] = useState(new Set<OwnReportEvidence>())
  const [redactions, setRedactions] = useState(
    new Map<OwnReportEvidence, { file: File; url: string }>()
  )
  const [redactingEvidence, setRedactingEvidence] = useState<OwnReportEvidence | null>(null)
  const redactionsRef = useRef(redactions)
  useEffect(() => {
    redactionsRef.current = redactions
  }, [redactions])
  useEffect(() => {
    return () => {
      redactionsRef.current.forEach(({ url }) => URL.revokeObjectURL(url))
    }
  }, [])
  function setRedaction(item: OwnReportEvidence, file: File) {
    const previous = redactions.get(item)
    if (previous) URL.revokeObjectURL(previous.url)
    const next = new Map(redactions)
    next.set(item, { file, url: URL.createObjectURL(file) })
    setRedactions(next)
  }
  function removeRedaction(item: OwnReportEvidence) {
    const previous = redactions.get(item)
    if (!previous) return
    URL.revokeObjectURL(previous.url)
    const next = new Map(redactions)
    next.delete(item)
    setRedactions(next)
  }
  function clearRedactions() {
    redactions.forEach(({ url }) => URL.revokeObjectURL(url))
    setRedactions(new Map())
  }
  const redactionEntry = redactingEvidence ? redactions.get(redactingEvidence) : undefined
  const attachmentUpload = useReportAttachments()
  const files = attachmentUpload.attachments.map(item => item.file)
  const confirmDialog = useRef<HTMLDialogElement>(null)
  const discardEditDialog = useRef<HTMLDialogElement>(null)
  const saveConfirmDialog = useRef<HTMLDialogElement>(null)
  const load = useCallback(async () => {
    if (!Number.isSafeInteger(id) || id <= 0) {
      setError("Mã báo cáo không hợp lệ.")
      setLoading(false)
      return
    }
    setLoading(true)
    setError("")
    try {
      setReport(await getOwnReport(id))
    } catch (e) {
      setError(e instanceof Error ? e.message : "Không thể tải báo cáo.")
    } finally {
      setLoading(false)
    }
  }, [id])

  useEffect(() => {
    if (!validId) return
    let active = true
    void getOwnReport(id)
      .then((data) => {
        if (active) {
          setReport(data)
          if (initialEdit && data.status === "PENDING") {
            setDescription(data.description ?? "")
            setCategoryId(data.categoryId?.toString() ?? "")
            setRegion(data.regionCode ?? "")
            setEvidence(data.evidences)
            setEditing(true)
          }
        }
      })
      .catch((e) => {
        if (active) {
          setError(e instanceof Error ? e.message : "Không thể tải báo cáo.")
        }
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    void getReportCategories().then((data) => {
      if (active) setCategories(data)
    })
    void dashboardService
      .getFilters()
      .then((data) => {
        if (active) setRegions(data.regions)
      })
      .catch(() => { })
    return () => {
      active = false
    }
  }, [id, validId, initialEdit])

  const editable = report?.status === "PENDING"

  function startEdit() {
    if (!report) return
    setDescription(report.description ?? "")
    setCategoryId(report.categoryId?.toString() ?? "")
    setRegion(report.regionCode ?? "")
    setEvidence(report.evidences)
    setEvidenceChanged(false)
    clearRedactions()
    setRestores(new Set())
    setRedactingEvidence(null)
    attachmentUpload.clear()
    setEditing(true)
  }

  async function handleCopyTarget() {
    if (!report) return
    try {
      await navigator.clipboard.writeText(report.targetValue)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      toast.error("Không thể sao chép nội dung.")
    }
  }

  function validateBeforeSave() {
    if (!description.trim()) {
      toast.error("Vui lòng nhập mô tả.")
      return false
    }
    if (attachmentUpload.editingId || redactingEvidence) {
      toast.info("Hãy xác nhận hoặc hủy phần chỉnh sửa ảnh đang mở.", { toastId: "report-evidence-editor-open" })
      return false
    }
    if (evidence.length + files.length > 20) {
      toast.error("Tối đa 20 bằng chứng.")
      return false
    }
    if (
      (evidenceChanged || files.length > 0 || redactions.size > 0 || restores.size > 0) &&
      evidence.some(
        (item) =>
          !safeUrl(item.fileUrl) ||
          !["JPG", "PNG", "PDF"].includes(item.evidenceType)
      )
    ) {
      toast.error(
        "Có minh chứng không hợp lệ. Vui lòng bỏ tệp đó và tải lại ảnh JPG, PNG hoặc PDF trước khi lưu."
      )
      return false
    }
    return true
  }

  function requestSave(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!validateBeforeSave()) return
    saveConfirmDialog.current?.showModal()
  }

  async function save() {
    if (!validateBeforeSave()) {
      saveConfirmDialog.current?.close()
      return
    }
    setBusy(true)
    try {
      const [updatedEvidence, uploaded] = await Promise.all([
        Promise.all(evidence.map(async (item): Promise<OwnReportEvidence> => {
          const entry = redactions.get(item)
          if (!entry || restores.has(item)) return item
          const [replacement] = await uploadOwnReportEvidence([entry.file])
          return { ...replacement, id: item.id }
        })),
        files.length ? uploadOwnReportEvidence(files) : [],
      ])
      const replacement =
        evidenceChanged || files.length > 0 || redactions.size > 0 || restores.size > 0
          ? [
            ...updatedEvidence.map((item) => ({
              evidenceId: item.id,
              restoreOriginal: restores.has(item),
              fileUrl: item.fileUrl ?? "",
              fileName: item.fileName,
              fileHash: item.fileHash,
              evidenceType: item.evidenceType,
            })),
            ...uploaded,
          ]
          : undefined
      if (replacement?.some((item) => !safeUrl(item.fileUrl))) {
        throw new Error(
          "Có bằng chứng không có đường dẫn hợp lệ. Hãy bỏ bằng chứng đó hoặc hủy chỉnh sửa."
        )
      }
      const updated = await updateOwnReport(id, {
        description: description.trim(),
        categoryId: categoryId ? Number(categoryId) : null,
        regionCode: region || null,
        evidences: replacement,
      })
      saveConfirmDialog.current?.close()
      setReport(updated)
      clearRedactions()
      setRestores(new Set())
      setEditing(false)
      toast.success("Đã cập nhật báo cáo.")
    } catch (e) {
      saveConfirmDialog.current?.close()
      toast.error(e instanceof Error ? e.message : "Không thể cập nhật.")
      if (e instanceof ReportActionError && e.status === 409) {
        setEditing(false)
        await load()
      }
    } finally {
      setBusy(false)
    }
  }

  async function withdraw() {
    setBusy(true)
    try {
      await withdrawOwnReport(id)
      confirmDialog.current?.close()
      setEditing(false)
      toast.success("Đã thu hồi báo cáo.")
      await load()
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Không thể thu hồi.")
      if (e instanceof ReportActionError && e.status === 409) {
        confirmDialog.current?.close()
        await load()
      }
    } finally {
      setBusy(false)
    }
  }

  return (
    <MotionConfig reducedMotion="user">
      <div className="mx-auto max-w-5xl space-y-6 font-sans antialiased">
        <Link
          href="/user/reports"
          className={cn(
            "group inline-flex min-h-9 items-center gap-2 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-[background-color,border-color,color] duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
            theme.secondaryButton
          )}
        >
          <ArrowLeft
            aria-hidden="true"
            size={15}
            weight="bold"
            className="transition-transform group-hover:-translate-x-0.5 motion-reduce:transform-none"
          />
          <span>Quay lại</span>
        </Link>

        {loading ? (
          <div
            role="status"
            className="flex items-center justify-center gap-2.5 py-16 text-sm text-muted-foreground"
          >
            <CircleNotch
              aria-hidden="true"
              size={18}
              className="animate-spin"
            />
            <span>Đang tải báo cáo…</span>
          </div>
        ) : error ? (
          <div role="alert" className="rounded-xl border border-destructive p-5">
            <p className="text-sm text-destructive">{error}</p>
            <button
              type="button"
              onClick={() => void load()}
              className={cn(secondaryButton, "mt-4")}
            >
              Thử lại
            </button>
          </div>
        ) : (
        report && (
          <>
            <header
              className={cn(
                "overflow-hidden rounded-2xl border",
                theme.surfaceCard
              )}
            >
              <div className="bg-slate-950 bg-[radial-gradient(ellipse_at_top_right,_#164e63_0%,_transparent_65%)] px-4 py-5 text-white sm:px-6 sm:py-6">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <h1 className="flex items-center gap-2 font-heading text-xl font-bold tracking-tight sm:text-2xl">
                    <ClipboardText size={22} className="shrink-0 text-sky-200" aria-hidden="true" />
                    Báo cáo <span className="tabular-nums">{report.rawId}</span>
                  </h1>
                  <span
                    className={cn(
                      "inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold",
                      bannerStatusClasses[report.status] ?? "border-white/30 bg-white/10 text-slate-100"
                    )}
                  >
                    <ShieldCheck size={15} aria-hidden="true" />
                    {statusNames[report.status] ?? report.status}
                  </span>
                </div>
                <div className="mt-4 flex min-w-0 items-center gap-3 border-t border-white/15 pt-4">
                  <span className="grid size-11 shrink-0 place-items-center rounded-xl border border-sky-200/25 bg-sky-300/10 text-sky-200" aria-hidden="true">
                    {report.targetType === "PHONE" ? (
                      <Phone size={22} />
                    ) : report.targetType === "BANK_ACCOUNT" || report.targetType === "BANK" ? (
                      <Bank size={22} />
                    ) : (
                      <Globe size={22} />
                    )}
                  </span>
                  <div className="min-w-0">
                    <p className="text-xs text-slate-300">Đối tượng bị báo cáo</p>
                    <p className="font-sans text-lg font-semibold tabular-nums [overflow-wrap:anywhere] sm:text-2xl">
                      {displayTarget(report.targetValue, report.targetType)}
                    </p>
                  </div>
                </div>
                {(report.status === "IN_REVIEW" || report.status === "WITHDRAWN") && (
                  <p className="mt-3 text-sm leading-relaxed text-slate-300">
                    {report.status === "WITHDRAWN"
                      ? "Bạn đã thu hồi báo cáo. Dữ liệu được giữ để tra cứu lịch sử."
                      : "Báo cáo đã bắt đầu được xử lý nên không thể chỉnh sửa hoặc thu hồi."}
                  </p>
                )}
              </div>
              <dl className="grid gap-x-5 gap-y-3 px-4 py-4 text-sm sm:grid-cols-2 sm:px-6 xl:grid-cols-4">
                <div className="min-w-0">
                  <dt className="flex items-center gap-1.5 text-xs text-muted-foreground">
                    <FileText size={15} aria-hidden="true" /> Danh mục thủ đoạn
                  </dt>
                  <dd className="mt-1 font-semibold [overflow-wrap:anywhere]">{report.category}</dd>
                </div>
                <div>
                  <dt className="flex items-center gap-1.5 text-xs text-muted-foreground">
                    <CalendarBlank size={15} aria-hidden="true" /> Ngày gửi
                  </dt>
                  <dd className="mt-1 font-semibold tabular-nums">
                    <time dateTime={report.createdAt}>{formatDateTime(report.createdAt)}</time>
                  </dd>
                </div>
                <div>
                  <dt className="flex items-center gap-1.5 text-xs text-muted-foreground">
                    <Clock size={15} aria-hidden="true" /> Báo cáo cập nhật lần cuối
                  </dt>
                  <dd className="mt-1 font-semibold tabular-nums">
                    <time dateTime={report.updatedAt}>{formatDateTime(report.updatedAt)}</time>
                  </dd>
                </div>
                <div>
                  <dt className="flex items-center gap-1.5 text-xs text-muted-foreground">
                    <MapPin size={15} aria-hidden="true" /> Khu vực
                  </dt>
                  <dd className="mt-1 font-semibold">
                    {regions.find((r) => r.code === report.regionCode)?.name ||
                      report.regionCode ||
                      "Chưa cung cấp"}
                  </dd>
                </div>
              </dl>
              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border bg-muted/25 px-4 py-3 sm:px-6">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    setEditing(false)
                    void load()
                  }}
                  className={themedSecondaryButton}
                >
                  <ArrowsClockwise size={17} aria-hidden="true" /> Làm mới
                </button>
                {editable && !editing && (
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => confirmDialog.current?.showModal()}
                      className={dangerButton}
                    >
                      <ArrowUUpLeft size={17} aria-hidden="true" /> Thu hồi
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={startEdit}
                      className={themedPrimaryButton}
                    >
                      <PencilSimple size={17} aria-hidden="true" /> Chỉnh sửa
                    </button>
                  </div>
                )}
              </div>
            </header>
            <div className="grid min-w-0 grid-cols-1 gap-4 sm:gap-5">
              <div className="@container min-w-0 space-y-4 sm:space-y-5">
                {editing ? (
                  <form onSubmit={save} className={cn(themedCardClass, "space-y-5")}>
                    <h2 className={sectionHeadingClass}>
                      <span className={sectionIconClass}><PencilSimple size={19} aria-hidden="true" /></span>
                      Chỉnh sửa báo cáo
                    </h2>
                    <fieldset disabled={busy} className="min-w-0 space-y-4">
                      <label className="block space-y-2 font-sans">
                        <span className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                          <span className="text-sm font-semibold">Mô tả <span className="text-destructive">*</span></span>
                          <span className="shrink-0 text-xs text-muted-foreground tabular-nums">
                            {description.length}/2000 ký tự
                          </span>
                        </span>
                        <textarea
                          required
                          maxLength={2000}
                          value={description}
                          onChange={(e) => setDescription(e.target.value)}
                          className={cn(fieldClass, "leading-relaxed")}
                          rows={4}
                        />
                      </label>
                      <div className="grid gap-4 font-sans sm:grid-cols-2">
                        <FramedSelect
                          label="Danh mục"
                          value={categoryId}
                          initialValue={report.categoryId?.toString() ?? ""}
                          disabled={busy}
                          onChange={setCategoryId}
                          options={[
                            ...(!report.categoryId
                              ? [{ value: "", label: "Chưa phân loại" }]
                              : []),
                            ...(report.categoryId &&
                            !categories.some((c) => c.id === report.categoryId)
                              ? [
                                  {
                                    value: String(report.categoryId),
                                    label: `${report.category} (hiện tại)`,
                                  },
                                ]
                              : []),
                            ...categories.map((c) => ({
                              value: String(c.id),
                              label: c.name,
                            })),
                          ]}
                        />
                        <FramedSelect
                          label="Tỉnh/thành xảy ra sự việc"
                          value={region}
                          initialValue={report.regionCode ?? ""}
                          disabled={busy}
                          onChange={setRegion}
                          options={[
                            { value: "", label: "Chưa cung cấp" },
                            ...(region && !regions.some((r) => r.code === region)
                              ? [
                                  {
                                    value: region,
                                    label: `Khu vực hiện tại (${region})`,
                                  },
                                ]
                              : []),
                            ...regions.map((r) => ({
                              value: r.code,
                              label: r.name,
                            })),
                          ]}
                        />
                      </div>
                      <section className="space-y-3 border-t border-border pt-4" aria-labelledby="edit-report-attachments-title">
                        <h3 id="edit-report-attachments-title" className={sectionHeadingClass}>
                          <span className={sectionIconClass}><Paperclip size={19} aria-hidden="true" /></span>
                          Tệp minh chứng
                        </h3>
                        {evidence.map((item, index) => {
                          const effectiveUrl = restores.has(item)
                            ? safeUrl(item.originalReadUrl) ?? safeUrl(item.readUrl)
                            : redactions.get(item)?.url ?? safeUrl(item.readUrl)
                          return (
                            <div
                              key={item.id ?? index}
                              className="relative flex flex-wrap items-center gap-3 rounded-lg border border-border p-3 transition-colors has-[a:hover]:border-primary/40 has-[a:hover]:bg-muted/50"
                            >
                              {effectiveUrl ? (
                                <a
                                  href={effectiveUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="flex min-w-0 flex-[1_1_12rem] items-center gap-3 text-sm font-semibold hover:underline after:absolute after:inset-0 after:rounded-lg focus-visible:outline-none focus-visible:after:ring-2 focus-visible:after:ring-ring"
                                >
                                  <EvidenceThumbnail key={effectiveUrl} item={item} src={effectiveUrl} />
                                  <span className="min-w-0 [overflow-wrap:anywhere]">
                                    {item.fileName || `Minh chứng ${index + 1}`}
                                  </span>
                                  <span className="sr-only"> (mở trong thẻ mới)</span>
                                </a>
                              ) : (
                                <span className="min-w-0 flex-[1_1_8rem] text-sm font-semibold break-all">
                                  {item.fileName || `Bằng chứng ${index + 1}`}
                                </span>
                              )}
                              <div className="ml-auto flex flex-wrap items-center justify-end gap-2">
                                {effectiveUrl && (
                                  <ArrowSquareOut
                                    size={14}
                                    className="pointer-events-none shrink-0 text-muted-foreground"
                                    aria-hidden="true"
                                  />
                                )}
                                <span
                                  className="rounded-md bg-muted px-2.5 py-1 text-xs font-semibold text-muted-foreground"
                                  aria-label={`Định dạng tệp: ${item.evidenceType}`}
                                >
                                  {item.evidenceType}
                                </span>
                                {(safeUrl(item.readUrl) || redactions.has(item)) && ["JPG", "PNG"].includes(item.evidenceType) && (
                                  <button
                                    type="button"
                                    disabled={Boolean(redactingEvidence || attachmentUpload.editingId)}
                                    onClick={() => setRedactingEvidence(item)}
                                    className={cn(
                                      buttonClass,
                                      "relative z-10 bg-sky-700 px-3 text-xs text-white hover:bg-sky-800 dark:bg-sky-300 dark:text-sky-950 dark:hover:bg-sky-200"
                                    )}
                                  >
                                    <ShieldCheck size={16} aria-hidden="true" />
                                    {redactions.has(item) || restores.has(item) ? "Đã chỉnh sửa" : "Chỉnh sửa thêm"}
                                  </button>
                                )}
                                <button
                                  type="button"
                                  disabled={Boolean(redactingEvidence)}
                                  onClick={() => {
                                    setEvidence(
                                      evidence.filter((_, i) => i !== index)
                                    )
                                    setEvidenceChanged(true)
                                    removeRedaction(item)
                                    setRestores((current) => {
                                      if (!current.has(item)) return current
                                      const next = new Set(current)
                                      next.delete(item)
                                      return next
                                    })
                                  }}
                                  className={cn(
                                    dangerButton,
                                    "relative z-10 min-h-8 px-3 py-1 text-xs"
                                  )}
                                >
                                  Bỏ tệp
                                </button>
                              </div>
                            </div>
                          )
                        })}
                        {redactingEvidence && (
                          <EvidenceImageEditor
                            onRestoreOriginal={safeUrl(redactingEvidence.originalReadUrl) && !restores.has(redactingEvidence)
                              ? async () => {
                                  setRestores(current => new Set(current).add(redactingEvidence))
                                }
                              : undefined}
                            source={restores.has(redactingEvidence)
                              ? safeUrl(redactingEvidence.originalReadUrl)!
                              : redactionEntry ? redactionEntry.url : safeUrl(redactingEvidence.readUrl)!}
                            fileName={`${redactingEvidence.fileName?.replace(/\.[^.]+$/, "") || "minh-chung"}.${redactingEvidence.evidenceType === "PNG" ? "png" : "jpg"}`}
                            onApplyOriginal={restores.has(redactingEvidence) ? () => setRedactingEvidence(null) : undefined}
                            saveLabel="Lưu"
                            onSave={(file) => {
                              setRestores(current => new Set([...current].filter(item => item !== redactingEvidence)))
                              setRedaction(redactingEvidence, file)
                              setRedactingEvidence(null)
                            }}
                            onCancel={() => {
                              setRestores(current => new Set([...current].filter(item => item !== redactingEvidence)))
                              setRedactingEvidence(null)
                            }}
                          />
                        )}
                        {redactions.size > 0 && (
                          <p className="text-xs text-muted-foreground">
                            Ảnh bạn chọn sẽ thay thế minh chứng hiện tại khi lưu báo cáo.
                          </p>
                        )}
                        <ReportFileUpload
                          optional
                          hideLabel
                          attachments={attachmentUpload.attachments}
                          error={attachmentUpload.error}
                          disabled={busy || Boolean(redactingEvidence)}
                          onAdd={attachmentUpload.add}
                          onRemove={attachmentUpload.remove}
                          onReview={attachmentUpload.markReviewed}
                          editingId={attachmentUpload.editingId}
                          onEdit={attachmentUpload.setEditingId}
                        />
                        <ReportAttachmentPrivacyNotice />
                      </section>
                    </fieldset>
                    <div className="flex flex-wrap gap-2 border-t border-border pt-4 sm:justify-end">
                      <button disabled={busy} className={themedPrimaryButton}>
                        <Check size={17} />
                        {busy ? "Đang lưu…" : "Lưu thay đổi"}
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => discardEditDialog.current?.showModal()}
                        className={themedSecondaryButton}
                      >
                        Hủy
                      </button>
                    </div>
                  </form>
                ) : (
                  <section className={cn(themedCardClass, "space-y-4")} aria-labelledby="report-content-title">
                    <h2 id="report-content-title" className={sectionHeadingClass}>
                      <span className={sectionIconClass}><FileText size={19} aria-hidden="true" /></span>
                      Mô tả ngắn gọn hành vi
                    </h2>
                    <p className="font-sans text-sm leading-relaxed whitespace-pre-wrap wrap-anywhere sm:text-base">
                      {report.description || "Chưa có mô tả."}
                    </p>
                  </section>
                )}
                <section className={cn(themedCardClass, "space-y-4")} aria-labelledby="report-attachments-title">
                  <h2 id="report-attachments-title" className={sectionHeadingClass}>
                    <span className={sectionIconClass}><Paperclip size={19} aria-hidden="true" /></span>
                    Tệp minh chứng
                    <span className="rounded-md bg-muted px-2 py-1 text-xs font-semibold text-muted-foreground tabular-nums">
                      {report.evidences.length}<span className="sr-only"> tệp</span>
                    </span>
                  </h2>
                  {report.evidences.length === 0 ? (
                    <p className="rounded-xl border border-dashed border-border bg-muted/20 p-4 text-sm text-muted-foreground">
                      Chưa có bằng chứng đính kèm.
                    </p>
                  ) : (
                    <ul className="grid gap-2.5 @min-[590px]:grid-cols-2">
                      {report.evidences.map((item, index) => {
                        const url = safeUrl(item.fileUrl)
                        const name = item.fileName || `Minh chứng ${index + 1}`
                        return (
                          <li key={item.id ?? index} className="min-w-0">
                            {url ? (
                              <a
                                href={url}
                                target="_blank"
                                rel="noopener noreferrer"
                                aria-label={`Mở tệp ${name} trong thẻ mới`}
                                className="group flex min-h-full items-center gap-3 rounded-xl border border-border bg-muted/20 p-2.5 text-sm font-semibold text-foreground transition-colors hover:border-primary/40 hover:bg-muted/55 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring motion-reduce:transition-none"
                              >
                                <EvidenceThumbnail key={url} item={item} />
                                <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">
                                  {name}
                                  <span className="mt-1 block text-xs font-normal text-muted-foreground">
                                    {item.evidenceType} · Mở tệp
                                  </span>
                                </span>
                                <ArrowSquareOut size={16} className="shrink-0 text-muted-foreground group-hover:text-primary" aria-hidden="true" />
                              </a>
                              ) : (
                                <div className="rounded-xl border border-border bg-muted/20 p-3 text-sm">
                                  <p className="font-semibold [overflow-wrap:anywhere]">{name}</p>
                                  <p className="mt-0.5 text-xs text-muted-foreground">Tệp không khả dụng</p>
                                </div>
                              )}
                            </li>
                          )
                        })}
                      </ul>
                    )}
                  </section>
              </div>
              <section className={cn(themedCardClass, "space-y-4")} aria-labelledby="report-history-title">
                <h2 id="report-history-title" className={sectionHeadingClass}>
                  <span className={sectionIconClass}><Clock size={19} aria-hidden="true" /></span>
                  Lịch sử kiểm duyệt
                </h2>
                {report.moderationHistory.length === 0 ? (
                  <p className="rounded-xl border border-dashed border-border bg-muted/20 p-4 text-sm leading-relaxed text-muted-foreground">
                    Chưa có hoạt động kiểm duyệt.
                  </p>
                ) : (
                  <ol>
                    {report.moderationHistory.map((step) => (
                      <li key={step.id} className="relative ml-2 border-l border-border pb-5 pl-5 last:border-transparent last:pb-0">
                        <span className="absolute top-1.5 -left-1 size-2 rounded-full bg-sky-600 ring-4 ring-card dark:bg-sky-300" aria-hidden="true" />
                        <p className="text-sm font-semibold">
                          {(
                            {
                              APPROVE: "Đã chấp nhận",
                              REJECT: "Từ chối",
                              IN_REVIEW: "Bắt đầu kiểm duyệt",
                            } as Record<string, string>
                          )[step.action] ?? "Cập nhật kiểm duyệt"}
                        </p>
                        <time dateTime={step.createdAt} className="mt-0.5 block text-xs text-muted-foreground tabular-nums">
                          {formatDateTime(step.createdAt)}
                        </time>
                        {step.reason && (
                          <p className="mt-2 rounded-lg bg-muted/40 px-3 py-2 text-sm leading-relaxed whitespace-pre-wrap [overflow-wrap:anywhere]">
                            {step.reason}
                          </p>
                        )}
                      </li>
                    ))}
                  </ol>
                )}
              </section>
            </div>
          </>
        )
      )}
      <dialog
        ref={saveConfirmDialog}
        aria-labelledby="save-report-confirm-title"
        aria-describedby="save-report-confirm-description"
        onCancel={(event) => {
          if (busy) event.preventDefault()
        }}
        onClick={(event) => {
          if (event.target === saveConfirmDialog.current && !busy) {
            saveConfirmDialog.current.close()
          }
        }}
        className="fixed inset-0 m-auto w-[calc(100%-2rem)] max-w-md rounded-2xl border border-border bg-card p-6 text-foreground shadow-xl backdrop:bg-black/50"
      >
        {(() => {
          const changes: string[] = []
          if (report) {
            if (description.trim() !== (report.description ?? "").trim()) {
              changes.push("Cập nhật mô tả hành vi")
            }
            if (categoryId !== (report.categoryId?.toString() ?? "")) {
              changes.push("Thay đổi danh mục thủ đoạn")
            }
            if (region !== (report.regionCode ?? "")) {
              changes.push("Thay đổi tỉnh/thành xảy ra sự việc")
            }
            const removedCount = Math.max(0, report.evidences.length - evidence.length)
            if (removedCount > 0) {
              changes.push(`Bỏ ${removedCount} tệp minh chứng`)
            }
            const editedCount = [...redactions.keys()].filter((item) => !restores.has(item)).length
            if (editedCount > 0) {
              changes.push(`Thay thế ${editedCount} ảnh đã chỉnh sửa`)
            }
            if (restores.size > 0) {
              changes.push(`Khôi phục ảnh gốc cho ${restores.size} minh chứng`)
            }
            if (files.length > 0) {
              changes.push(`Thêm ${files.length} tệp minh chứng mới`)
            }
          }
          return (
            <div className="space-y-4">
              <div className="flex items-start gap-3">
                <span className={sectionIconClass}>
                  <Check size={19} weight="bold" aria-hidden="true" />
                </span>
                <div className="min-w-0 space-y-1">
                  <h2 id="save-report-confirm-title" className="font-heading text-lg leading-snug font-bold">
                    Xác nhận lưu thay đổi?
                  </h2>
                  <p id="save-report-confirm-description" className="text-sm leading-relaxed text-muted-foreground">
                    Nội dung và tệp minh chứng mới sẽ được cập nhật cho báo cáo này.
                  </p>
                </div>
              </div>
              <div className="rounded-xl border border-border bg-muted/35 px-3.5 py-3">
                {changes.length > 0 ? (
                  <ul className="space-y-1.5 text-sm text-foreground">
                    {changes.map((label) => (
                      <li key={label} className="flex items-center gap-2">
                        <span className="size-1.5 shrink-0 rounded-full bg-sky-600 dark:bg-sky-300" aria-hidden="true" />
                        <span>{label}</span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-sm text-muted-foreground">
                    Chưa có thay đổi nào so với bản hiện tại.
                  </p>
                )}
              </div>
              <div className="flex flex-wrap justify-end gap-2.5 pt-1">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => saveConfirmDialog.current?.close()}
                  className={secondaryButton}
                >
                  Kiểm tra lại
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void save()}
                  className={themedPrimaryButton}
                >
                  {busy ? (
                    <CircleNotch size={17} className="animate-spin" aria-hidden="true" />
                  ) : (
                    <Check size={17} aria-hidden="true" />
                  )}
                  {busy ? "Đang lưu…" : "Xác nhận lưu"}
                </button>
              </div>
            </div>
          )
        })()}
      </dialog>
      <dialog
        ref={discardEditDialog}
        role="alertdialog"
        aria-labelledby="discard-report-edit-title"
        aria-describedby="discard-report-edit-description"
        className="fixed inset-0 m-auto w-[calc(100%-2rem)] max-w-md rounded-2xl border border-border bg-card p-6 text-foreground shadow-xl backdrop:bg-black/50"
      >
        <h2 id="discard-report-edit-title" className="text-lg font-bold">
          Hủy chỉnh sửa báo cáo?
        </h2>
        <p id="discard-report-edit-description" className="my-4 text-sm text-muted-foreground">
          Toàn bộ thay đổi chưa lưu của báo cáo này sẽ mất nếu bạn hủy chỉnh sửa.
        </p>
        <div className="flex flex-wrap justify-end gap-3">
          <button type="button" onClick={() => discardEditDialog.current?.close()} className={themedSecondaryButton}>
            Tiếp tục chỉnh sửa
          </button>
          <button
            type="button"
            onClick={() => {
              discardEditDialog.current?.close()
              attachmentUpload.clear()
              clearRedactions()
              setRestores(new Set())
              setRedactingEvidence(null)
              setEditing(false)
            }}
            className={cn(buttonClass, "bg-destructive text-white hover:bg-destructive/90")}
          >
            Hủy chỉnh sửa
          </button>
        </div>
      </dialog>
      <dialog
        ref={confirmDialog}
        aria-labelledby="withdraw-title"
        onCancel={(event) => {
          if (busy) event.preventDefault()
        }}
        className="fixed inset-0 m-auto w-[calc(100%-2rem)] max-w-md rounded-2xl border border-border bg-card p-6 text-foreground shadow-xl backdrop:bg-black/50"
      >
        <h2 id="withdraw-title" className="text-lg font-bold">
          Thu hồi báo cáo?
        </h2>
        <p className="my-4 text-sm text-muted-foreground">
          Báo cáo sẽ ngừng chờ kiểm duyệt. Bạn vẫn có thể xem lại lịch sử, nhưng
          không thể chỉnh sửa hoặc khôi phục báo cáo đã thu hồi.
        </p>
        <div className="flex flex-wrap justify-end gap-3">
          <button
            type="button"
            disabled={busy}
            onClick={() => confirmDialog.current?.close()}
            className={themedSecondaryButton}
          >
            Giữ báo cáo
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => void withdraw()}
            className={cn(
              buttonClass,
              "bg-destructive text-white hover:bg-destructive/90"
            )}
          >
            {busy ? "Đang thu hồi…" : "Xác nhận thu hồi"}
          </button>
        </div>
      </dialog>
      </div>
    </MotionConfig>
  )
}
