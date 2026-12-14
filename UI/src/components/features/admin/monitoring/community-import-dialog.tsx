"use client"

import { type ChangeEvent, useMemo, useRef, useState } from "react"
import Link from "next/link"
import { Dialog } from "@base-ui/react/dialog"
import {
  ArrowRight,
  CheckCircle,
  Code,
  FileText,
  ShieldCheck,
  UploadSimple,
  WarningCircle,
  X,
} from "@phosphor-icons/react"
import { toast } from "react-toastify"
import { Button } from "@/components/ui/button"
import {
  adminDataCollector,
  type CommunityImportMode,
  type CommunityImportOutcome,
  type CommunityImportRecordPayload,
  type CommunityImportResponse,
} from "@/features/admin/services/admin-data-collector"
import { cn } from "@/lib/utils"

interface CommunityImportDialogProps {
  onImported?: () => void
  buttonClassName?: string
}

const SAMPLE_TEST_RECORDS: CommunityImportRecordPayload[] = [
  {
    indicatorType: "PHONE",
    normalizedPhone: "0988123456",
    displayPhone: "0988 123 456",
    phoneRole: "SCAMMER_CANDIDATE",
    primaryCategory: "GIA_DANH_NGAN_HANG",
    riskScore: 75,
    verdict: "SCAM",
    totalReports: 3,
    sources: ["facebook_group", "tinnhiemmang.vn"],
    extractedFrom: ["post_text", "comment"],
    evidenceSummary:
      "Số giả danh nhân viên ngân hàng Vietcombank yêu cầu đọc mã OTP xác thực sinh trắc học",
  },
  {
    indicatorType: "PHONE",
    normalizedPhone: "1900545413",
    displayPhone: "1900 545 413",
    isHotline: true,
    phoneRole: "SCAMMER_CANDIDATE",
    primaryCategory: "GIA_DANH_NGAN_HANG",
    riskScore: 80,
    verdict: "NEEDS_MANUAL_VERIFY",
    totalReports: 2,
    sources: ["facebook_group"],
    evidenceSummary:
      "Tổng đài Vietcombank (thuộc Whitelist VERIFIED — phải bị bỏ qua)",
  },
  {
    indicatorType: "PHONE",
    normalizedPhone: "0911222333",
    displayPhone: "0911 222 333",
    phoneRole: "VICTIM",
    primaryCategory: "GIA_DANH_CQCN",
    riskScore: 50,
    verdict: "SUSPICIOUS",
    totalReports: 1,
    sources: ["facebook_group"],
    evidenceSummary: "Số điện thoại của người bị hại (vai trò VICTIM — phải từ chối)",
  },
]

const OUTCOME_META: Record<
  CommunityImportOutcome,
  { label: string; className: string }
> = {
  QUEUED_PENDING: {
    label: "Vào hàng chờ duyệt",
    className:
      "border-sky-200 bg-sky-50 text-sky-800 dark:border-sky-800 dark:bg-sky-950/60 dark:text-sky-200",
  },
  CONFIRMED_ACTIVE: {
    label: "Xác nhận Blacklist",
    className:
      "border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-200",
  },
  SKIPPED_WHITELISTED: {
    label: "Bỏ qua (Whitelist)",
    className:
      "border-violet-200 bg-violet-50 text-violet-800 dark:border-violet-800 dark:bg-violet-950/60 dark:text-violet-200",
  },
  SKIPPED_ALREADY_CONFIRMED: {
    label: "Đã có Blacklist",
    className:
      "border-slate-200 bg-slate-100 text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300",
  },
  SKIPPED_DUPLICATE_PENDING: {
    label: "Trùng phiếu chờ",
    className:
      "border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-200",
  },
  SKIPPED_INVALID_OR_REJECTED_ROLE: {
    label: "Từ chối (An toàn/Lỗi)",
    className:
      "border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-800 dark:bg-rose-950/60 dark:text-rose-200",
  },
}

function parseImportJson(rawText: string): {
  records: CommunityImportRecordPayload[]
  error: string | null
} {
  const trimmed = rawText.trim()
  if (!trimmed) {
    return { records: [], error: null }
  }

  try {
    const parsed: unknown = JSON.parse(trimmed)
    const rawList = Array.isArray(parsed)
      ? parsed
      : typeof parsed === "object" &&
          parsed !== null &&
          Array.isArray((parsed as { records?: unknown }).records)
        ? (parsed as { records: unknown[] }).records
        : null

    if (!rawList) {
      return {
        records: [],
        error:
          "JSON phải là một mảng bản ghi ([...]) giống file cleaned_scam_phones.json hoặc object có trường records.",
      }
    }

    if (rawList.length === 0) {
      return { records: [], error: "Danh sách bản ghi JSON đang rỗng." }
    }

    const records: CommunityImportRecordPayload[] = []
    for (let idx = 0; idx < rawList.length; idx++) {
      const item = rawList[idx]
      if (typeof item !== "object" || item === null) {
        return {
          records: [],
          error: `Bản ghi vị trí #${idx + 1} không phải object hợp lệ.`,
        }
      }
      const obj = item as Record<string, unknown>
      const phone = String(
        obj.normalizedPhone ?? obj.normalizedValue ?? obj.phone ?? ""
      ).trim()
      if (!phone) {
        return {
          records: [],
          error: `Bản ghi vị trí #${idx + 1} thiếu trường normalizedPhone.`,
        }
      }

      records.push({
        indicatorType:
          typeof obj.indicatorType === "string" ? obj.indicatorType : "PHONE",
        normalizedPhone: phone,
        displayPhone:
          typeof obj.displayPhone === "string"
            ? obj.displayPhone
            : typeof obj.displayValue === "string"
              ? obj.displayValue
              : undefined,
        carrier: typeof obj.carrier === "string" ? obj.carrier : undefined,
        isHotline: Boolean(obj.isHotline),
        phoneRole:
          typeof obj.phoneRole === "string" ? obj.phoneRole : undefined,
        requiresManualReview: Boolean(obj.requiresManualReview),
        primaryCategory:
          typeof obj.primaryCategory === "string"
            ? obj.primaryCategory
            : undefined,
        riskScore:
          typeof obj.riskScore === "number" ? obj.riskScore : undefined,
        verdict: typeof obj.verdict === "string" ? obj.verdict : undefined,
        totalReports:
          typeof obj.totalReports === "number" ? obj.totalReports : undefined,
        sources: Array.isArray(obj.sources)
          ? obj.sources.map((s) => String(s))
          : undefined,
        extractedFrom: Array.isArray(obj.extractedFrom)
          ? obj.extractedFrom.map((s) => String(s))
          : undefined,
        sourceUrls: Array.isArray(obj.sourceUrls)
          ? obj.sourceUrls.map((s) => String(s))
          : undefined,
        labels: Array.isArray(obj.labels)
          ? obj.labels.map((s) => String(s))
          : undefined,
        evidenceSummary:
          typeof obj.evidenceSummary === "string"
            ? obj.evidenceSummary
            : undefined,
      })
    }

    return { records, error: null }
  } catch {
    return {
      records: [],
      error: "Không thể phân tích cú pháp JSON. Vui lòng kiểm tra lại định dạng.",
    }
  }
}

export function CommunityImportDialog({
  onImported,
  buttonClassName,
}: CommunityImportDialogProps) {
  const [open, setOpen] = useState(false)
  const [inputMode, setInputMode] = useState<"file" | "paste">("file")
  const [fileName, setFileName] = useState<string | null>(null)
  const [rawJson, setRawJson] = useState("")
  const [importMode, setImportMode] =
    useState<CommunityImportMode>("STAGING_QUEUE")
  const [importReason, setImportReason] = useState("")
  const [submitting, setSubmitting] = useState(false)
  const [submitError, setSubmitError] = useState<string | null>(null)
  const [result, setResult] = useState<CommunityImportResponse | null>(null)
  const fileInputRef = useRef<HTMLInputElement | null>(null)

  const parsed = useMemo(() => parseImportJson(rawJson), [rawJson])

  const reasonInvalid =
    importMode === "DIRECT_CONFIRM" && importReason.trim().length < 10

  const canSubmit =
    !submitting &&
    parsed.error === null &&
    parsed.records.length > 0 &&
    !reasonInvalid

  function resetDialogState() {
    setSubmitError(null)
    setResult(null)
  }

  async function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    if (!file) return
    setFileName(file.name)
    setSubmitError(null)
    setResult(null)
    try {
      const content = await file.text()
      setRawJson(content)
    } catch {
      setSubmitError("Không thể đọc nội dung tệp JSON đã chọn.")
    }
  }

  function handleLoadSample() {
    setInputMode("paste")
    setFileName("sample_datacollector_test.json")
    setRawJson(JSON.stringify(SAMPLE_TEST_RECORDS, null, 2))
    setSubmitError(null)
    setResult(null)
  }

  async function handleSubmit() {
    if (!canSubmit) return
    setSubmitting(true)
    setSubmitError(null)
    setResult(null)

    try {
      const response = await adminDataCollector.importCommunityJson({
        mode: importMode,
        importReason: importReason.trim() || undefined,
        records: parsed.records,
      })
      setResult(response)
      toast.success(
        `Đã xử lý ${response.totalReceived} bản ghi: +${response.queuedForReview} vào hàng chờ, +${response.confirmedDirectly} xác nhận trực tiếp.`
      )
      onImported?.()
    } catch (cause: unknown) {
      const message =
        cause instanceof Error
          ? cause.message
          : "Nhập dữ liệu DataCollector thất bại."
      setSubmitError(message)
      toast.error(message)
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <Dialog.Root
      open={open}
      onOpenChange={(nextOpen) => {
        setOpen(nextOpen)
        if (!nextOpen) {
          resetDialogState()
        }
      }}
    >
      <Dialog.Trigger
        render={
          <Button
            variant="outline"
            className={cn(
              "inline-flex h-10 items-center gap-2 rounded-lg border-primary/25 bg-card px-3.5 text-xs font-semibold text-primary hover:bg-primary/5 dark:border-primary/40 dark:text-slate-100 dark:hover:bg-slate-800",
              buttonClassName
            )}
          />
        }
      >
        <UploadSimple size={16} weight="bold" aria-hidden="true" />
        Nhập dữ liệu DataCollector (JSON)
      </Dialog.Trigger>

      <Dialog.Portal>
        <Dialog.Backdrop className="fixed inset-0 z-40 bg-black/50 backdrop-blur-[1px]" />
        <Dialog.Popup className="fixed top-1/2 left-1/2 z-50 max-h-[90dvh] w-[calc(100%-2rem)] max-w-3xl -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-xl border border-border bg-card p-6 text-card-foreground shadow-xl outline-none">
          <div className="pr-10">
            <Dialog.Title className="font-heading text-xl font-bold text-foreground">
              Nhập dữ liệu DataCollector (JSON)
            </Dialog.Title>
            <Dialog.Description className="mt-1 text-xs text-muted-foreground">
              Tải tệp <code className="font-mono">cleaned_scam_phones.json</code>{" "}
              hoặc dán JSON trực tiếp. Hệ thống tự động bảo vệ Whitelist đã xác
              minh, chặn vai trò an toàn (OFFICIAL_HOTLINE / VICTIM) và ghi vết
              AuditLog bất biến.
            </Dialog.Description>
          </div>

          <Dialog.Close
            render={
              <Button
                variant="ghost"
                size="icon"
                className="absolute top-4 right-4"
                aria-label="Đóng hộp thoại nhập dữ liệu"
              />
            }
          >
            <X size={18} />
          </Dialog.Close>

          <div className="mt-5 space-y-4">
            {/* Input source selector */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="inline-flex rounded-lg border border-border bg-muted/40 p-1 text-xs">
                <button
                  type="button"
                  onClick={() => setInputMode("file")}
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 font-medium transition-colors",
                    inputMode === "file"
                      ? "bg-card text-foreground shadow-xs"
                      : "text-muted-foreground hover:text-foreground"
                  )}
                >
                  <FileText size={14} aria-hidden="true" />
                  Tải tệp .json
                </button>
                <button
                  type="button"
                  onClick={() => setInputMode("paste")}
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 font-medium transition-colors",
                    inputMode === "paste"
                      ? "bg-card text-foreground shadow-xs"
                      : "text-muted-foreground hover:text-foreground"
                  )}
                >
                  <Code size={14} aria-hidden="true" />
                  Dán JSON trực tiếp
                </button>
              </div>

              <button
                type="button"
                onClick={handleLoadSample}
                className="text-xs font-medium text-sky-700 underline underline-offset-2 hover:text-sky-900 dark:text-sky-400 dark:hover:text-sky-300"
              >
                Nạp JSON mẫu kiểm thử (3 bản ghi)
              </button>
            </div>

            {inputMode === "file" ? (
              <div className="rounded-xl border border-dashed border-border bg-muted/20 p-5 text-center">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".json,application/json"
                  onChange={(e) => void handleFileChange(e)}
                  className="hidden"
                />
                <UploadSimple
                  size={28}
                  className="mx-auto text-muted-foreground"
                  aria-hidden="true"
                />
                <p className="mt-2 text-xs font-medium text-foreground">
                  {fileName
                    ? `Đã chọn tệp: ${fileName}`
                    : "Chọn tệp cleaned_scam_phones.json từ thư mục DataCollector/output/cleaned/"}
                </p>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="mt-3 text-xs"
                  onClick={() => fileInputRef.current?.click()}
                >
                  Chọn tệp JSON từ máy
                </Button>
              </div>
            ) : (
              <div>
                <label
                  htmlFor="community-import-json-textarea"
                  className="mb-1.5 block text-xs font-medium text-foreground"
                >
                  Nội dung JSON (mảng bản ghi)
                </label>
                <textarea
                  id="community-import-json-textarea"
                  rows={7}
                  value={rawJson}
                  onChange={(e) => {
                    setRawJson(e.target.value)
                    setResult(null)
                    setSubmitError(null)
                  }}
                  placeholder='[{"indicatorType":"PHONE","normalizedPhone":"0988123456","phoneRole":"SCAMMER_CANDIDATE","riskScore":75,"verdict":"SCAM"}]'
                  className="w-full rounded-lg border border-input bg-background p-3 font-mono text-xs text-foreground placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                />
              </div>
            )}

            {/* Parse status / preview */}
            {parsed.error && (
              <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700 dark:border-red-900 dark:bg-red-950/50 dark:text-red-300">
                <WarningCircle
                  size={16}
                  weight="fill"
                  className="mt-0.5 shrink-0"
                  aria-hidden="true"
                />
                <span>{parsed.error}</span>
              </div>
            )}

            {parsed.records.length > 0 && (
              <div className="rounded-lg border border-emerald-200 bg-emerald-50/70 px-3.5 py-2.5 text-xs text-emerald-900 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200">
                <div className="flex items-center justify-between gap-2 font-semibold">
                  <span className="inline-flex items-center gap-1.5">
                    <CheckCircle size={15} weight="fill" aria-hidden="true" />
                    Đã nhận diện {parsed.records.length} bản ghi hợp lệ
                  </span>
                  {parsed.records.length > 200 && (
                    <span className="text-[11px] font-normal">
                      (Tự chia nhiều đợt tối đa 200 bản ghi/lần)
                    </span>
                  )}
                </div>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {parsed.records.slice(0, 6).map((rec, idx) => (
                    <span
                      key={`${rec.normalizedPhone}-${idx}`}
                      className="rounded-md border border-emerald-300/70 bg-white/80 px-2 py-0.5 font-mono text-[11px] text-slate-800 dark:border-emerald-800 dark:bg-slate-900 dark:text-slate-200"
                    >
                      {rec.normalizedPhone}
                      {rec.phoneRole ? ` · ${rec.phoneRole}` : ""}
                      {rec.riskScore != null ? ` (${rec.riskScore})` : ""}
                    </span>
                  ))}
                  {parsed.records.length > 6 && (
                    <span className="px-1 py-0.5 text-[11px] text-emerald-800 dark:text-emerald-300">
                      +{parsed.records.length - 6} bản ghi khác
                    </span>
                  )}
                </div>
              </div>
            )}

            {/* Import Mode & Reason */}
            <div className="grid grid-cols-1 gap-4 rounded-xl border border-border bg-muted/20 p-4 sm:grid-cols-2">
              <div className="space-y-2">
                <span className="block text-xs font-semibold text-foreground">
                  Chế độ nhập dữ liệu
                </span>
                <label className="flex cursor-pointer items-start gap-2.5 rounded-lg border border-border bg-card p-2.5 text-xs">
                  <input
                    type="radio"
                    name="community-import-mode"
                    value="STAGING_QUEUE"
                    checked={importMode === "STAGING_QUEUE"}
                    onChange={() => setImportMode("STAGING_QUEUE")}
                    className="mt-0.5"
                  />
                  <span>
                    <strong className="block text-foreground">
                      STAGING_QUEUE (Khuyên dùng)
                    </strong>
                    <span className="text-[11px] text-muted-foreground">
                      Tạo phiếu báo cáo PENDING đưa vào hàng chờ Moderator duyệt
                      (WF-02).
                    </span>
                  </span>
                </label>

                <label className="flex cursor-pointer items-start gap-2.5 rounded-lg border border-border bg-card p-2.5 text-xs">
                  <input
                    type="radio"
                    name="community-import-mode"
                    value="DIRECT_CONFIRM"
                    checked={importMode === "DIRECT_CONFIRM"}
                    onChange={() => setImportMode("DIRECT_CONFIRM")}
                    className="mt-0.5"
                  />
                  <span>
                    <strong className="block text-foreground">
                      DIRECT_CONFIRM (Đã rà soát)
                    </strong>
                    <span className="text-[11px] text-muted-foreground">
                      Xác nhận trực tiếp các số rủi ro &ge; 70 (tự động hạ
                      hotline 1800/1900 &amp; số đã thu hồi về hàng chờ).
                    </span>
                  </span>
                </label>
              </div>

              <div className="flex flex-col">
                <label
                  htmlFor="community-import-reason"
                  className="mb-1.5 text-xs font-semibold text-foreground"
                >
                  Lý do / Ghi chú AuditLog{" "}
                  {importMode === "DIRECT_CONFIRM" ? (
                    <span className="text-red-600 dark:text-red-400">
                      (Bắt buộc &ge; 10 ký tự)
                    </span>
                  ) : (
                    <span className="font-normal text-muted-foreground">
                      (Tùy chọn)
                    </span>
                  )}
                </label>
                <textarea
                  id="community-import-reason"
                  rows={5}
                  value={importReason}
                  onChange={(e) => setImportReason(e.target.value)}
                  placeholder={
                    importMode === "DIRECT_CONFIRM"
                      ? "Ví dụ: Đợt đối chiếu đa nguồn Facebook + Tín Nhiệm Mạng đã rà soát CSV..."
                      : "Ví dụ: Nhập đợt tín hiệu cộng đồng ngày 14/12 vào hàng chờ kiểm duyệt"
                  }
                  className="w-full flex-1 rounded-lg border border-input bg-card p-2.5 text-xs text-foreground placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                />
                {reasonInvalid && (
                  <p className="mt-1 text-[11px] text-red-600 dark:text-red-400">
                    Cần nhập tối thiểu 10 ký tự cho chế độ DIRECT_CONFIRM.
                  </p>
                )}
              </div>
            </div>

            {submitError && (
              <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700 dark:border-red-900 dark:bg-red-950/50 dark:text-red-300">
                <WarningCircle
                  size={16}
                  weight="fill"
                  className="mt-0.5 shrink-0"
                  aria-hidden="true"
                />
                <span>{submitError}</span>
              </div>
            )}

            {/* Action buttons */}
            <div className="flex items-center justify-end gap-2 border-t border-border pt-4">
              <Dialog.Close
                render={
                  <Button type="button" variant="outline" size="sm">
                    Đóng
                  </Button>
                }
              />
              <Button
                type="button"
                size="sm"
                disabled={!canSubmit}
                onClick={() => void handleSubmit()}
                className="inline-flex items-center gap-1.5"
              >
                <ShieldCheck size={15} weight="bold" aria-hidden="true" />
                {submitting
                  ? "Đang nhập dữ liệu..."
                  : `Bắt đầu nhập (${parsed.records.length})`}
              </Button>
            </div>

            {/* Result summary */}
            {result && (
              <div className="space-y-3 rounded-xl border border-border bg-muted/20 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-xs font-bold text-foreground">
                    Kết quả nhập dữ liệu ({result.mode})
                  </h3>
                  <div className="flex flex-wrap items-center gap-3 text-xs">
                    <Link
                      href="/moderator/reports"
                      className="inline-flex items-center gap-1 font-medium text-sky-700 hover:underline dark:text-sky-400"
                    >
                      Mở hàng chờ kiểm duyệt
                      <ArrowRight size={12} aria-hidden="true" />
                    </Link>
                    <Link
                      href="/admin/audit-logs"
                      className="inline-flex items-center gap-1 font-medium text-sky-700 hover:underline dark:text-sky-400"
                    >
                      Xem Nhật ký Audit
                      <ArrowRight size={12} aria-hidden="true" />
                    </Link>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
                  <div className="rounded-lg border border-border bg-card p-2.5 text-center">
                    <div className="text-[11px] text-muted-foreground">
                      Tổng nhận
                    </div>
                    <div className="mt-0.5 text-base font-bold text-foreground">
                      {result.totalReceived}
                    </div>
                  </div>
                  <div className="rounded-lg border border-sky-200 bg-sky-50/70 p-2.5 text-center dark:border-sky-900 dark:bg-sky-950/40">
                    <div className="text-[11px] text-sky-700 dark:text-sky-300">
                      Chờ duyệt
                    </div>
                    <div className="mt-0.5 text-base font-bold text-sky-900 dark:text-sky-100">
                      {result.queuedForReview}
                    </div>
                  </div>
                  <div className="rounded-lg border border-emerald-200 bg-emerald-50/70 p-2.5 text-center dark:border-emerald-900 dark:bg-emerald-950/40">
                    <div className="text-[11px] text-emerald-700 dark:text-emerald-300">
                      Xác nhận ngay
                    </div>
                    <div className="mt-0.5 text-base font-bold text-emerald-900 dark:text-emerald-100">
                      {result.confirmedDirectly}
                    </div>
                  </div>
                  <div className="rounded-lg border border-violet-200 bg-violet-50/70 p-2.5 text-center dark:border-violet-900 dark:bg-violet-950/40">
                    <div className="text-[11px] text-violet-700 dark:text-violet-300">
                      Whitelist
                    </div>
                    <div className="mt-0.5 text-base font-bold text-violet-900 dark:text-violet-100">
                      {result.skippedWhitelisted}
                    </div>
                  </div>
                  <div className="rounded-lg border border-amber-200 bg-amber-50/70 p-2.5 text-center dark:border-amber-900 dark:bg-amber-950/40">
                    <div className="text-[11px] text-amber-700 dark:text-amber-300">
                      Trùng / Đã có
                    </div>
                    <div className="mt-0.5 text-base font-bold text-amber-900 dark:text-amber-100">
                      {result.skippedAlreadyConfirmed +
                        result.skippedDuplicatePending}
                    </div>
                  </div>
                  <div className="rounded-lg border border-rose-200 bg-rose-50/70 p-2.5 text-center dark:border-rose-900 dark:bg-rose-950/40">
                    <div className="text-[11px] text-rose-700 dark:text-rose-300">
                      Từ chối vai trò
                    </div>
                    <div className="mt-0.5 text-base font-bold text-rose-900 dark:text-rose-100">
                      {result.skippedInvalidOrRejectedRole}
                    </div>
                  </div>
                </div>

                {result.items.length > 0 && (
                  <div className="max-h-56 overflow-y-auto rounded-lg border border-border bg-card">
                    <table className="w-full border-collapse text-left text-xs">
                      <thead className="sticky top-0 bg-muted/60 text-[11px] font-semibold text-muted-foreground">
                        <tr>
                          <th className="px-3 py-2">Chỉ số</th>
                          <th className="px-3 py-2">Kết quả</th>
                          <th className="px-3 py-2">Mã tham chiếu</th>
                          <th className="px-3 py-2">Chi tiết</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border">
                        {result.items.map((item, idx) => {
                          const badge = OUTCOME_META[item.outcome] ?? {
                            label: item.outcome,
                            className: "border-border bg-muted text-foreground",
                          }
                          return (
                            <tr key={`${item.normalizedValue}-${idx}`}>
                              <td className="px-3 py-2 font-mono font-medium text-foreground">
                                {item.normalizedValue}
                              </td>
                              <td className="px-3 py-2">
                                <span
                                  className={cn(
                                    "inline-flex rounded-full border px-2 py-0.5 text-[11px] font-medium",
                                    badge.className
                                  )}
                                >
                                  {badge.label}
                                </span>
                              </td>
                              <td className="px-3 py-2 font-mono text-[11px] text-muted-foreground">
                                {item.reportId
                                  ? `Report #${item.reportId}`
                                  : item.confirmedIndicatorId
                                    ? `Blacklist #${item.confirmedIndicatorId}`
                                    : "—"}
                              </td>
                              <td className="px-3 py-2 text-[11px] text-muted-foreground">
                                {item.message}
                              </td>
                            </tr>
                          )
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}
          </div>
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
