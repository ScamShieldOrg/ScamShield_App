"use client"

import React, { useEffect, useState, useRef } from "react"
import {
  Phone,
  Bank,
  Globe,
  Tag,
  UploadSimple,
  Trash,
  FilePdf,
  FileImage,
  FloppyDisk,
  PaperPlaneRight,
  CircleNotch,
  Info,
  CheckCircle,
  ShieldCheck,
} from "@phosphor-icons/react"
import { toast } from "react-toastify"
import { cn } from "@/lib/utils"
import { useScamCheckTheme } from "@/components/features/check/scam-check-theme"
import {
  DisputeIndicatorType,
  DisputeLegalRelationship,
} from "@/features/dispute/types/dispute.types"
import {
  submitDispute,
  createDisputeDraft,
} from "@/features/dispute/services/dispute.service"

interface DisputeSubmissionFormProps {
  onSuccess?: () => void
  incident?: {
    id: number
    indicatorType: DisputeIndicatorType
    indicatorValue: string
  }
}

const INDICATOR_TYPES: {
  type: DisputeIndicatorType
  label: string
  sublabel: string
  placeholder: string
  icon: React.ElementType
}[] = [
  {
    type: "PHONE",
    label: "Số điện thoại",
    sublabel: "Hotline, số di động chính chủ",
    placeholder: "Ví dụ: 0912348899 hoặc +84912348899",
    icon: Phone,
  },
  {
    type: "BANK_ACCOUNT",
    label: "Tài khoản ngân hàng",
    sublabel: "STK ngân hàng chính chủ",
    placeholder: "Ví dụ: 190362198888 hoặc STK Vietcombank",
    icon: Bank,
  },
  {
    type: "URL",
    label: "Website / Tên miền",
    sublabel: "Domain, website doanh nghiệp",
    placeholder: "Ví dụ: domain-chinhhang.vn hoặc https://tencongty.com",
    icon: Globe,
  },
  {
    type: "BRANDNAME",
    label: "SMS Brandname",
    sublabel: "Tên thương hiệu gửi tin SMS",
    placeholder: "Ví dụ: VIETINBANK, SHOPEE, LAZADA...",
    icon: Tag,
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

const MAX_FILE_SIZE = 5 * 1024 * 1024 // 5MB
const MAX_FILES = 10
const ALLOWED_MIME_TYPES = [
  "application/pdf",
  "image/jpeg",
  "image/png",
  "image/jpg",
]

/** Keep in sync with `DISPUTE_PREFILL_KEY` in the check action bar. */
const DISPUTE_PREFILL_KEY = "scamshield.dispute-prefill"

/** Only an indicator can be disputed, so free-form text maps to nothing. */
const INPUT_TYPE_TO_INDICATOR: Record<string, DisputeIndicatorType> = {
  URL: "URL",
  PHONE: "PHONE",
  BANK_ACCOUNT: "BANK_ACCOUNT",
}

/** Draft written by the check result action bar before navigating here. */
interface DisputePrefillDraft {
  scanId?: string | null
  checkId?: number | null
  inputType?: string | null
  indicatorValue?: string | null
}

/**
 * Reads the draft without consuming it, so the form can seed its fields during
 * the first render. `clearDisputePrefill` drops it once the form has mounted.
 */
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

/** One-shot hand-off: never re-apply stale context on a later visit. */
function clearDisputePrefill() {
  try {
    window.sessionStorage.removeItem(DISPUTE_PREFILL_KEY)
  } catch {
    // Private mode or a blocked storage API: there is nothing to clear.
  }
}

function indicatorTypeFromInputType(value: string | null | undefined) {
  if (!value) return null
  return INPUT_TYPE_TO_INDICATOR[value] ?? null
}

export function DisputeSubmissionForm({
  onSuccess,
  incident,
}: DisputeSubmissionFormProps) {
  const { theme } = useScamCheckTheme()
  // The check action bar hands a one-shot draft over in `sessionStorage`. It is
  // read during the first render - never inside an effect - so the fields are
  // seeded without cascading re-renders.
  const [prefillDraft] = useState(() => peekDisputePrefill())
  const [indicatorType, setIndicatorType] = useState<DisputeIndicatorType>(
    () =>
      incident?.indicatorType ??
      indicatorTypeFromInputType(prefillDraft?.inputType) ??
      "PHONE"
  )
  // Only the disputed target is carried over. The reason box stays empty on
  // purpose: it is the user's own legal declaration, not a summary of the
  // automated verdict.
  const [indicatorValue, setIndicatorValue] = useState(
    () => incident?.indicatorValue ?? prefillDraft?.indicatorValue?.trim() ?? ""
  )
  const [legalRelationship, setLegalRelationship] =
    useState<DisputeLegalRelationship>("OWNER")
  const [reason, setReason] = useState("")
  const [agreeTerms, setAgreeTerms] = useState(false)
  const [files, setFiles] = useState<File[]>([])

  const [isSubmitting, setIsSubmitting] = useState(false)
  const [isSavingDraft, setIsSavingDraft] = useState(false)

  const fileInputRef = useRef<HTMLInputElement | null>(null)

  // The draft was already rendered into the fields above; drop it now so a
  // later visit starts clean.
  useEffect(() => {
    if (prefillDraft) clearDisputePrefill()
    // `prefillDraft` never changes after the first render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const activeIndicatorConfig =
    INDICATOR_TYPES.find((t) => t.type === indicatorType) || INDICATOR_TYPES[0]

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!e.target.files) return
    const incomingFiles = Array.from(e.target.files)

    // Check quantity limit
    if (files.length + incomingFiles.length > MAX_FILES) {
      toast.error(`Mỗi hồ sơ chỉ được đính kèm tối đa ${MAX_FILES} tài liệu.`)
      return
    }

    const validNewFiles: File[] = []
    for (const file of incomingFiles) {
      if (file.size > MAX_FILE_SIZE) {
        toast.error(`Tệp "${file.name}" vượt quá dung lượng tối đa 5MB.`)
        continue
      }
      if (!ALLOWED_MIME_TYPES.includes(file.type)) {
        toast.error(
          `Tệp "${file.name}" không hợp lệ. Chỉ chấp nhận định dạng PDF, JPG, PNG.`
        )
        continue
      }
      validNewFiles.push(file)
    }

    setFiles((prev) => [...prev, ...validNewFiles])
    if (fileInputRef.current) fileInputRef.current.value = ""
  }

  const handleRemoveFile = (index: number) => {
    setFiles((prev) => prev.filter((_, i) => i !== index))
  }

  const formatFileSize = (bytes: number) => {
    if (bytes < 1024) return `${bytes} B`
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
  }

  // Handle Save Draft
  const handleSaveDraft = async () => {
    setIsSavingDraft(true)
    try {
      await createDisputeDraft(
        {
          indicatorType,
          indicatorValue: indicatorValue.trim() || undefined,
          legalRelationship,
          reason: reason.trim() || undefined,
        },
        files
      )
      toast.success("Đã lưu bản nháp thành công! Bạn có thể xem và nộp sau.")
      if (onSuccess) onSuccess()
    } catch (err: unknown) {
      const message =
        err instanceof Error
          ? err.message
          : "Không thể lưu bản nháp. Vui lòng thử lại!"
      toast.error(message)
    } finally {
      setIsSavingDraft(false)
    }
  }

  // Handle Submit Formal Dispute
  const handleSubmitDispute = async (e: React.FormEvent) => {
    e.preventDefault()

    if (!indicatorValue.trim()) {
      toast.warning("Vui lòng nhập chỉ số cần khiếu nại giải tỏa.")
      return
    }

    if (reason.trim().length < 10) {
      toast.warning("Lý do khiếu nại và giải trình phải có tối thiểu 10 ký tự.")
      return
    }

    if (files.length === 0) {
      toast.warning(
        "Vui lòng tải lên ít nhất một tài liệu chứng minh chính chủ (PDF/Ảnh)."
      )
      return
    }

    if (!agreeTerms) {
      toast.warning(
        "Bạn cần đồng ý với điều khoản cam kết trước khi gửi hồ sơ khiếu nại."
      )
      return
    }

    setIsSubmitting(true)
    try {
      const res = await submitDispute(
        {
          confirmedIndicatorId: incident?.id,
          indicatorType,
          indicatorValue: indicatorValue.trim(),
          legalRelationship,
          reason: reason.trim(),
          agreeTerms: true,
        },
        files
      )

      toast.success(
        `Hồ sơ khiếu nại ${res.disputeCode || ""} đã được gửi thành công và đang chờ thẩm định!`
      )

      // Reset form
      setIndicatorValue("")
      setReason("")
      setFiles([])
      setAgreeTerms(false)

      if (onSuccess) onSuccess()
    } catch (err: unknown) {
      const message =
        err instanceof Error
          ? err.message
          : "Không thể gửi hồ sơ khiếu nại. Vui lòng thử lại!"
      toast.error(message)
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <form
      onSubmit={handleSubmitDispute}
      className={cn(
        "space-y-8 rounded-2xl border p-6 md:p-8",
        theme.surfaceCard
      )}
    >
      {/* Eligibility & Intro alert */}
      <div className="space-y-3 rounded-xl border border-blue-200 bg-blue-50/70 p-5 dark:border-blue-800/40 dark:bg-blue-900/20">
        <div className="flex items-start gap-3">
          <Info
            weight="fill"
            className="mt-0.5 shrink-0 text-xl text-blue-600 dark:text-blue-400"
          />
          <div className="space-y-1 text-xs leading-relaxed text-slate-700 dark:text-slate-300">
            <p className="text-sm font-bold text-slate-900 dark:text-white">
              Quy định về đối tượng và phạm vi tiếp nhận khiếu nại minh oan
              (Dispute):
            </p>
            <p>
              Hệ thống chỉ tiếp nhận khiếu nại cho các chỉ số (SĐT, Website,
              STK, Brandname) đang bị gắn cờ trong danh sách đen (Blacklist). Hồ
              sơ sẽ được Hội đồng chuyên gia đối soát với cơ quan chức năng
              (A05/NCSC, Cục Viễn thông, VNNIC, Ngân hàng) trong tối đa 48 giờ.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-2.5 pt-1 text-xs md:grid-cols-2">
          <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 dark:border-emerald-800/40 dark:bg-emerald-950/30">
            <span className="mb-1 flex items-center gap-1.5 font-bold text-emerald-800 dark:text-emerald-300">
              <CheckCircle weight="fill" className="text-sm" /> Trường hợp ĐƯỢC
              khiếu nại:
            </span>
            <ul className="list-inside list-disc space-y-0.5 text-[11px] text-slate-600 dark:text-slate-300">
              <li>
                Chủ sở hữu hợp pháp bị người khác báo cáo nhầm số điện thoại /
                STK.
              </li>
              <li>
                Doanh nghiệp có website chính chủ bị đối tượng xấu mạo danh lừa
                đảo.
              </li>
              <li>
                Cá nhân/tổ chức có đầy đủ giấy tờ chứng minh quyền sở hữu hợp
                pháp.
              </li>
            </ul>
          </div>
          <div className="rounded-lg border border-rose-200 bg-rose-50 p-3 dark:border-rose-800/40 dark:bg-rose-950/30">
            <span className="mb-1 flex items-center gap-1.5 font-bold text-rose-800 dark:text-rose-300">
              <Info weight="fill" className="text-sm" /> Trường hợp KHÔNG khiếu
              nại:
            </span>
            <ul className="list-inside list-disc space-y-0.5 text-[11px] text-slate-600 dark:text-slate-300">
              <li>
                Nạn nhân bị lừa đảo muốn tố cáo (vui lòng sử dụng tính năng{" "}
                <strong>Báo cáo</strong>).
              </li>
              <li>
                Người dùng thứ ba không có giấy tờ sở hữu hợp pháp đối với chỉ
                số.
              </li>
              <li>
                Hành vi lừa đảo có thật đang bị cộng đồng và cơ quan chức năng
                cảnh báo.
              </li>
            </ul>
          </div>
        </div>
      </div>

      {/* STEP 1: Loại chỉ số */}
      <div className="space-y-3">
        <div className="flex items-center gap-2">
          <span className="flex h-6 w-6 items-center justify-center rounded-full bg-slate-900 text-xs font-bold text-white dark:bg-white dark:text-slate-900">
            1
          </span>
          <h3 className="text-sm font-bold tracking-wider text-slate-900 uppercase dark:text-white">
            Chọn Loại Chỉ Số Cần Khiếu Nại
          </h3>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 md:grid-cols-4">
          {INDICATOR_TYPES.map((item) => {
            const Icon = item.icon
            const isSelected = indicatorType === item.type
            return (
              <button
                key={item.type}
                type="button"
                disabled={Boolean(incident)}
                onClick={() => setIndicatorType(item.type)}
                className={cn(
                  "relative flex flex-col items-start overflow-hidden rounded-xl border p-4 text-left transition-all",
                  isSelected
                    ? "border-blue-600 bg-blue-50/50 shadow-sm ring-1 ring-blue-600 dark:border-blue-400 dark:bg-blue-950/30 dark:ring-blue-400"
                    : "border-slate-200 bg-white hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900 dark:hover:border-slate-700"
                )}
              >
                <div
                  className={cn(
                    "mb-3 flex h-9 w-9 items-center justify-center rounded-lg",
                    isSelected
                      ? "bg-blue-600 text-white dark:bg-blue-500"
                      : "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300"
                  )}
                >
                  <Icon weight="bold" className="text-lg" />
                </div>
                <div className="text-xs font-bold text-slate-900 dark:text-white">
                  {item.label}
                </div>
                <div className="mt-0.5 line-clamp-1 text-[11px] text-slate-500 dark:text-slate-400">
                  {item.sublabel}
                </div>
                {isSelected && (
                  <div className="absolute top-2.5 right-2.5 text-blue-600 dark:text-blue-400">
                    <CheckCircle weight="fill" className="text-base" />
                  </div>
                )}
              </button>
            )
          })}
        </div>
      </div>

      {/* STEP 2: Giá trị chỉ số & Quan hệ pháp lý */}
      <div className="space-y-4">
        <div className="flex items-center gap-2">
          <span className="flex h-6 w-6 items-center justify-center rounded-full bg-slate-900 text-xs font-bold text-white dark:bg-white dark:text-slate-900">
            2
          </span>
          <h3 className="text-sm font-bold tracking-wider text-slate-900 uppercase dark:text-white">
            Thông Tin Chỉ Số & Quan Hệ Pháp Lý
          </h3>
        </div>

        <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
          {/* Indicator Value Input */}
          <div className="space-y-2">
            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
              Giá trị {activeIndicatorConfig.label}{" "}
              <span className="text-red-500">*</span>
            </label>
            <div className="relative">
              <input
                type="text"
                required
                value={indicatorValue}
                readOnly={Boolean(incident)}
                onChange={(e) => setIndicatorValue(e.target.value)}
                placeholder={activeIndicatorConfig.placeholder}
                className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-medium text-slate-900 focus:ring-2 focus:ring-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Backend sẽ đối chiếu giá trị này với cơ sở dữ liệu Blacklist đang
              hiệu lực.
            </p>
          </div>

          {/* Legal Relationship Select */}
          <div className="space-y-2">
            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
              Tư cách pháp lý của bạn với chỉ số{" "}
              <span className="text-red-500">*</span>
            </label>
            <div className="space-y-2">
              {LEGAL_RELATIONSHIPS.map((rel) => (
                <label
                  key={rel.value}
                  className={cn(
                    "flex cursor-pointer items-start gap-3 rounded-lg border p-2.5 transition-all",
                    legalRelationship === rel.value
                      ? "border-blue-500 bg-blue-50/40 dark:border-blue-400 dark:bg-blue-950/20"
                      : "border-slate-200 hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-800/50"
                  )}
                >
                  <input
                    type="radio"
                    name="legalRelationship"
                    value={rel.value}
                    checked={legalRelationship === rel.value}
                    onChange={() => setLegalRelationship(rel.value)}
                    className="mt-0.5 text-blue-600 focus:ring-blue-500"
                  />
                  <div>
                    <div className="text-xs font-bold text-slate-900 dark:text-white">
                      {rel.title}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                      {rel.desc}
                    </div>
                  </div>
                </label>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* STEP 3: Lý do khiếu nại & Giải trình */}
      <div className="space-y-3">
        <div className="flex items-center gap-2">
          <span className="flex h-6 w-6 items-center justify-center rounded-full bg-slate-900 text-xs font-bold text-white dark:bg-white dark:text-slate-900">
            3
          </span>
          <h3 className="text-sm font-bold tracking-wider text-slate-900 uppercase dark:text-white">
            Nội Dung Giải Trình & Lý Do Khiếu Nại
          </h3>
        </div>

        <div className="space-y-1.5">
          <textarea
            required
            rows={4}
            maxLength={10000}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="Mô tả chi tiết nguyên nhân chỉ số bị nhầm lẫn, hoàn cảnh phát sinh (ví dụ: bị đối tượng xấu mạo danh, hotline CSKH chính thống, giấy phép cung cấp dịch vụ viễn thông...)"
            className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-3 text-sm leading-relaxed font-medium text-slate-900 focus:ring-2 focus:ring-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
          />
          <div className="flex items-center justify-between text-[11px] text-slate-400">
            <span>Tối thiểu 10 ký tự, tối đa 10.000 ký tự</span>
            <span>{reason.length}/10.000 ký tự</span>
          </div>
        </div>
      </div>

      {/* STEP 4: Bằng chứng & Tài liệu đính kèm */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="flex h-6 w-6 items-center justify-center rounded-full bg-slate-900 text-xs font-bold text-white dark:bg-white dark:text-slate-900">
              4
            </span>
            <h3 className="text-sm font-bold tracking-wider text-slate-900 uppercase dark:text-white">
              Tài Liệu Chứng Minh Chính Chủ
            </h3>
          </div>
          <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Đã chọn:{" "}
            <strong className="text-slate-900 dark:text-white">
              {files.length}
            </strong>
            /{MAX_FILES} tệp
          </span>
        </div>

        {/* Data Masking & Privacy Policy Banner according to ND 147/2024 & ND 163/2024 */}
        <div className="space-y-2 rounded-xl border border-violet-200 bg-violet-50/80 p-4 text-xs dark:border-violet-800/40 dark:bg-violet-950/30">
          <div className="flex items-center gap-1.5 text-xs font-bold text-violet-900 dark:text-violet-200">
            <ShieldCheck
              weight="fill"
              className="shrink-0 text-base text-violet-600 dark:text-violet-400"
            />
            <span>
              Quy định bảo vệ dữ liệu cá nhân & Che mờ thông tin (Nghị định
              147/2024/NĐ-CP & 163/2024/NĐ-CP):
            </span>
          </div>
          <p className="text-[11px] leading-relaxed text-violet-800 dark:text-violet-300">
            Nhằm tuân thủ nguyên tắc{" "}
            <strong>Tối thiểu hóa dữ liệu (Data Minimization)</strong>, Quý
            khách vui lòng <strong>chủ động che mờ (mask/redact)</strong> các
            trường dữ liệu định danh cá nhân nhạy cảm trước khi tải lên (gồm:{" "}
            <em>
              Số CCCD/CMND – chỉ để lộ 3–4 số cuối, ngày tháng năm sinh cụ thể,
              ảnh chân dung, địa chỉ nhà chi tiết
            </em>
            ).
          </p>
          <div className="rounded-lg border border-violet-100 bg-white/70 p-2.5 text-[11px] text-violet-700 dark:border-violet-800/30 dark:bg-violet-900/30 dark:text-violet-300/90">
            <strong>Lưu ý đối soát:</strong> Hội đồng thẩm định chỉ đối chiếu{" "}
            <strong>Họ tên chủ thể</strong>,{" "}
            <strong>Số điện thoại/Tên miền</strong> và{" "}
            <strong>Trạng thái xác thực hợp pháp</strong> từ nhà mạng/VNNIC/cơ
            quan quản lý.
          </div>
        </div>

        {/* Dynamic legal evidence recommendation based on indicatorType */}
        <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs dark:border-slate-700/60 dark:bg-slate-800/60">
          <div className="mb-1.5 flex items-center gap-1.5 font-bold text-slate-800 dark:text-slate-200">
            <span>
              Hồ sơ pháp lý khuyến nghị đối với {activeIndicatorConfig.label}:
            </span>
          </div>
          {indicatorType === "PHONE" && (
            <div className="space-y-1.5 text-[11px] leading-relaxed text-slate-600 dark:text-slate-300">
              <p>
                • <strong>Xác thực chính chủ an toàn (Không lộ CCCD)</strong>:
                Ảnh chụp màn hình tin nhắn phản hồi từ tổng đài{" "}
                <strong>TTTB gửi 1414</strong> (đã che mờ số CCCD và ngày sinh;
                chỉ để lộ số thuê bao, họ tên chủ thuê bao và tình trạng xác
                thực thành công từ nhà mạng).
              </p>
              <p>
                • <strong>Ứng dụng nhà mạng chính thức</strong>: Ảnh chụp màn
                hình thông tin thuê bao trên ứng dụng My Viettel, My VNPT, hoặc
                My MobiFone (chế độ bảo mật tự động ẩn một phần thông tin định
                danh).
              </p>
              <p>
                •{" "}
                <strong>
                  Chứng minh không tham gia lừa đảo (Caller ID Spoofing)
                </strong>
                : Hợp đồng thuê bao viễn thông, hoặc bản kê chi tiết cước cuộc
                gọi đi (CDR) từ app nhà mạng để chứng minh số thuê bao không
                phát sinh các cuộc gọi rác / lừa đảo bị tố cáo (bị kẻ xấu làm
                giả số hiển thị).
              </p>
            </div>
          )}
          {indicatorType === "URL" && (
            <div className="space-y-1.5 text-[11px] leading-relaxed text-slate-600 dark:text-slate-300">
              <p>
                •{" "}
                <strong>Xác thực kỹ thuật (Ưu tiên – Không cần giấy tờ)</strong>
                : Ảnh chụp cấu hình bản ghi <strong>DNS TXT</strong> của tên
                miền (chứa mã xác thực khiếu nại do chủ sở hữu tự cấu hình),
                hoặc văn bản xác nhận quyền quản trị tên miền từ Registrar.
              </p>
              <p>
                • <strong>Sở hữu tên miền hợp pháp</strong>: Giấy chứng nhận
                quyền sử dụng tên miền từ VNNIC (đối với tên miền{" "}
                <code>.vn</code>) hoặc Registrar quốc tế (kèm hóa đơn gia hạn,
                đã che mờ thông tin cá nhân của người đại diện).
              </p>
              <p>
                •{" "}
                <strong>
                  Tuân thủ nghĩa vụ thông báo (Nghị định 147/2024/NĐ-CP)
                </strong>
                : Ảnh chụp xác nhận thông báo hoạt động tên miền quốc tế trên
                Cổng thông tin của Bộ Thông tin & Truyền thông (
                <code>thongbaotenmien.vn</code>).
              </p>
              <p>
                • <strong>Tư cách pháp lý tổ chức/doanh nghiệp</strong>: Giấy
                chứng nhận đăng ký kinh doanh (GPKD) hoặc Mã số thuế doanh
                nghiệp (thông tin pháp nhân công khai theo quy định).
              </p>
            </div>
          )}
          {indicatorType === "BANK_ACCOUNT" && (
            <p className="text-[11px] leading-relaxed text-slate-600 dark:text-slate-300">
              • Hợp đồng mở tài khoản ngân hàng chính chủ, xác nhận số dư hoặc
              ảnh chụp thẻ/app ngân hàng chính chủ trùng khớp họ tên người nộp
              (đã che mờ số CCCD chi tiết).
            </p>
          )}
          {indicatorType === "BRANDNAME" && (
            <p className="text-[11px] leading-relaxed text-slate-600 dark:text-slate-300">
              • Hợp đồng dịch vụ tin nhắn SMS Brandname ký với nhà mạng viễn
              thông hoặc Giấy chứng nhận đăng ký tên định danh do Cục An toàn
              thông tin (Bộ TT&TT) cấp.
            </p>
          )}
        </div>

        {/* Upload Dropzone */}
        <div
          onClick={() => fileInputRef.current?.click()}
          className="cursor-pointer rounded-xl border-2 border-dashed border-slate-300 bg-slate-50/50 p-6 text-center transition-colors hover:border-blue-500 dark:border-slate-700 dark:bg-slate-800/40 dark:hover:border-blue-400"
        >
          <input
            ref={fileInputRef}
            type="file"
            multiple
            accept=".pdf,.jpg,.jpeg,.png"
            onChange={handleFileChange}
            className="hidden"
          />
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-blue-50 text-blue-600 dark:bg-blue-900/30 dark:text-blue-400">
            <UploadSimple weight="bold" className="text-2xl" />
          </div>
          <div className="mb-1 text-xs font-bold text-slate-900 dark:text-white">
            Nhấn để chọn tệp hoặc kéo thả tài liệu vào đây
          </div>
          <p className="mx-auto max-w-sm text-[11px] text-slate-500 dark:text-slate-400">
            Hỗ trợ định dạng <strong>PDF, JPG, PNG</strong>. Dung lượng tối đa{" "}
            <strong>5MB</strong> mỗi tệp (tối đa 10 tệp).
          </p>
        </div>

        {/* Selected files list */}
        {files.length > 0 && (
          <div className="space-y-2 pt-1">
            <div className="text-[11px] font-bold tracking-wider text-slate-500 uppercase dark:text-slate-400">
              Danh sách tài liệu đã đính kèm:
            </div>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {files.map((file, idx) => {
                const isPdf = file.type === "application/pdf"
                return (
                  <div
                    key={`${file.name}-${idx}`}
                    className="flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50/50 p-3 dark:border-slate-800 dark:bg-slate-800/60"
                  >
                    <div className="flex items-center gap-2.5 overflow-hidden">
                      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded bg-white text-slate-600 dark:bg-slate-700 dark:text-slate-200">
                        {isPdf ? (
                          <FilePdf
                            weight="fill"
                            className="text-lg text-red-500"
                          />
                        ) : (
                          <FileImage
                            weight="fill"
                            className="text-lg text-blue-500"
                          />
                        )}
                      </div>
                      <div className="overflow-hidden">
                        <div className="truncate text-xs font-bold text-slate-900 dark:text-white">
                          {file.name}
                        </div>
                        <div className="text-[10px] text-slate-500 dark:text-slate-400">
                          {formatFileSize(file.size)}
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleRemoveFile(idx)}
                      className="rounded-md p-1.5 text-slate-400 transition-colors hover:text-red-500"
                      title="Xóa tệp này"
                    >
                      <Trash weight="bold" />
                    </button>
                  </div>
                )
              })}
            </div>
          </div>
        )}
      </div>

      {/* STEP 5: Cam kết pháp lý & Bảo vệ dữ liệu cá nhân */}
      <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-800/40">
        <label className="flex cursor-pointer items-start gap-3">
          <input
            type="checkbox"
            checked={agreeTerms}
            onChange={(e) => setAgreeTerms(e.target.checked)}
            className="mt-1 h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
          />
          <div className="space-y-1 text-xs leading-relaxed font-medium text-slate-700 dark:text-slate-300">
            <p>
              <strong className="text-slate-900 dark:text-white">
                Cam kết trách nhiệm pháp lý & Tuân thủ bảo vệ dữ liệu cá nhân:
              </strong>
            </p>
            <p className="text-[11px] text-slate-600 dark:text-slate-400">
              Tôi xác nhận đã chủ động che mờ (mask/redact) các dữ liệu định
              danh cá nhân nhạy cảm (số CCCD, ngày sinh, địa chỉ nhà) theo đúng
              quy định tại{" "}
              <strong>
                Nghị định 147/2024/NĐ-CP & Nghị định 163/2024/NĐ-CP
              </strong>
              . Tôi cam kết toàn bộ thông tin kê khai, tài liệu và căn cứ giải
              trình trong hồ sơ này là hoàn toàn trung thực, hợp pháp và chịu
              mọi trách nhiệm trước pháp luật.
            </p>
          </div>
        </label>
      </div>

      {/* Buttons */}
      <div className="flex flex-col-reverse items-center justify-end gap-3 border-t border-border/70 pt-4 sm:flex-row">
        <button
          type="button"
          disabled={Boolean(incident) || isSavingDraft || isSubmitting}
          onClick={handleSaveDraft}
          className={cn(
            "inline-flex min-h-10 w-full cursor-pointer items-center justify-center gap-2 rounded-full border px-5 text-xs font-semibold transition-[background-color,border-color,color] duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto",
            theme.secondaryButton
          )}
        >
          {isSavingDraft ? (
            <CircleNotch className="motion-safe:animate-spin text-base" />
          ) : (
            <FloppyDisk weight="bold" className="text-base" />
          )}
          <span>Lưu bản nháp</span>
        </button>

        <button
          type="submit"
          disabled={isSubmitting || isSavingDraft}
          className={cn(
            "inline-flex min-h-10 w-full cursor-pointer items-center justify-center gap-2 rounded-full px-6 text-xs font-semibold transition-[background-color,color,opacity,transform] duration-150 active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto",
            theme.ctaButton
          )}
        >
          {isSubmitting ? (
            <CircleNotch className="motion-safe:animate-spin text-base" />
          ) : (
            <PaperPlaneRight weight="bold" className="text-base" />
          )}
          <span>Nộp đơn khiếu nại &amp; phản chứng</span>
        </button>
      </div>
    </form>
  )
}
