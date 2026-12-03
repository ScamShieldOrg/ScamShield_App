"use client"

import { useState } from "react"
import {
  ArrowLeft,
  Buildings,
  ChatText,
  EnvelopeSimple,
  Globe,
  IdentificationBadge,
  ShieldCheck,
  User,
} from "@phosphor-icons/react"
import type {
  ModeratorDisputeItem,
  DisputeVerdictPayload,
} from "@/features/moderator/types/moderator-dispute.types"
import { getModerationReasonCodeLabel } from "@/features/moderator/constants/moderation-reason-codes"
import { ConfirmedIndicatorSummary } from "./confirmed-indicator-summary"
import { DisputeEvidencePreview } from "./dispute-evidence-preview"
import { DisputeVerdictForm } from "./dispute-verdict-form"
import { cn } from "@/lib/utils"

interface DisputeDetailViewProps {
  item: ModeratorDisputeItem | null
  onVerdictSubmitted: (payload: DisputeVerdictPayload) => Promise<void>
}

const LEGAL_RELATIONSHIP_LABELS: Record<string, string> = {
  OWNER: "Chủ sở hữu",
  BUSINESS_OWNER: "Chủ sở hữu doanh nghiệp",
  LEGAL_REPRESENTATIVE: "Người đại diện theo pháp luật",
  AUTHORIZED_REPRESENTATIVE: "Đại diện được ủy quyền",
  LEGAL_OWNER: "Chủ sở hữu hợp pháp",
  BRAND_REPRESENTATIVE: "Đại diện thương hiệu",
  INDIVIDUAL: "Cá nhân liên quan",
  OTHER: "Khác",
}

function getStatusBadgeClass(status: string) {
  switch (status) {
    case "Đang xét":
      return "border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-400"
    case "Chấp nhận":
      return "border-blue-200 bg-blue-50 text-blue-700 dark:border-blue-900/60 dark:bg-blue-950/40 dark:text-blue-400"
    case "Từ chối":
      return "border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-400"
    default:
      return "border-slate-200 bg-slate-100 text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
  }
}

export function DisputeDetailView({
  item,
  onVerdictSubmitted,
}: DisputeDetailViewProps) {
  const [isSubmitting, setIsSubmitting] = useState(false)

  if (!item) {
    return (
      <div className="flex h-full flex-col items-center justify-center p-8 text-center">
        <div className="flex size-14 items-center justify-center rounded-2xl bg-slate-100 text-slate-400 dark:bg-slate-800">
          <ShieldCheck size={32} />
        </div>
        <div className="mt-3 text-sm font-bold text-slate-900 dark:text-white">
          Chưa chọn kháng nghị nào
        </div>
        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
          Vui lòng chọn một ca từ danh sách kháng nghị bên trái để xử lý.
        </p>
      </div>
    )
  }

  const isPartnerDispute = Boolean(item.partnerDispute)
  const isPublicDispute = Boolean(item.publicDispute) && !isPartnerDispute
  const relationshipLabel = item.legalRelationship
    ? LEGAL_RELATIONSHIP_LABELS[item.legalRelationship] || item.legalRelationship
    : null
  const resolutionReasonCodeLabel = getModerationReasonCodeLabel(
    item.resolutionReasonCode
  )

  const handleFormSubmit = async (payload: DisputeVerdictPayload) => {
    setIsSubmitting(true)
    try {
      await onVerdictSubmitted(payload)
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <div className="flex h-full flex-col">
      {/* Top Workspace Header */}
      <div className="border-b border-slate-200 bg-white px-6 py-5 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-center justify-between gap-3">
          {/* Breadcrumb reference & status & submitter type pills */}
          <div className="flex flex-wrap items-center gap-2 text-xs font-bold text-slate-500 dark:text-slate-400">
            <span>{item.id}</span>
            {item.originalReportId && (
              <>
                <ArrowLeft size={12} weight="bold" className="text-slate-400" />
                <span>{item.originalReportId}</span>
              </>
            )}
            <span
              className={cn(
                "rounded-md border px-2 py-0.5 text-[10px] font-semibold",
                getStatusBadgeClass(item.status)
              )}
            >
              {item.status}
            </span>
            {isPartnerDispute ? (
              <span className="inline-flex items-center gap-1 rounded-md border border-sky-300 bg-sky-50 px-2.5 py-0.5 text-[11px] font-bold text-sky-800 dark:border-sky-700 dark:bg-sky-950/60 dark:text-sky-200">
                <Buildings size={12} weight="fill" aria-hidden="true" />
                Đối tác doanh nghiệp
              </span>
            ) : isPublicDispute ? (
              <span className="inline-flex items-center gap-1 rounded-md border border-amber-300 bg-amber-50 px-2.5 py-0.5 text-[11px] font-semibold text-amber-800 dark:border-amber-700 dark:bg-amber-950/60 dark:text-amber-200">
                <Globe size={12} weight="bold" aria-hidden="true" />
                Khiếu nại công khai (Khách)
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
                <User size={12} weight="bold" aria-hidden="true" />
                Người dùng
              </span>
            )}
          </div>

          {/* Original Decision Badge */}
          <div
            className={cn(
              "flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold",
              item.originalDecision === "Rejected"
                ? "border-rose-300 bg-rose-50 text-rose-700 dark:border-rose-800 dark:bg-rose-950/40 dark:text-rose-400"
                : "border-emerald-300 bg-emerald-50 text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-400"
            )}
          >
            <span
              className={cn(
                "size-1.5 rounded-full",
                item.originalDecision === "Rejected"
                  ? "bg-rose-500"
                  : "bg-emerald-500"
              )}
            />
            <span>Quyết định gốc: {item.originalDecision}</span>
          </div>
        </div>

        {/* Target Identifier */}
        <h1 className="mt-3 text-xl font-black tracking-tight break-all text-slate-900 sm:text-2xl dark:text-white">
          {item.targetIdentifier}
        </h1>

        {/* Submitter & Category Info Strip */}
        <div
          className={cn(
            "mt-3.5 grid gap-3 rounded-xl border p-3.5 text-xs sm:grid-cols-2 lg:grid-cols-[minmax(0,1.75fr)_minmax(0,1fr)_minmax(0,1.15fr)_minmax(0,0.85fr)]",
            isPartnerDispute
              ? "border-sky-200/80 bg-sky-50/40 dark:border-sky-900/60 dark:bg-sky-950/20"
              : "border-slate-200 bg-slate-50/70 dark:border-slate-800 dark:bg-slate-800/40"
          )}
        >
          <div className="min-w-0">
            <span className="block text-[11px] text-slate-500 dark:text-slate-400">
              Nguồn gửi kháng nghị
            </span>
            <span className="mt-1 inline-flex items-start gap-1.5 leading-snug font-bold text-slate-900 dark:text-white">
              {isPartnerDispute ? (
                <>
                  <Buildings
                    size={14}
                    weight="fill"
                    className="mt-0.5 shrink-0 text-sky-600 dark:text-sky-400"
                    aria-hidden="true"
                  />
                  <span className="break-words">
                    {item.partnerName || "Đối tác doanh nghiệp"}
                  </span>
                </>
              ) : isPublicDispute ? (
                <>
                  <Globe
                    size={14}
                    className="mt-0.5 shrink-0 text-amber-600 dark:text-amber-400"
                    aria-hidden="true"
                  />
                  <span>Khiếu nại công khai (Khách)</span>
                </>
              ) : (
                <>
                  <User
                    size={14}
                    className="mt-0.5 shrink-0 text-slate-500 dark:text-slate-400"
                    aria-hidden="true"
                  />
                  <span>Người dùng</span>
                </>
              )}
            </span>
          </div>

          <div className="min-w-0">
            <span className="block text-[11px] text-slate-500 dark:text-slate-400">
              Người gửi
            </span>
            <span className="mt-1 block leading-snug font-semibold break-words text-slate-900 dark:text-white">
              {item.disputedBy}
            </span>
          </div>

          <div className="min-w-0">
            <span className="block text-[11px] text-slate-500 dark:text-slate-400">
              Danh mục thủ đoạn
            </span>
            <span className="mt-1 block leading-snug font-semibold break-words text-slate-900 dark:text-white">
              {item.category}
            </span>
          </div>

          <div className="min-w-0">
            <span className="block text-[11px] text-slate-500 dark:text-slate-400">
              Thời gian gửi
            </span>
            <span className="mt-1 block leading-snug font-semibold tabular-nums text-slate-900 dark:text-white">
              {item.disputedAt}
            </span>
          </div>

          {(relationshipLabel || item.submitterContact) && (
            <div className="flex flex-wrap items-center gap-x-5 gap-y-1 border-t border-slate-200/70 pt-2 sm:col-span-2 lg:col-span-4 dark:border-slate-700/60">
              {relationshipLabel && (
                <span className="inline-flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
                  <IdentificationBadge
                    size={14}
                    className="shrink-0 text-slate-400"
                    aria-hidden="true"
                  />
                  <span>
                    Quan hệ pháp lý:{" "}
                    <strong className="font-semibold text-slate-900 dark:text-white">
                      {relationshipLabel}
                    </strong>
                  </span>
                </span>
              )}
              {item.submitterContact && (
                <span className="inline-flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
                  <EnvelopeSimple
                    size={14}
                    className="shrink-0 text-slate-400"
                    aria-hidden="true"
                  />
                  <span>
                    Liên hệ:{" "}
                    <strong className="font-semibold text-slate-900 dark:text-white">
                      {item.submitterContact}
                    </strong>
                  </span>
                </span>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Main Content Area */}
      <div className="flex-1 space-y-5 overflow-y-auto p-6">
        {isPartnerDispute && (
          <div className="flex items-start gap-2.5 rounded-xl border border-sky-200 bg-sky-50/70 px-4 py-3 text-xs text-sky-900 dark:border-sky-900 dark:bg-sky-950/35 dark:text-sky-100">
            <Buildings
              size={16}
              weight="fill"
              className="mt-0.5 shrink-0 text-sky-600 dark:text-sky-400"
              aria-hidden="true"
            />
            <p className="leading-relaxed">
              <strong>Khiếu nại từ Đối tác doanh nghiệp:</strong> Hồ sơ được
              gửi trực tiếp từ cổng Đối tác đối với chỉ báo đã xác nhận liên
              kết thương hiệu. Kiểm tra thông tin liên kết đối tác bên dưới
              trước khi ra phán quyết.
            </p>
          </div>
        )}
        {item.confirmedIndicatorId != null ? (
          <ConfirmedIndicatorSummary
            key={`${item.id}:${item.statusCode}`}
            id={item.confirmedIndicatorId}
            sourceReportCode={item.originalReportId ?? null}
          />
        ) : (
          <section className="space-y-2 rounded-xl border border-border bg-card p-5">
            <h2 className="font-semibold">Chỉ báo đã xác nhận</h2>
            <p className="text-sm text-muted-foreground">
              Hồ sơ này chưa có liên kết với chỉ báo đã xác nhận.
            </p>
          </section>
        )}

        {/* Card: Lý do kháng nghị */}
        <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center gap-2 text-xs font-bold tracking-wider text-slate-700 uppercase dark:text-slate-300">
            <ChatText size={15} className="text-slate-400" aria-hidden="true" />
            <span>LÝ DO KHÁNG NGHỊ</span>
          </div>
          <p className="mt-3 text-sm leading-relaxed break-words whitespace-pre-wrap text-slate-800 dark:text-slate-200">
            {item.disputeReason}
          </p>
        </div>

        {/* Card: Bằng chứng phản bác */}
        <DisputeEvidencePreview
          disputeId={item.id}
          evidences={item.evidences}
        />

        {/* Card: Phán quyết kháng nghị Form */}
        {item.statusCode === "APPROVED" || item.statusCode === "REJECTED" ? (
          <section className="space-y-2 rounded-xl border border-border bg-card p-5">
            <h2 className="font-bold">Kết quả xử lý</h2>
            <p className="text-sm">
              {item.resolutionAction === "CORRECT_PARTNER"
                ? "Đã sửa liên kết thương hiệu; chỉ báo vẫn còn hiệu lực."
                : item.resolutionAction === "RETRACT"
                  ? "Đã rút lại xác nhận chỉ báo và hủy cache cảnh báo."
                  : "Đã hoàn tất xét duyệt — giữ nguyên cảnh báo gốc."}
            </p>
            {resolutionReasonCodeLabel && (
              <p className="text-xs font-semibold text-muted-foreground">
                Mã lý do: {resolutionReasonCodeLabel} ({item.resolutionReasonCode})
              </p>
            )}
            <p className="text-sm whitespace-pre-wrap">
              {item.resolutionReason}
            </p>
          </section>
        ) : (
          <DisputeVerdictForm
            disputeId={item.id}
            onSubmit={handleFormSubmit}
            isSubmitting={isSubmitting}
          />
        )}
      </div>
    </div>
  )
}
