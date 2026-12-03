"use client"

import { useEffect, useRef, useState } from "react"
import {
  ArrowSquareOut,
  CheckCircle,
  GitMerge,
  ListChecks,
  NotePencil,
  ShieldWarning,
  Tag,
  XCircle,
} from "@phosphor-icons/react"
import type { ModerationDecisionPayload } from "@/features/moderator/types/moderator.types"
import {
  getReasonCodesForAction,
  type ModerationReasonCode,
} from "@/features/moderator/constants/moderation-reason-codes"

import { getReportCategories } from "@/features/report/services/report.service"
import type { ScamCategoryItem } from "@/features/report/types/report.types"
import { IncidentPublicationFields } from "./incident-publication-fields"
import type { IncidentPublication } from "@/features/partner/types/partner-incident.types"
import { cn } from "@/lib/utils"

interface ReportDecisionFormProps {
  currentCategoryId?: number
  currentCategoryName: string
  reportId: string | number
  imageDraftActive?: boolean
  publicImages?: ModerationDecisionPayload["publicImages"]
  selectedTaxonomies: string[]
  onSubmit: (payload: ModerationDecisionPayload) => Promise<void>
  onDirtyChange?: (dirty: boolean) => void
  isSubmitting?: boolean
  approvalBlocked?: boolean
}

type DecisionType = "APPROVE" | "REJECT" | "MERGE" | "MERGE"

const VERIFICATION_CHECKLIST = [
  {
    id: "match-target",
    title: "Khớp đối tượng",
    description:
      "Đối chiếu số điện thoại, tên miền hoặc tài khoản trong minh chứng. Nếu nghi mạo danh, kiểm tra kênh chính thức của tổ chức.",
    linkLabel: "Cổng thông tin quản lý hoạt động thương mại điện tử",
    linkHref: "https://online.gov.vn/",
  },
  {
    id: "match-indicators",
    title: "Khớp dấu hiệu",
    description:
      "Chỉ ra hành vi trong minh chứng và đối chiếu với cảnh báo chính thức.",
    linkLabel: "Cẩm nang nhận diện và phòng tránh lừa đảo trực tuyến (PDF)",
    linkHref:
      "https://cdannd1.bocongan.gov.vn/api/Resources/File/2023/cam_nang_nhan_dien_va_phong_tranh_ldtt_7493280830.pdf",
  },
  {
    id: "document-basis",
    title: "Ghi căn cứ quyết định",
    description:
      "Nêu tệp nào thể hiện hành vi gì và liên quan thế nào đến đối tượng. Nếu thiếu căn cứ, ghi rõ thông tin cần bổ sung.",
  },
] as const

export function ReportDecisionForm({
  currentCategoryId,
  currentCategoryName,
  reportId,
  imageDraftActive,
  publicImages,
  selectedTaxonomies,
  onSubmit,
  onDirtyChange,
  isSubmitting = false,
  approvalBlocked = false,
}: ReportDecisionFormProps) {
  const [publication, setPublication] = useState<IncidentPublication>({
    publicReason: "",
    publicEvidenceSummary: "",
  })
  const [decision, setDecision] = useState<DecisionType | null>(null)
  const [reasonCode, setReasonCode] = useState<ModerationReasonCode | "">("")
  const [reason, setReason] = useState<string>("")
  const [targetReportIdInput, setTargetReportIdInput] = useState<string>("")
  const [categories, setCategories] = useState<ScamCategoryItem[] | null>(null)
  const [categoryId, setCategoryId] = useState<number>()
  const [checkedItems, setCheckedItems] = useState<Record<string, boolean>>({})
  const formRef = useRef<HTMLFormElement>(null)

  useEffect(() => {
    let active = true
    void getReportCategories().then((items) => {
      if (active) setCategories(items)
    })
    return () => {
      active = false
    }
  }, [])

  const minLength = 20
  const trimmedLength = reason.trim().length
  const remainingChars = Math.max(0, minLength - trimmedLength)
  const reasonCodeOptions = decision ? getReasonCodesForAction(decision) : []
  const parsedTargetReportId =
    targetReportIdInput.trim() === ""
      ? undefined
      : Number(targetReportIdInput.trim())
  const isTargetReportIdValid =
    decision !== "MERGE" ||
    parsedTargetReportId === undefined ||
    (Number.isInteger(parsedTargetReportId) && parsedTargetReportId > 0)
  const isReasonValid =
    reasonCode !== "" && trimmedLength >= minLength && trimmedLength <= 2000
  const canSubmit =
    decision !== null &&
    !(decision === "APPROVE" && approvalBlocked) &&
    isReasonValid &&
    isTargetReportIdValid &&
    (decision !== "APPROVE" || !imageDraftActive || Boolean(publicImages)) &&
    !isSubmitting

  const checkedCount = VERIFICATION_CHECKLIST.filter(
    (item) => checkedItems[item.id]
  ).length

  const selectedCategoryName =
    categoryId && categoryId !== currentCategoryId
      ? categories?.find((cat) => cat.id === categoryId)?.name
      : undefined

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!canSubmit || !decision || !reasonCode) return

    await onSubmit({
      ...(decision === "APPROVE" ? publication : {}),
      reportId,
      decision,
      reasonCode,
      reason: reason.trim(),
      targetReportId: decision === "MERGE" ? parsedTargetReportId : undefined,
      selectedTaxonomies,
      categoryId: categoryId === currentCategoryId ? undefined : categoryId,
      publicImages: decision === "APPROVE" ? publicImages : undefined,
    })
  }

  return (
    <section className="rounded-2xl border border-black/10 bg-card p-5 shadow-[0_8px_30px_rgb(15,23,42,0.06),0_1px_2px_rgb(15,23,42,0.04)] sm:p-6 dark:border-white/10 dark:shadow-[0_16px_44px_rgb(0,0,0,0.45),inset_0_1px_0_rgb(255,255,255,0.08)]">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border/70 pb-4">
        <div className="flex items-center gap-2.5">
          <div className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
            <ShieldWarning size={20} weight="duotone" aria-hidden="true" />
          </div>
          <div>
            <h2 className="font-heading text-base font-bold tracking-[-0.02em] text-foreground">
              Quyết định kiểm duyệt
            </h2>
            <p className="text-xs text-muted-foreground">
              Đối chiếu thương hiệu, xác minh danh mục và ghi nhận kết luận xử
              lý.
            </p>
          </div>
        </div>

        <span
          className={cn(
            "inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold",
            decision === "APPROVE"
              ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-800 dark:border-emerald-400/30 dark:bg-emerald-500/15 dark:text-emerald-200"
              : decision === "REJECT"
                ? "border-rose-500/30 bg-rose-500/10 text-rose-800 dark:border-rose-400/30 dark:bg-rose-500/15 dark:text-rose-200"
                : decision === "MERGE"
                  ? "border-indigo-500/30 bg-indigo-500/10 text-indigo-800 dark:border-indigo-400/30 dark:bg-indigo-500/15 dark:text-indigo-200"
                  : "border-border bg-muted/60 text-muted-foreground"
          )}
        >
          {decision === "APPROVE" ? (
            <>
              <CheckCircle size={14} weight="fill" aria-hidden="true" />
              Đang chọn: Phê duyệt
            </>
          ) : decision === "REJECT" ? (
            <>
              <XCircle size={14} weight="fill" aria-hidden="true" />
              Đang chọn: Từ chối
            </>
          ) : decision === "MERGE" ? (
            <>
              <GitMerge size={14} weight="fill" aria-hidden="true" />
              Đang chọn: Gộp báo cáo trùng
            </>
          ) : (
            "Chưa chọn quyết định"
          )}
        </span>
      </div>

      <form ref={formRef} onSubmit={handleSubmit} className="mt-5">
        <fieldset disabled={isSubmitting} className="space-y-5">
          {decision === "APPROVE" && (
            <IncidentPublicationFields
              suggestionContext={{
                reportId: Number(String(reportId).split("-").at(-1)),
              }}
              value={publication}
              onChange={(next) => {
                setPublication(next)
                onDirtyChange?.(
                  Boolean(
                    next.impersonatedPartnerId ||
                    next.publicReason ||
                    next.publicEvidenceSummary ||
                    decision ||
                    reason ||
                    categoryId
                  )
                )
              }}
            />
          )}

          {/* Category & Verification Checklist */}
          <div className="space-y-4 rounded-xl border border-border/80 bg-muted/20 p-4 sm:p-5">
            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label
                  htmlFor="moderation-category"
                  className="flex items-center gap-1.5 text-xs font-bold tracking-wide text-foreground uppercase"
                >
                  <Tag
                    size={14}
                    className="text-muted-foreground"
                    aria-hidden="true"
                  />
                  <span>Xác nhận lại loại lừa đảo</span>
                </label>

                <div className="flex flex-wrap items-center gap-1.5 text-xs">
                  <span className="rounded-md border border-border bg-background px-2 py-0.5 font-medium text-foreground">
                    Hiện tại: {currentCategoryName}
                  </span>
                  {selectedCategoryName && (
                    <span className="rounded-md border border-primary/30 bg-primary/10 px-2 py-0.5 font-semibold text-primary">
                      Đổi thành: {selectedCategoryName}
                    </span>
                  )}
                </div>
              </div>

              <select
                id="moderation-category"
                value={
                  categoryId === currentCategoryId ? "" : (categoryId ?? "")
                }
                disabled={!categories?.length}
                onChange={(event) => {
                  const nextCategoryId = event.target.value
                    ? Number(event.target.value)
                    : undefined
                  setCategoryId(nextCategoryId)
                  onDirtyChange?.(
                    nextCategoryId !== undefined ||
                      decision !== null ||
                      reason.length > 0 ||
                      Boolean(
                        publication.impersonatedPartnerId ||
                        publication.publicReason ||
                        publication.publicEvidenceSummary
                      )
                  )
                }}
                className="min-h-10 w-full rounded-lg border border-black/10 bg-background px-3 py-2 text-sm text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring dark:border-white/10"
              >
                <option value="">
                  Giữ danh mục hiện tại — {currentCategoryName}
                </option>
                {categories
                  ?.filter((category) => category.id !== currentCategoryId)
                  .map((category) => (
                    <option key={category.id} value={category.id}>
                      {category.name}
                    </option>
                  ))}
              </select>
              {categories?.length === 0 && (
                <p className="text-xs text-muted-foreground">
                  Không có danh mục để chọn. Bạn vẫn có thể duyệt với danh mục
                  hiện tại.
                </p>
              )}
            </div>

            <fieldset className="space-y-2.5 border-t border-border/70 pt-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <legend className="flex items-center gap-1.5 text-xs font-bold tracking-wide text-foreground uppercase">
                  <ListChecks
                    size={15}
                    className="text-muted-foreground"
                    aria-hidden="true"
                  />
                  <span>Checklist xác minh báo cáo</span>
                </legend>
                <span className="rounded-full bg-background px-2.5 py-0.5 text-xs font-semibold text-muted-foreground tabular-nums">
                  {checkedCount}/{VERIFICATION_CHECKLIST.length} đã kiểm tra
                </span>
              </div>

              <div className="space-y-2">
                {VERIFICATION_CHECKLIST.map((item) => {
                  const isChecked = Boolean(checkedItems[item.id])
                  return (
                    <div
                      key={item.id}
                      className={cn(
                        "rounded-lg border p-3 transition-colors",
                        isChecked
                          ? "border-emerald-500/30 bg-emerald-500/5"
                          : "border-border/80 bg-background"
                      )}
                    >
                      <label className="flex cursor-pointer items-start gap-2.5 text-sm">
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={(e) =>
                            setCheckedItems((prev) => ({
                              ...prev,
                              [item.id]: e.target.checked,
                            }))
                          }
                          className="mt-0.5 size-4 shrink-0 accent-primary"
                        />
                        <span className="leading-relaxed">
                          <strong className="font-semibold text-foreground">
                            {item.title}:
                          </strong>{" "}
                          <span className="text-muted-foreground">
                            {item.description}
                          </span>
                        </span>
                      </label>
                      {"linkHref" in item && (
                        <a
                          href={item.linkHref}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="mt-2 ml-6 inline-flex items-center gap-1 rounded-md border border-primary/20 bg-primary/5 px-2.5 py-1 text-xs font-medium text-primary transition-colors hover:bg-primary/10"
                        >
                          <span>{item.linkLabel}</span>
                          <ArrowSquareOut size={12} aria-hidden="true" />
                        </a>
                      )}
                    </div>
                  )
                })}
              </div>
            </fieldset>
          </div>

          {/* Final Decision & Notes */}
          <div className="space-y-4 rounded-xl border border-border bg-background p-4 sm:p-5">
            <div className="flex items-center gap-2 border-b border-border/70 pb-3">
              <NotePencil
                size={16}
                className="text-primary"
                aria-hidden="true"
              />
              <h3 className="text-xs font-bold tracking-wide text-foreground uppercase">
                Kết luận kiểm duyệt &amp; căn cứ
              </h3>
            </div>

            {/* Calm Authority Decision Choice (leaves Submit as the single Primary CTA) */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <button
                type="button"
                disabled={approvalBlocked}
                onClick={() => {
                  setDecision("APPROVE")
                  setReasonCode("")
                  onDirtyChange?.(true)
                }}
                aria-pressed={decision === "APPROVE"}
                className={cn(
                  "flex min-h-12 cursor-pointer items-center gap-3 rounded-xl border px-4 py-3 text-left transition-[background-color,border-color,transform] duration-120 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring active:scale-[0.98]",
                  approvalBlocked
                    ? "cursor-not-allowed border-border bg-muted text-muted-foreground"
                    : decision === "APPROVE"
                      ? "border-emerald-500/60 bg-emerald-500/12 text-emerald-950 ring-2 ring-emerald-500/25 dark:border-emerald-400/50 dark:bg-emerald-500/20 dark:text-emerald-100"
                      : "border-black/10 bg-background text-foreground hover:border-emerald-500/40 hover:bg-emerald-500/5 dark:border-white/10"
                )}
              >
                <CheckCircle
                  aria-hidden="true"
                  size={20}
                  weight={decision === "APPROVE" ? "fill" : "bold"}
                  className={cn(
                    "shrink-0",
                    approvalBlocked
                      ? "text-muted-foreground"
                      : "text-emerald-600 dark:text-emerald-400"
                  )}
                />
                <span className="min-w-0">
                  <span className="block text-sm font-bold">Phê duyệt</span>
                  <span className="block text-xs font-normal text-muted-foreground">
                    {approvalBlocked
                      ? "Đang bị chặn phê duyệt"
                      : "Xác nhận báo cáo hợp lệ"}
                  </span>
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setDecision("REJECT")
                  setReasonCode("")
                  onDirtyChange?.(true)
                }}
                aria-pressed={decision === "REJECT"}
                className={cn(
                  "flex min-h-12 cursor-pointer items-center gap-3 rounded-xl border px-4 py-3 text-left transition-[background-color,border-color,transform] duration-120 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring active:scale-[0.98]",
                  decision === "REJECT"
                    ? "border-rose-500/60 bg-rose-500/12 text-rose-950 ring-2 ring-rose-500/25 dark:border-rose-400/50 dark:bg-rose-500/20 dark:text-rose-100"
                    : "border-black/10 bg-background text-foreground hover:border-rose-500/40 hover:bg-rose-500/5 dark:border-white/10"
                )}
              >
                <XCircle
                  aria-hidden="true"
                  size={20}
                  weight={decision === "REJECT" ? "fill" : "bold"}
                  className="shrink-0 text-rose-600 dark:text-rose-400"
                />
                <span className="min-w-0">
                  <span className="block text-sm font-bold">Từ chối</span>
                  <span className="block text-xs font-normal text-muted-foreground">
                    Không đủ căn cứ hoặc sai quy định
                  </span>
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setDecision("MERGE")
                  setReasonCode("")
                  onDirtyChange?.(true)
                }}
                aria-pressed={decision === "MERGE"}
                className={cn(
                  "flex min-h-12 cursor-pointer items-center gap-3 rounded-xl border px-4 py-3 text-left transition-[background-color,border-color,transform] duration-120 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring active:scale-[0.98]",
                  decision === "MERGE"
                    ? "border-indigo-500/60 bg-indigo-500/12 text-indigo-950 ring-2 ring-indigo-500/25 dark:border-indigo-400/50 dark:bg-indigo-500/20 dark:text-indigo-100"
                    : "border-black/10 bg-background text-foreground hover:border-indigo-500/40 hover:bg-indigo-500/5 dark:border-white/10"
                )}
              >
                <GitMerge
                  aria-hidden="true"
                  size={20}
                  weight={decision === "MERGE" ? "fill" : "bold"}
                  className="shrink-0 text-indigo-600 dark:text-indigo-400"
                />
                <span className="min-w-0">
                  <span className="block text-sm font-bold">Gộp trùng</span>
                  <span className="block text-xs font-normal text-muted-foreground">
                    Gộp vào báo cáo / chỉ số đã có
                  </span>
                </span>
              </button>
            </div>

            {decision === "MERGE" && (
              <div className="space-y-1.5">
                <label
                  htmlFor="moderation-merge-target"
                  className="block text-xs font-semibold text-foreground"
                >
                  ID báo cáo gốc cần gộp (tùy chọn)
                </label>
                <input
                  id="moderation-merge-target"
                  type="number"
                  min={1}
                  value={targetReportIdInput}
                  onChange={(e) => {
                    setTargetReportIdInput(e.target.value)
                    onDirtyChange?.(true)
                  }}
                  placeholder="Để trống để hệ thống tự gắn với báo cáo gốc cùng chỉ số (VD: 1820)"
                  className="w-full rounded-lg border border-black/10 bg-background px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring dark:border-white/10"
                />
                {!isTargetReportIdValid && (
                  <p className="text-xs text-rose-600 dark:text-rose-400">
                    ID báo cáo gốc phải là số nguyên dương.
                  </p>
                )}
              </div>
            )}

            {/* Structured Reason Code (Mandatory for APPROVE, REJECT, MERGE) */}
            <div className="space-y-1.5">
              <label
                htmlFor="moderation-reason-code"
                className="flex items-center gap-1 text-xs font-semibold text-foreground"
              >
                <span>Mã lý do kiểm duyệt</span>
                <span className="text-rose-600 dark:text-rose-400">*</span>
              </label>
              <select
                id="moderation-reason-code"
                required
                disabled={!decision}
                value={reasonCode}
                onChange={(e) => {
                  setReasonCode(e.target.value as ModerationReasonCode | "")
                  onDirtyChange?.(true)
                }}
                className="w-full rounded-lg border border-black/10 bg-background px-3 py-2.5 text-sm text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:cursor-not-allowed disabled:bg-muted disabled:text-muted-foreground dark:border-white/10"
              >
                <option value="">
                  {decision
                    ? "— Chọn mã lý do chuẩn hóa bắt buộc —"
                    : "Vui lòng chọn quyết định trước"}
                </option>
                {reasonCodeOptions.map((item) => (
                  <option key={item.code} value={item.code}>
                    {item.label} ({item.code})
                  </option>
                ))}
              </select>
            </div>

            {/* Reason / Notes (Mandatory for ALL decisions) */}
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <label
                  htmlFor="moderation-reason"
                  className="flex items-center gap-1.5 font-semibold text-foreground"
                >
                  <span>
                    {decision === "REJECT"
                      ? "Lý do từ chối bắt buộc"
                      : decision === "MERGE"
                        ? "Lý do gộp báo cáo bắt buộc"
                        : "Lý do phê duyệt / kiểm duyệt bắt buộc"}
                  </span>
                  <span className="text-rose-600 dark:text-rose-400">*</span>
                </label>

                <div className="flex items-center gap-2 font-medium tabular-nums">
                  {remainingChars > 0 && (
                    <span className="text-rose-600 dark:text-rose-400">
                      Còn thiếu {remainingChars} ký tự
                    </span>
                  )}
                  <span className="text-muted-foreground">
                    {trimmedLength.toLocaleString("vi-VN")}/2.000 ký tự · tối
                    thiểu 20
                  </span>
                </div>
              </div>

              <textarea
                id="moderation-reason"
                rows={3}
                maxLength={2000}
                required
                value={reason}
                onChange={(e) => {
                  setReason(e.target.value)
                  onDirtyChange?.(
                    decision !== null ||
                      categoryId !== undefined ||
                      e.target.value.length > 0 ||
                      Boolean(
                        publication.impersonatedPartnerId ||
                        publication.publicReason ||
                        publication.publicEvidenceSummary
                      )
                  )
                }}
                onKeyDown={(e) => {
                  if (
                    (e.ctrlKey || e.metaKey) &&
                    e.key === "Enter" &&
                    canSubmit
                  ) {
                    e.preventDefault()
                    formRef.current?.requestSubmit()
                  }
                }}
                placeholder={
                  decision === "REJECT"
                    ? "Nhập lý do từ chối báo cáo (tối thiểu 20 ký tự)..."
                    : decision === "MERGE"
                      ? "Nêu rõ căn cứ gộp trùng lặp với báo cáo/chỉ số gốc (tối thiểu 20 ký tự)..."
                      : "Nêu rõ căn cứ xác minh bằng chứng và lý do phê duyệt (tối thiểu 20 ký tự)..."
                }
                className="w-full scroll-mt-24 rounded-lg border border-black/10 bg-background p-3 text-sm leading-relaxed text-foreground placeholder:text-muted-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring dark:border-white/10"
              />
            </div>

            {/* Submit Confirmation Button */}
            {decision === "APPROVE" && imageDraftActive && !publicImages && (
              <p className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs font-medium text-amber-950 dark:border-amber-400/30 dark:bg-amber-500/15 dark:text-amber-100">
                Xác nhận hoặc hủy chỉnh ảnh đang mở trong phần Bằng chứng đính
                kèm để tiếp tục.
              </p>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <button
                type="submit"
                disabled={!canSubmit}
                className="inline-flex min-h-10 w-full cursor-pointer items-center justify-center rounded-full bg-primary px-6 text-sm font-semibold text-primary-foreground shadow-xs transition-[opacity,transform] duration-120 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring hover:enabled:bg-primary/90 active:enabled:scale-[0.98] disabled:cursor-not-allowed disabled:bg-muted disabled:text-muted-foreground sm:w-auto"
              >
                {isSubmitting
                  ? "Đang ghi nhận quyết định..."
                  : "Xác nhận quyết định"}
              </button>
              <span className="hidden text-xs text-muted-foreground sm:inline">
                Nhấn <kbd className="rounded border border-border px-1.5 py-0.5 font-mono text-[11px]">Ctrl</kbd> +{" "}
                <kbd className="rounded border border-border px-1.5 py-0.5 font-mono text-[11px]">Enter</kbd> để gửi nhanh
              </span>
            </div>
          </div>
        </fieldset>
      </form>
    </section>
  )
}
