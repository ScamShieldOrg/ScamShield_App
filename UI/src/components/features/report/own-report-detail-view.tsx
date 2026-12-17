"use client"

import { ReportAudioEvidence } from "./report-audio-evidence"
import { getReportFileMimeType } from "@/features/report/utils/report-upload"

import {
  reportStatusDotClasses,
  reportStatusLabels,
} from "@/features/report/utils/report-status"
import { formatReportPhoneDisplay } from "./report-helpers"
import {
  bannerStatusClasses,
  buttonClass,
  cardClass,
  dangerButton,
  displayTarget,
  EvidenceThumbnail,
  fieldClass,
  formatDateTime,
  FramedSelect,
  safeUrl,
  secondaryButton,
  sectionHeadingClass,
  sectionIconClass,
  statusNames,
} from "./own-report-detail-primitives"
import { OwnReportDetailDialogs } from "./own-report-detail-dialogs"

import { useCallback, useEffect, useRef, useState } from "react"
import Link from "next/link"
import { MotionConfig } from "motion/react"
import { toast } from "react-toastify"
import { EvidenceViewerButton, PublishedEvidenceBadge } from "@/components/features/report/evidence-viewer"
import {
  ArrowLeft,
  ArrowSquareOut,
  ArrowUUpLeft,
  ArrowsClockwise,
  Bank,
  CalendarBlank,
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
  const fileEvidence = report?.evidences ?? []
  const hasAudioEvidence = report?.hasAudioEvidence ?? false
  const [keepAudio, setKeepAudio] = useState(true)
  const audioRemovalPending = Boolean(report?.audioRemovalPending)
  const showAudioEvidence = hasAudioEvidence && !audioRemovalPending
  const audioAttachmentChanged = hasAudioEvidence && keepAudio === audioRemovalPending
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

  async function getFreshEvidence(item: OwnReportEvidence) {
    if (item.id == null) return
    const fresh = await getOwnReport(id)
    return fresh.evidences.find(evidence => evidence.id === item.id)
  }
  const attachmentUpload = useReportAttachments()
  const files = attachmentUpload.attachments.map(item => item.file)
  const needsReplacementImage = hasAudioEvidence && !keepAudio &&
    !evidence.some(item => ["JPG", "PNG"].includes(item.evidenceType)) &&
    !files.some(file => getReportFileMimeType(file.name)?.startsWith("image/"))
  const replacementImageMessage = "Vui lòng tải lên ít nhất một ảnh JPG hoặc PNG để lưu báo cáo khi bỏ đính kèm bản ghi âm."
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
            setKeepAudio(!data.audioRemovalPending)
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
    setKeepAudio(!audioRemovalPending)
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
    if (needsReplacementImage) {
      toast.error(replacementImageMessage)
      return false
    }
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
        detachAudioRecording: audioAttachmentChanged ? !keepAudio : undefined,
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
                  <form onSubmit={requestSave} className={cn(themedCardClass, "space-y-5")}>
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
                          <span className="rounded-md bg-muted px-2 py-1 text-xs font-semibold text-muted-foreground tabular-nums">
                            {evidence.length + files.length + Number(hasAudioEvidence && keepAudio)}
                            <span className="sr-only"> minh chứng</span>
                          </span>
                        </h3>
                        {hasAudioEvidence && (
                          <>
                            <label className="flex min-h-11 cursor-pointer items-center justify-between gap-4 rounded-xl border border-border bg-muted/20 p-3">
                              <span className="space-y-1">
                                <span id="edit-report-audio-label" className="block text-sm font-semibold">Đính kèm bản ghi âm</span>
                                <span id="edit-report-audio-hint" className="block text-xs text-muted-foreground">
                                  Nếu bỏ đính kèm, bản ghi âm sẽ bị gỡ vĩnh viễn khỏi báo cáo sau khi kiểm duyệt viên hoàn tất duyệt.
                                </span>
                              </span>
                              <input
                                type="checkbox"
                                role="switch"
                                aria-labelledby="edit-report-audio-label"
                                aria-describedby="edit-report-audio-hint"
                                checked={keepAudio}
                                onChange={(event) => setKeepAudio(event.target.checked)}
                                className="peer sr-only"
                              />
                              <span aria-hidden="true" className="relative h-6 w-11 shrink-0 rounded-full bg-slate-500 after:absolute after:top-0.5 after:left-0.5 after:size-5 after:rounded-full after:bg-white peer-checked:bg-primary peer-checked:after:translate-x-5 peer-focus-visible:ring-2 peer-focus-visible:ring-ring peer-focus-visible:ring-offset-2 peer-disabled:opacity-60 dark:peer-checked:after:bg-background" />
                            </label>
                            {keepAudio && <ReportAudioEvidence key={id} reportId={id} embedded />}
                          </>
                        )}
                        {evidence.map((item, index) => {
                          const effectiveUrl = restores.has(item)
                            ? safeUrl(item.originalReadUrl) ?? safeUrl(item.readUrl)
                            : redactions.get(item)?.url ?? safeUrl(item.readUrl)
                          return (
                            <div
                              key={item.id ?? index}
                              className="relative flex flex-wrap items-center gap-3 rounded-lg border border-border p-3 transition-colors has-[button[data-evidence-open]:hover]:border-primary/40 has-[button[data-evidence-open]:hover]:bg-muted/50"
                            >
                              {item.id != null || redactions.has(item) ? (
                                <EvidenceViewerButton
                                  data-evidence-open
                                  name={item.fileName || `Minh chứng ${index + 1}`}
                                  getUrl={async () => {
                                    if (!restores.has(item)) {
                                      const draft = redactions.get(item)
                                      if (draft) return draft.url
                                    }
                                    const fresh = await getFreshEvidence(item)
                                    return safeUrl(restores.has(item) ? fresh?.originalReadUrl : fresh?.readUrl)
                                  }}
                                  className="flex min-w-0 flex-[1_1_12rem] cursor-pointer items-center gap-3 text-left text-sm font-semibold hover:underline after:absolute after:inset-0 after:rounded-lg focus-visible:outline-none focus-visible:after:ring-2 focus-visible:after:ring-ring"
                                >
                                  <EvidenceThumbnail key={effectiveUrl} item={item} src={effectiveUrl} />
                                  <span className="min-w-0 [overflow-wrap:anywhere]">
                                    {item.fileName || `Minh chứng ${index + 1}`}
                                  </span>
                                </EvidenceViewerButton>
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
                        {needsReplacementImage && (
                          <p role="status" className="text-sm text-destructive">
                            {replacementImageMessage}
                          </p>
                        )}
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
                {!editing && (
                  <section className={cn(themedCardClass, "space-y-4")} aria-labelledby="report-attachments-title">
                  <h2 id="report-attachments-title" className={sectionHeadingClass}>
                    <span className={sectionIconClass}><Paperclip size={19} aria-hidden="true" /></span>
                    Tệp minh chứng
                    <span className="rounded-md bg-muted px-2 py-1 text-xs font-semibold text-muted-foreground tabular-nums">
                      {fileEvidence.length + Number(showAudioEvidence)}<span className="sr-only"> minh chứng</span>
                    </span>
                  </h2>
                  {showAudioEvidence && (
                    <ReportAudioEvidence key={id} reportId={id} embedded />
                  )}
                  {!showAudioEvidence && fileEvidence.length === 0 && (
                    <p className="rounded-xl border border-dashed border-border bg-muted/20 p-4 text-sm text-muted-foreground">
                      Chưa có bằng chứng đính kèm.
                    </p>
                  )}
                  {fileEvidence.length > 0 && (
                    <ul className="grid gap-2.5 @min-[590px]:grid-cols-2">
                      {fileEvidence.map((item, index) => {
                        const url = safeUrl(item.publishedReadUrl ?? item.readUrl)
                        const name = item.fileName || `Minh chứng ${index + 1}`
                        return (
                          <li key={item.id ?? index} className="min-w-0">
                              {item.id != null ? (
                                <EvidenceViewerButton
                                  name={name}
                                  getUrl={async () => safeUrl((await getFreshEvidence(item))?.readUrl)}
                                  getPublishedUrl={item.publishedReadUrl
                                    ? async () => safeUrl((await getFreshEvidence(item))?.publishedReadUrl)
                                    : undefined}
                                  aria-label={item.publishedReadUrl ? `So sánh minh chứng ${name}` : `Xem minh chứng ${name}`}
                                  className="group flex min-h-full w-full cursor-pointer items-center gap-3 rounded-xl border border-border bg-muted/20 p-2.5 text-left text-sm font-semibold text-foreground transition-colors hover:border-primary/40 hover:bg-muted/55 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring motion-reduce:transition-none"
                              >
                                <EvidenceThumbnail key={url} item={item} src={url ?? null} />
                                <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">
                                  {name}
                                  <span className="mt-1 block text-xs font-normal text-muted-foreground">
                                    {item.evidenceType} · Mở tệp
                                  </span>
                                </span>
                                <span className="flex shrink-0 flex-col items-end gap-1.5 sm:flex-row sm:items-center sm:gap-2">
                                  {item.publishedReadUrl && <PublishedEvidenceBadge />}
                                  <ArrowSquareOut size={16} className="shrink-0 text-muted-foreground group-hover:text-primary" aria-hidden="true" />
                                </span>
                                </EvidenceViewerButton>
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
                )}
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
                              APPROVE: "Đã phê duyệt",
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
      <OwnReportDetailDialogs
        saveConfirmDialog={saveConfirmDialog}
        discardEditDialog={discardEditDialog}
        confirmDialog={confirmDialog}
        busy={busy}
        report={report}
        description={description}
        categoryId={categoryId}
        region={region}
        evidence={evidence}
        redactions={redactions}
        restores={restores}
        filesCount={files.length}
        audioAttachmentChange={audioAttachmentChanged ? (keepAudio ? "show" : "hide") : undefined}
        themedPrimaryButton={themedPrimaryButton}
        themedSecondaryButton={themedSecondaryButton}
        onConfirmSave={() => void save()}
        onConfirmDiscard={() => {
          discardEditDialog.current?.close()
          attachmentUpload.clear()
          clearRedactions()
          setRestores(new Set())
          setRedactingEvidence(null)
          setEditing(false)
        }}
        onConfirmWithdraw={() => void withdraw()}
      />
      </div>
    </MotionConfig>
  )
}
