"use client"

import React, { useEffect, useRef, useState } from "react"
import Link from "next/link"
import {
  Phone,
  Bank,
  Globe,
  Scales,
  MagnifyingGlass,
  PaperPlaneRight,
  CircleNotch,
  CheckCircle,
  Copy,
  ShieldCheck,
  Clock,
  XCircle,
  WarningCircle,
  Info,
  EnvelopeSimple,
  User,
} from "@phosphor-icons/react"
import { toast } from "react-toastify"
import { cn } from "@/lib/utils"
import { DisputeEvidenceSection } from "./dispute-evidence-section"
import {
  disputeUploadFiles,
  type DisputeAttachment,
} from "@/features/dispute/utils/dispute-evidence"
import { normalizeEvidencePhone } from "@/features/report/utils/evidence-ocr"
import {
  DisputeLegalRelationship,
  SubmitPublicDisputePayload,
  PublicDisputeSubmissionResponse,
  PublicDisputeTrackingResponse,
} from "@/features/dispute/types/dispute.types"
import {
  submitPublicDispute,
  trackPublicDispute,
} from "@/features/dispute/services/dispute.service"

type PublicIndicatorType = SubmitPublicDisputePayload["indicatorType"]

const INDICATOR_TYPES: {
  type: PublicIndicatorType
  label: string
  sublabel: string
  placeholder: string
  icon: React.ElementType
}[] = [
  {
    type: "PHONE",
    label: "Số điện thoại",
    sublabel: "Số tổng đài hoặc số di động chính chủ",
    placeholder: "Ví dụ: 0912443882 hoặc +84912443882",
    icon: Phone,
  },
  {
    type: "URL",
    label: "Trang web / Tên miền",
    sublabel: "Tên miền hoặc trang web doanh nghiệp",
    placeholder: "Ví dụ: domain-chinhhang.vn hoặc https://tencongty.com",
    icon: Globe,
  },
  {
    type: "BANK_ACCOUNT",
    label: "Tài khoản ngân hàng",
    sublabel: "STK ngân hàng chính chủ",
    placeholder: "Ví dụ: 000987650122",
    icon: Bank,
  },
]

const LEGAL_RELATIONSHIPS: {
  value: DisputeLegalRelationship
  title: string
  desc: string
}[] = [
  {
    value: "OWNER",
    title: "Chủ sở hữu hợp pháp",
    desc: "Cá nhân hoặc tổ chức trực tiếp sở hữu chỉ số (tên trên hợp đồng / đăng ký).",
  },
  {
    value: "LEGAL_REPRESENTATIVE",
    title: "Người đại diện theo pháp luật",
    desc: "Giám đốc, Tổng giám đốc hoặc người đại diện đứng tên trên GPKD.",
  },
  {
    value: "AUTHORIZED_REPRESENTATIVE",
    title: "Đại diện theo ủy quyền",
    desc: "Được chủ sở hữu ủy quyền bằng văn bản hoặc giấy ủy quyền hợp lệ.",
  },
]

const MAX_FILE_SIZE = 5 * 1024 * 1024
const MAX_FILES = 10
const ALLOWED_MIME_TYPES = [
  "application/pdf",
  "image/jpeg",
  "image/png",
  "image/jpg",
]
const DISPUTE_PREFILL_KEY = "scamshield.dispute-prefill"

const INPUT_TYPE_TO_INDICATOR: Partial<Record<string, PublicIndicatorType>> = {
  URL: "URL",
  PHONE: "PHONE",
  BANK_ACCOUNT: "BANK_ACCOUNT",
}

interface DisputePrefillDraft {
  inputType?: string | null
  indicatorValue?: string | null
}

function peekDisputePrefill(): DisputePrefillDraft | null {
  try {
    const raw = window.sessionStorage.getItem(DISPUTE_PREFILL_KEY)
    if (!raw) return null
    const parsed: unknown = JSON.parse(raw)
    if (!parsed || typeof parsed !== "object") return null
    return parsed as DisputePrefillDraft
  } catch {
    return null
  }
}

function clearDisputePrefill() {
  try {
    window.sessionStorage.removeItem(DISPUTE_PREFILL_KEY)
  } catch {
    // Ignore storage cleanup failures.
  }
}

function formatDateTime(value: string | null | undefined): string {
  if (!value) return "—"
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value
  return date.toLocaleString("vi-VN", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  })
}

export function PublicDisputeWorkspace() {
  const [activeTab, setActiveTab] = useState<"submit" | "track">("submit")

  // Submit form state
  const [submitterName, setSubmitterName] = useState("")
  const [submitterContact, setSubmitterContact] = useState("")
  const [indicatorType, setIndicatorType] =
    useState<PublicIndicatorType>("PHONE")
  const [indicatorValue, setIndicatorValue] = useState("")
  const [legalRelationship, setLegalRelationship] =
    useState<DisputeLegalRelationship>("OWNER")
  const [reason, setReason] = useState("")
  const [agreeTerms, setAgreeTerms] = useState(false)
  const [attachments, setAttachments] = useState<DisputeAttachment[]>([])
  const [editingFile, setEditingFile] = useState<File | null>(null)
  const protectedPhone =
    indicatorType === "PHONE" ? normalizeEvidencePhone(indicatorValue) : ""
  const uploadFiles = disputeUploadFiles(attachments, protectedPhone)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [submittedResult, setSubmittedResult] =
    useState<PublicDisputeSubmissionResponse | null>(null)

  // Tracking form state
  const [trackCode, setTrackCode] = useState("")
  const [trackToken, setTrackToken] = useState("")
  const [isTracking, setIsTracking] = useState(false)
  const [trackingResult, setTrackingResult] =
    useState<PublicDisputeTrackingResponse | null>(null)
  const [trackingError, setTrackingError] = useState<string | null>(null)
  const trackRequestIdRef = useRef(0)

  useEffect(() => {
    const prefill = peekDisputePrefill()
    if (!prefill) return
    const mappedType = prefill.inputType
      ? INPUT_TYPE_TO_INDICATOR[prefill.inputType.toUpperCase()]
      : undefined
    // The handoff is browser-only. Apply it after hydration and consume it once.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (mappedType) setIndicatorType(mappedType)
    if (prefill.indicatorValue) setIndicatorValue(prefill.indicatorValue)
    clearDisputePrefill()
  }, [])

  const selectedIndicatorMeta =
    INDICATOR_TYPES.find((item) => item.type === indicatorType) ??
    INDICATOR_TYPES[0]

  const formatFileSize = (bytes: number) => {
    if (bytes < 1024) return `${bytes} B`
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`
  }

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const selected = Array.from(e.target.files ?? [])
    e.target.value = ""
    if (!selected.length) return

    const validFiles: File[] = []
    for (const file of selected) {
      if (attachments.length + validFiles.length >= MAX_FILES) {
        toast.warning(`Tối đa ${MAX_FILES} tệp bằng chứng cho mỗi hồ sơ.`)
        break
      }
      if (!ALLOWED_MIME_TYPES.includes(file.type)) {
        toast.error(
          `Tệp "${file.name}" không được hỗ trợ. Chỉ chấp nhận PDF, JPG, PNG.`
        )
        continue
      }
      if (file.size === 0 || file.size > MAX_FILE_SIZE) {
        toast.error(`Tệp "${file.name}" vượt quá giới hạn 5MB.`)
        continue
      }
      validFiles.push(file)
    }

    if (validFiles.length > 0) {
      setAttachments((prev) => [
        ...prev,
        ...validFiles.map((file) => ({ file, description: "" })),
      ])
    }
  }

  const handleRemoveFile = (index: number) => {
    setAttachments((prev) => prev.filter((_, i) => i !== index))
  }

  const handleEvidenceDescriptionChange = (
    index: number,
    description: string
  ) => {
    setAttachments((prev) =>
      prev.map((attachment, i) =>
        i === index ? { ...attachment, description } : attachment
      )
    )
  }

  const handleRedactFile = (original: File, file: File) => {
    setAttachments((prev) =>
      prev.map((attachment) =>
        attachment.file === original
          ? { ...attachment, redaction: { file, protectedPhone } }
          : attachment
      )
    )
    setEditingFile(null)
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (isSubmitting) return
    if (editingFile || !uploadFiles) {
      toast.error(
        "Vui lòng lưu bản đã che cho tất cả ảnh đính kèm trước khi gửi."
      )
      return
    }
    if (!submitterName.trim()) {
      toast.error("Vui lòng nhập họ tên hoặc tên tổ chức.")
      return
    }
    if (!submitterContact.trim() || !submitterContact.includes("@")) {
      toast.error(
        "Vui lòng nhập địa chỉ email hợp lệ để nhận kết quả thẩm định."
      )
      return
    }
    if (!indicatorValue.trim()) {
      toast.error("Vui lòng nhập chỉ số cần khiếu nại.")
      return
    }
    if (reason.trim().length < 20) {
      toast.error("Lý do khiếu nại và giải trình cần tối thiểu 20 ký tự.")
      return
    }
    if (uploadFiles.length === 0) {
      toast.error(
        "Vui lòng đính kèm ít nhất 1 tài liệu chứng minh chính chủ (PDF, JPG, PNG)."
      )
      return
    }
    if (!agreeTerms) {
      toast.error(
        "Vui lòng xác nhận cam kết chịu trách nhiệm pháp lý trước khi gửi."
      )
      return
    }

    setIsSubmitting(true)
    try {
      const result = await submitPublicDispute(
        {
          submitterName: submitterName.trim(),
          submitterContact: submitterContact.trim(),
          indicatorType,
          indicatorValue: indicatorValue.trim(),
          legalRelationship,
          reason: reason.trim(),
          agreeTerms: true,
          evidenceDescriptions: attachments.map(
            ({ description }) => description?.trim() ?? ""
          ),
        },
        uploadFiles
      )
      setSubmittedResult(result)
      setTrackCode(result.disputeCode)
      setTrackToken(result.trackingToken)
      setAttachments([])
      toast.success(
        `Đã gửi khiếu nại ${result.disputeCode}. Vui lòng lưu lại mã theo dõi!`
      )
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : "Không thể gửi hồ sơ khiếu nại công khai."
      )
    } finally {
      setIsSubmitting(false)
    }
  }

  const handleCopy = async (text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text)
      toast.success(`Đã sao chép ${label}`)
    } catch {
      toast.error("Không thể sao chép tự động, vui lòng bôi đen và sao chép.")
    }
  }

  const handleTrackSubmit = async (e?: React.FormEvent, overrideCode?: string, overrideToken?: string) => {
    e?.preventDefault()
    const codeToQuery = (overrideCode ?? trackCode).trim()
    const tokenToQuery = (overrideToken ?? trackToken).trim()
    if (!codeToQuery || !tokenToQuery) {
      toast.error("Vui lòng nhập đầy đủ Mã hồ sơ và Mã theo dõi.")
      return
    }

    const requestId = ++trackRequestIdRef.current
    setIsTracking(true)
    setTrackingError(null)
    try {
      const result = await trackPublicDispute(codeToQuery, tokenToQuery)
      if (trackRequestIdRef.current !== requestId) return
      setTrackingResult(result)
    } catch (err) {
      if (trackRequestIdRef.current !== requestId) return
      setTrackingResult(null)
      const message =
        err instanceof Error
          ? err.message
          : "Không tìm thấy hồ sơ khiếu nại hoặc mã theo dõi không chính xác."
      setTrackingError(message)
    } finally {
      if (trackRequestIdRef.current === requestId) {
        setIsTracking(false)
      }
    }
  }

  const resetForm = () => {
    setSubmittedResult(null)
    setIndicatorValue("")
    setReason("")
    setAttachments([])
    setEditingFile(null)
    setAgreeTerms(false)
  }

  return (
    <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6 lg:py-12">
      {/* Header */}
      <div className="mb-8 space-y-3 text-center">
        <div className="inline-flex items-center gap-2 rounded-full border border-blue-200 bg-blue-50 px-3.5 py-1 text-xs font-semibold text-blue-700 dark:border-blue-800/50 dark:bg-blue-950/50 dark:text-blue-300">
          <Scales weight="bold" className="text-sm" />
          <span>Cổng Khiếu Nại & Giải Tỏa Công Khai</span>
        </div>
        <h1 className="font-heading text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl dark:text-white">
          Khiếu nại gắn nhãn nhầm không cần tài khoản
        </h1>
        <p className="mx-auto max-w-2xl text-sm text-slate-600 dark:text-slate-400">
          Chủ sở hữu số điện thoại, tên miền hoặc tài khoản bị gắn cảnh
          báo nhầm trên danh sách công khai có thể gửi bằng chứng xác minh chính
          chủ trực tiếp tại đây. Kết quả thẩm định sẽ được gửi về email liên hệ
          và tra cứu công khai qua mã hồ sơ.
        </p>
      </div>

      {/* Mode Switch Tabs */}
      <div className="mb-6 flex justify-center">
        <div className="inline-flex rounded-xl border border-slate-200 bg-slate-100 p-1 dark:border-slate-800 dark:bg-slate-900">
          <button
            type="button"
            onClick={() => setActiveTab("submit")}
            className={cn(
              "inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold transition-all",
              activeTab === "submit"
                ? "bg-white text-slate-900 shadow-sm dark:bg-slate-800 dark:text-white"
                : "text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
            )}
          >
            <Scales weight="bold" className="text-base" />
            Gửi khiếu nại mới
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("track")}
            className={cn(
              "inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold transition-all",
              activeTab === "track"
                ? "bg-white text-slate-900 shadow-sm dark:bg-slate-800 dark:text-white"
                : "text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
            )}
          >
            <MagnifyingGlass weight="bold" className="text-base" />
            Tra cứu trạng thái hồ sơ
          </button>
        </div>
      </div>

      {/* TAB 1: PUBLIC SUBMIT */}
      {activeTab === "submit" && (
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8 dark:border-slate-800 dark:bg-slate-900/80">
          {submittedResult ? (
            <div className="space-y-6">
              <div className="flex flex-col items-center space-y-3 text-center">
                <div className="flex h-14 w-14 items-center justify-center rounded-full bg-emerald-100 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-400">
                  <CheckCircle weight="fill" className="text-3xl" />
                </div>
                <h2 className="text-xl font-bold text-slate-900 dark:text-white">
                  Đã tiếp nhận hồ sơ khiếu nại công khai
                </h2>
                <p className="max-w-lg text-sm text-slate-600 dark:text-slate-400">
                  Hồ sơ đối với chỉ số{" "}
                  <strong className="text-slate-900 dark:text-white">
                    {submittedResult.indicatorValue}
                  </strong>{" "}
                  đã được chuyển tới hàng chờ thẩm định của Kiểm duyệt viên /
                  Quản trị viên. Kết quả sẽ được gửi qua email{" "}
                  <strong>{submittedResult.submitterContactMasked}</strong>.
                </p>
              </div>

              <div className="space-y-3 rounded-xl border border-amber-200 bg-amber-50/80 p-5 dark:border-amber-800/50 dark:bg-amber-950/30">
                <div className="flex items-center gap-2 text-sm font-bold text-amber-900 dark:text-amber-200">
                  <WarningCircle weight="fill" className="text-lg text-amber-600" />
                  <span>
                    Quan trọng: Lưu lại Mã hồ sơ & Mã theo dõi (chỉ hiển thị một lần)
                  </span>
                </div>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="flex items-center justify-between rounded-lg border border-amber-200/80 bg-white px-4 py-3 dark:border-amber-800/40 dark:bg-slate-900">
                    <div>
                      <div className="text-[11px] font-medium text-slate-500 uppercase">
                        Mã hồ sơ
                      </div>
                      <div className="font-mono text-base font-bold text-slate-900 dark:text-white">
                        {submittedResult.disputeCode}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        void handleCopy(submittedResult.disputeCode, "mã hồ sơ")
                      }
                      className="rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                      title="Sao chép mã hồ sơ"
                    >
                      <Copy size={16} />
                    </button>
                  </div>
                  <div className="flex items-center justify-between rounded-lg border border-amber-200/80 bg-white px-4 py-3 dark:border-amber-800/40 dark:bg-slate-900">
                    <div className="min-w-0 pr-2">
                      <div className="text-[11px] font-medium text-slate-500 uppercase">
                        Mã theo dõi bí mật
                      </div>
                      <div className="truncate font-mono text-sm font-bold text-slate-900 dark:text-white">
                        {submittedResult.trackingToken}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        void handleCopy(
                          submittedResult.trackingToken,
                          "mã theo dõi"
                        )
                      }
                      className="shrink-0 rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                      title="Sao chép mã theo dõi"
                    >
                      <Copy size={16} />
                    </button>
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={() => {
                    setActiveTab("track")
                    void handleTrackSubmit(
                      undefined,
                      submittedResult.disputeCode,
                      submittedResult.trackingToken
                    )
                  }}
                  className="inline-flex items-center gap-2 rounded-xl bg-slate-900 px-5 py-2.5 text-sm font-semibold text-white hover:bg-slate-800 dark:bg-white dark:text-slate-900 dark:hover:bg-slate-200"
                >
                  <MagnifyingGlass weight="bold" />
                  Xem trạng thái hồ sơ ngay
                </button>
                <button
                  type="button"
                  onClick={resetForm}
                  className="inline-flex items-center gap-2 rounded-xl border border-slate-300 px-5 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                >
                  Gửi khiếu nại khác
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={(e) => void handleSubmit(e)} className="space-y-7">
              <div className="flex items-start gap-3 rounded-xl border border-blue-200 bg-blue-50/70 p-4 text-xs text-blue-900 dark:border-blue-800/40 dark:bg-blue-950/30 dark:text-blue-200">
                <Info weight="fill" className="mt-0.5 shrink-0 text-base text-blue-600" />
                <div className="space-y-1">
                  <p className="font-semibold">
                    Chỉ áp dụng cho chỉ số đang nằm trong danh sách cảnh báo
                    công khai.
                  </p>
                  <p className="text-blue-800/90 dark:text-blue-300/90">
                    Nếu bạn đã có tài khoản ScamShield, bạn có thể{" "}
                    <Link
                      href="/login"
                      className="font-semibold underline hover:text-blue-600"
                    >
                      đăng nhập
                    </Link>{" "}
                    để lưu bản nháp và nhận thông báo trực tiếp trên hệ thống.
                  </p>
                </div>
              </div>

              {/* Section 1: Contact Information */}
              <div className="space-y-4">
                <div className="flex items-center gap-2">
                  <span className="flex h-6 w-6 items-center justify-center rounded-full bg-slate-900 text-xs font-bold text-white dark:bg-white dark:text-slate-900">
                    1
                  </span>
                  <h2 className="text-sm font-bold tracking-wider text-slate-900 uppercase dark:text-white">
                    Thông Tin Chủ Thể Khiếu Nại
                  </h2>
                </div>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <label
                      htmlFor="public-submitter-name"
                      className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300"
                    >
                      <User size={14} />
                      Họ tên hoặc Tên tổ chức <span className="text-red-500">*</span>
                    </label>
                    <input
                      id="public-submitter-name"
                      type="text"
                      value={submitterName}
                      onChange={(e) => setSubmitterName(e.target.value)}
                      placeholder="VD: Nguyễn Văn A hoặc Công ty TNHH ABC"
                      maxLength={150}
                      required
                      className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label
                      htmlFor="public-submitter-email"
                      className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300"
                    >
                      <EnvelopeSimple size={14} />
                      Email nhận kết quả thẩm định <span className="text-red-500">*</span>
                    </label>
                    <input
                      id="public-submitter-email"
                      type="email"
                      value={submitterContact}
                      onChange={(e) => setSubmitterContact(e.target.value)}
                      placeholder="VD: owner@company.vn"
                      maxLength={255}
                      required
                      className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                    />
                  </div>
                </div>
              </div>

              {/* Section 2: Target Indicator */}
              <div className="space-y-4">
                <div className="flex items-center gap-2">
                  <span className="flex h-6 w-6 items-center justify-center rounded-full bg-slate-900 text-xs font-bold text-white dark:bg-white dark:text-slate-900">
                    2
                  </span>
                  <h2 className="text-sm font-bold tracking-wider text-slate-900 uppercase dark:text-white">
                    Đối Tượng Bị Gắn Cảnh Báo Nhầm
                  </h2>
                </div>
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                  {INDICATOR_TYPES.map((item) => {
                    const Icon = item.icon
                    const active = indicatorType === item.type
                    return (
                      <button
                        key={item.type}
                        type="button"
                        aria-pressed={active}
                        onClick={() => setIndicatorType(item.type)}
                        className={cn(
                          "flex flex-col items-start gap-1 rounded-xl border p-3 text-left transition-all",
                          active
                            ? "border-blue-600 bg-blue-50/70 text-blue-900 ring-1 ring-blue-600 dark:border-blue-500 dark:bg-blue-950/40 dark:text-blue-200"
                            : "border-slate-200 bg-white text-slate-700 hover:border-slate-300 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-300"
                        )}
                      >
                        <Icon
                          weight={active ? "fill" : "regular"}
                          className={cn(
                            "text-lg",
                            active ? "text-blue-600 dark:text-blue-400" : "text-slate-500"
                          )}
                        />
                        <span className="text-xs font-bold">{item.label}</span>
                        <span className="text-[11px] text-slate-500 dark:text-slate-400">
                          {item.sublabel}
                        </span>
                      </button>
                    )
                  })}
                </div>
                <div className="space-y-1.5">
                  <label
                    htmlFor="public-indicator-value"
                    className="text-xs font-semibold text-slate-700 dark:text-slate-300"
                  >
                    Giá trị {selectedIndicatorMeta.label} <span className="text-red-500">*</span>
                  </label>
                  <input
                    id="public-indicator-value"
                    type="text"
                    value={indicatorValue}
                    onChange={(e) => setIndicatorValue(e.target.value)}
                    placeholder={selectedIndicatorMeta.placeholder}
                    maxLength={255}
                    required
                    className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                  />
                </div>
              </div>

              {/* Section 3: Legal Relationship & Reason */}
              <div className="space-y-4">
                <div className="flex items-center gap-2">
                  <span className="flex h-6 w-6 items-center justify-center rounded-full bg-slate-900 text-xs font-bold text-white dark:bg-white dark:text-slate-900">
                    3
                  </span>
                  <h2 className="text-sm font-bold tracking-wider text-slate-900 uppercase dark:text-white">
                    Quan Hệ Pháp Lý & Giải Trình
                  </h2>
                </div>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  {LEGAL_RELATIONSHIPS.map((rel) => {
                    const active = legalRelationship === rel.value
                    return (
                      <button
                        key={rel.value}
                        type="button"
                        aria-pressed={active}
                        onClick={() => setLegalRelationship(rel.value)}
                        className={cn(
                          "rounded-xl border p-3.5 text-left transition-all",
                          active
                            ? "border-blue-600 bg-blue-50/70 ring-1 ring-blue-600 dark:border-blue-500 dark:bg-blue-950/40"
                            : "border-slate-200 bg-white hover:border-slate-300 dark:border-slate-800 dark:bg-slate-950"
                        )}
                      >
                        <div className="text-xs font-bold text-slate-900 dark:text-white">
                          {rel.title}
                        </div>
                        <p className="mt-1 text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
                          {rel.desc}
                        </p>
                      </button>
                    )
                  })}
                </div>
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label
                      htmlFor="public-dispute-reason"
                      className="text-xs font-semibold text-slate-700 dark:text-slate-300"
                    >
                      Lý do khiếu nại và giải trình chi tiết{" "}
                      <span className="text-red-500">*</span>
                    </label>
                    <span className="text-[11px] text-slate-500">
                      {reason.trim().length}/20+ ký tự
                    </span>
                  </div>
                  <textarea
                    id="public-dispute-reason"
                    rows={4}
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                    placeholder="Trình bày rõ nguồn gốc sở hữu hợp pháp, lý do bị gắn nhãn nhầm và nội dung các tài liệu đính kèm (tối thiểu 20 ký tự)..."
                    maxLength={10000}
                    required
                    className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                  />
                </div>
              </div>

              {/* Section 4: Evidence Upload (Reused with ND 147/2024 & 163/2024 masking guidance) */}
              <DisputeEvidenceSection
                indicatorType={indicatorType}
                indicatorLabel={selectedIndicatorMeta.label}
                attachments={attachments}
                protectedPhone={protectedPhone}
                editingFile={editingFile}
                onEditFile={setEditingFile}
                onRedactFile={handleRedactFile}
                busy={isSubmitting}
                onEvidenceDescriptionChange={handleEvidenceDescriptionChange}
                maxFiles={MAX_FILES}
                onFileChange={handleFileChange}
                onRemoveFile={handleRemoveFile}
                formatFileSize={formatFileSize}
              />

              {/* Section 5: Declaration & Submit */}
              <div className="space-y-4 border-t border-slate-200 pt-5 dark:border-slate-800">
                <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-950/60">
                  <input
                    type="checkbox"
                    checked={agreeTerms}
                    onChange={(e) => setAgreeTerms(e.target.checked)}
                    className="mt-0.5 h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                  />
                  <span className="text-xs leading-relaxed text-slate-700 dark:text-slate-300">
                    Tôi cam kết thông tin kê khai và tài liệu chứng minh chính
                    chủ đính kèm là trung thực, hợp pháp và hoàn toàn chịu trách
                    nhiệm trước pháp luật nếu cố tình cung cấp tài liệu giả mạo.
                  </span>
                </label>

                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={
                      isSubmitting || Boolean(editingFile) || !uploadFiles
                    }
                    className="inline-flex items-center gap-2 rounded-xl bg-slate-900 px-6 py-3 text-sm font-semibold text-white transition-all hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-60 dark:bg-white dark:text-slate-900 dark:hover:bg-slate-200"
                  >
                    {isSubmitting ? (
                      <>
                        <CircleNotch className="animate-spin text-base" />
                        Đang gửi hồ sơ...
                      </>
                    ) : (
                      <>
                        <PaperPlaneRight weight="bold" className="text-base" />
                        Gửi hồ sơ khiếu nại công khai
                      </>
                    )}
                  </button>
                </div>
              </div>
            </form>
          )}
        </div>
      )}

      {/* TAB 2: PUBLIC TRACKING */}
      {activeTab === "track" && (
        <div className="space-y-6 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8 dark:border-slate-800 dark:bg-slate-900/80">
          <form
            onSubmit={(e) => void handleTrackSubmit(e)}
            className="grid grid-cols-1 gap-4 sm:grid-cols-12"
          >
            <div className="space-y-1.5 sm:col-span-4">
              <label
                htmlFor="track-dispute-code"
                className="text-xs font-semibold text-slate-700 dark:text-slate-300"
              >
                Mã hồ sơ
              </label>
              <input
                id="track-dispute-code"
                type="text"
                value={trackCode}
                onChange={(e) => setTrackCode(e.target.value)}
                placeholder="VD: DSP-41"
                required
                className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 font-mono text-sm text-slate-900 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              />
            </div>
            <div className="space-y-1.5 sm:col-span-5">
              <label
                htmlFor="track-dispute-token"
                className="text-xs font-semibold text-slate-700 dark:text-slate-300"
              >
                Mã theo dõi bí mật
              </label>
              <input
                id="track-dispute-token"
                type="text"
                value={trackToken}
                onChange={(e) => setTrackToken(e.target.value)}
                placeholder="Nhập 24 ký tự mã theo dõi"
                required
                className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 font-mono text-sm text-slate-900 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              />
            </div>
            <div className="flex items-end sm:col-span-3">
              <button
                type="submit"
                disabled={isTracking}
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-60 dark:bg-white dark:text-slate-900 dark:hover:bg-slate-200"
              >
                {isTracking ? (
                  <CircleNotch className="animate-spin text-base" />
                ) : (
                  <MagnifyingGlass weight="bold" className="text-base" />
                )}
                Tra cứu
              </button>
            </div>
          </form>

          {trackingError && (
            <div className="flex items-center gap-2.5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-300">
              <XCircle weight="fill" className="shrink-0 text-lg" />
              <span>{trackingError}</span>
            </div>
          )}

          {trackingResult && (
            <div className="space-y-4 rounded-xl border border-slate-200 bg-slate-50/70 p-5 dark:border-slate-800 dark:bg-slate-950/60">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-4 dark:border-slate-800">
                <div>
                  <div className="text-xs font-medium text-slate-500">
                    Mã hồ sơ: <strong className="font-mono">{trackingResult.disputeCode}</strong>
                  </div>
                  <div className="mt-0.5 text-lg font-bold text-slate-900 dark:text-white">
                    {trackingResult.indicatorValue || "—"}
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={cn(
                      "inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold",
                      trackingResult.status === "APPROVED"
                        ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300"
                        : trackingResult.status === "REJECTED"
                          ? "bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-300"
                          : "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300"
                    )}
                  >
                    {trackingResult.status === "APPROVED" ? (
                      <CheckCircle weight="fill" />
                    ) : trackingResult.status === "REJECTED" ? (
                      <XCircle weight="fill" />
                    ) : (
                      <Clock weight="fill" />
                    )}
                    {trackingResult.status === "APPROVED"
                      ? "Đã chấp thuận"
                      : trackingResult.status === "REJECTED"
                        ? "Bị từ chối"
                        : "Đang thẩm định"}
                  </span>
                  {trackingResult.blacklistStatus && (
                    <span
                      className={cn(
                        "inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold",
                        trackingResult.blacklistStatus === "RETRACTED"
                          ? "bg-blue-100 text-blue-800 dark:bg-blue-950 dark:text-blue-300"
                          : "bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-300"
                      )}
                    >
                      <ShieldCheck weight="fill" />
                      {trackingResult.blacklistStatus === "RETRACTED"
                        ? "Đã gỡ khỏi danh sách cảnh báo"
                        : "Đang trong danh sách cảnh báo"}
                    </span>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 text-xs sm:grid-cols-3">
                <div>
                  <span className="text-slate-500">Ngày tiếp nhận:</span>
                  <div className="mt-0.5 font-semibold text-slate-900 dark:text-white">
                    {formatDateTime(trackingResult.createdAt)}
                  </div>
                </div>
                <div>
                  <span className="text-slate-500">Bằng chứng đính kèm:</span>
                  <div className="mt-0.5 font-semibold text-slate-900 dark:text-white">
                    {trackingResult.evidenceCount} tệp
                  </div>
                </div>
                <div>
                  <span className="text-slate-500">Thời điểm hoàn tất:</span>
                  <div className="mt-0.5 font-semibold text-slate-900 dark:text-white">
                    {formatDateTime(trackingResult.resolvedAt)}
                  </div>
                </div>
              </div>

              {trackingResult.progressMessage && (
                <div className="rounded-lg border border-slate-200 bg-white px-4 py-3 text-xs text-slate-700 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300">
                  <strong>Trạng thái hiện tại:</strong> {trackingResult.progressMessage}
                </div>
              )}

              {trackingResult.resolutionReason && (
                <div className="rounded-lg border border-blue-200 bg-blue-50/70 px-4 py-3 text-xs text-blue-900 dark:border-blue-900/50 dark:bg-blue-950/30 dark:text-blue-200">
                  <strong>Kết luận thẩm định:</strong> {trackingResult.resolutionReason}
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  )
}
