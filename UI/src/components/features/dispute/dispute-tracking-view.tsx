"use client"

import React, { useState, useEffect } from "react"
import {
  FileText,
  Clock,
  SealCheck,
  Phone,
  Bank,
  Globe,
  Tag,
  Info,
  CheckCircle,
  WarningCircle,
  XCircle,
  DownloadSimple,
  ArrowClockwise,
  Plus,
  FilePdf,
  FileImage,
  Calendar,
  LockKey,
} from "@phosphor-icons/react"
import { cn } from "@/lib/utils"
import { useScamCheckTheme } from "@/components/features/check/scam-check-theme"
import { ScamTactileSurface } from "@/components/features/check/scam-tactile-surface"
import {
  DisputeListItem,
  DisputeSummary,
  DisputeStatus,
} from "@/features/dispute/types/dispute.types"
import {
  getMyDisputes,
  getMyDisputeSummary,
} from "@/features/dispute/services/dispute.service"
import { toast } from "react-toastify"

interface DisputeTrackingViewProps {
  onNavigateToSubmit?: () => void
}

type FilterOption =
  "ALL" | "IN_PROGRESS" | "APPROVED" | "NEEDS_INFO" | "REJECTED"

export function DisputeTrackingView({ onNavigateToSubmit }: DisputeTrackingViewProps) {
  const { theme } = useScamCheckTheme()
  const [activeFilter, setActiveFilter] = useState<FilterOption>("ALL")
  const [summary, setSummary] = useState<DisputeSummary | null>(null)
  const [disputes, setDisputes] = useState<DisputeListItem[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [isRefreshing, setIsRefreshing] = useState(false)

  const [reloadTrigger, setReloadTrigger] = useState(0)

  useEffect(() => {
    let isCancelled = false

    async function loadData() {
      try {
        let statusParams: DisputeStatus[] | undefined = undefined
        if (activeFilter === "IN_PROGRESS") {
          statusParams = ["PENDING", "IN_REVIEW", "NEEDS_MORE_INFO"]
        } else if (activeFilter === "APPROVED") {
          statusParams = ["APPROVED"]
        } else if (activeFilter === "NEEDS_INFO") {
          statusParams = ["NEEDS_MORE_INFO"]
        } else if (activeFilter === "REJECTED") {
          statusParams = ["REJECTED"]
        }

        const [summaryData, listData] = await Promise.all([
          getMyDisputeSummary(),
          getMyDisputes({ status: statusParams, page: 0, size: 50 }),
        ])

        if (!isCancelled) {
          setSummary(summaryData)
          setDisputes(listData.data || listData.content || [])
        }
      } catch (err: unknown) {
        if (!isCancelled) {
          console.error("Lỗi khi tải dữ liệu khiếu nại:", err)
          const message =
            err instanceof Error
              ? err.message
              : "Không thể tải dữ liệu khiếu nại."
          toast.error(message)
        }
      } finally {
        if (!isCancelled) {
          setIsLoading(false)
          setIsRefreshing(false)
        }
      }
    }

    void loadData()

    return () => {
      isCancelled = true
    }
  }, [activeFilter, reloadTrigger])

  const handleRefresh = () => {
    setIsRefreshing(true)
    setReloadTrigger((prev) => prev + 1)
  }

  // Format date helper
  const formatDate = (dateStr?: string | null) => {
    if (!dateStr) return ""
    try {
      const d = new Date(dateStr)
      return d.toLocaleDateString("vi-VN", {
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      })
    } catch {
      return dateStr
    }
  }

  // Render icon based on indicator type
  const renderIndicatorIcon = (type?: string) => {
    switch (type) {
      case "PHONE":
        return <Phone weight="fill" />
      case "BANK_ACCOUNT":
        return <Bank weight="fill" />
      case "BRANDNAME":
        return <Tag weight="fill" />
      case "URL":
      case "WEBSITE":
      default:
        return <Globe weight="fill" />
    }
  }

  // Render status badge
  const renderStatusBadge = (status: DisputeStatus) => {
    switch (status) {
      case "PENDING":
        return (
          <div className="flex items-center gap-1.5 rounded-full border border-amber-200 bg-amber-50 px-3 py-1.5 text-[10px] font-bold text-amber-700 dark:border-amber-800 dark:bg-amber-900/30 dark:text-amber-400">
            <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-amber-500"></span>
            ĐÃ TIẾP NHẬN - CHỜ PHÂN CÔNG
          </div>
        )
      case "IN_REVIEW":
        return (
          <div className="flex items-center gap-1.5 rounded-full border border-blue-200 bg-blue-50 px-3 py-1.5 text-[10px] font-bold text-blue-600 dark:border-blue-800 dark:bg-blue-900/30 dark:text-blue-400">
            <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-blue-500"></span>
            ĐANG THỤ LÝ ĐỐI SOÁT
          </div>
        )
      case "NEEDS_MORE_INFO":
        return (
          <div className="flex items-center gap-1.5 rounded-full border border-purple-200 bg-purple-50 px-3 py-1.5 text-[10px] font-bold text-purple-600 dark:border-purple-800 dark:bg-purple-900/30 dark:text-purple-400">
            <WarningCircle weight="bold" className="text-sm" />
            CẦN BỔ SUNG MINH CHỨNG
          </div>
        )
      case "APPROVED":
        return (
          <div className="flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-[10px] font-bold text-emerald-600 dark:border-emerald-800 dark:bg-emerald-900/30 dark:text-emerald-400">
            <CheckCircle weight="fill" className="text-sm" />
            ĐÃ CHẤP NHẬN
          </div>
        )
      case "REJECTED":
        return (
          <div className="flex items-center gap-1.5 rounded-full border border-rose-200 bg-rose-50 px-3 py-1.5 text-[10px] font-bold text-rose-600 dark:border-rose-800 dark:bg-rose-900/30 dark:text-rose-400">
            <XCircle weight="fill" className="text-sm" />
            TỪ CHỐI GIẢI TỎA
          </div>
        )
      case "DRAFT":
      default:
        return (
          <div className="flex items-center gap-1.5 rounded-full bg-slate-100 px-3 py-1.5 text-[10px] font-bold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
            BẢN NHÁP
          </div>
        )
    }
  }

  // Legal relationship text
  const getLegalRelText = (rel?: string) => {
    switch (rel) {
      case "OWNER":
        return "Chủ sở hữu hợp pháp"
      case "LEGAL_REPRESENTATIVE":
        return "Đại diện theo pháp luật"
      case "AUTHORIZED_REPRESENTATIVE":
        return "Đại diện theo ủy quyền"
      default:
        return rel || "Chưa xác định"
    }
  }

  const totalCount = summary?.totalSubmitted ?? 0
  const inProgressCount =
    (summary?.pending ?? 0) +
    (summary?.inReview ?? 0) +
    (summary?.needsMoreInfo ?? 0)
  const approvedCount = summary?.approved ?? 0
  const rejectedCount = summary?.rejected ?? 0

  return (
    <div className="space-y-6">
      {/* 3 Metric Cards (Two-Layer Tactile Bezel) */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        {/* Card 1: Total Submitted */}
        <ScamTactileSurface innerClassName="flex h-full flex-col justify-between p-5">
          <div className="mb-2 flex items-start justify-between">
            <span className="text-xs font-semibold text-muted-foreground">
              Hồ sơ đã nộp
            </span>
            <div
              className={cn(
                "flex size-9 items-center justify-center rounded-lg border",
                theme.tier1Icon
              )}
            >
              <FileText aria-hidden="true" size={18} weight="fill" />
            </div>
          </div>
          <div className="flex items-end gap-2">
            <span className="font-heading text-3xl leading-none font-bold text-foreground tabular-nums">
              {String(totalCount).padStart(2, "0")}
            </span>
            <span className="mb-0.5 text-xs font-semibold text-muted-foreground">
              đơn
            </span>
          </div>
          <p className="mt-2 text-xs font-medium text-muted-foreground tabular-nums">
            {approvedCount} đã gỡ <span className="mx-1 opacity-50">•</span>{" "}
            {inProgressCount} đang xử lý
          </p>
        </ScamTactileSurface>

        {/* Card 2: Average Resolution Time */}
        <ScamTactileSurface innerClassName="flex h-full flex-col justify-between p-5">
          <div className="mb-2 flex items-start justify-between">
            <span className="text-xs font-semibold text-muted-foreground">
              Thời gian trung bình
            </span>
            <div className="flex size-9 items-center justify-center rounded-lg border border-border bg-muted/60 text-foreground">
              <Clock aria-hidden="true" size={18} weight="fill" />
            </div>
          </div>
          <div className="flex items-end gap-2">
            <span className="font-heading text-3xl leading-none font-bold text-foreground tabular-nums">
              {summary?.averageResolutionHours != null
                ? summary.averageResolutionHours
                : "--"}
            </span>
            <span className="mb-0.5 text-xs font-semibold text-muted-foreground">
              giờ
            </span>
          </div>
          <p className="mt-2 flex items-center gap-1 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
            <Info aria-hidden="true" size={14} weight="fill" /> Cam kết giải quyết ≤ 48 giờ
          </p>
        </ScamTactileSurface>

        {/* Card 3: Restoration Rate */}
        <ScamTactileSurface innerClassName="flex h-full flex-col justify-between p-5">
          <div className="mb-2 flex items-start justify-between">
            <span className="text-xs font-semibold text-muted-foreground">
              Tỷ lệ khôi phục
            </span>
            <div className="flex size-9 items-center justify-center rounded-lg border border-emerald-500/25 bg-emerald-500/10 text-emerald-700 dark:border-emerald-400/25 dark:bg-emerald-500/15 dark:text-emerald-300">
              <SealCheck aria-hidden="true" size={18} weight="fill" />
            </div>
          </div>
          <div className="flex items-end gap-2">
            <span className="font-heading text-3xl leading-none font-bold text-foreground tabular-nums">
              {summary?.restorationRate != null ? `${summary.restorationRate}%` : "--"}
            </span>
            <span className="mb-0.5 rounded-md border border-border bg-muted/50 px-1.5 py-0.5 text-[10px] font-bold text-muted-foreground">
              TRUSTSEAL
            </span>
          </div>
          <p className="mt-2 text-xs font-medium text-muted-foreground">
            Gỡ hoàn toàn khỏi Blacklist
          </p>
        </ScamTactileSurface>
      </div>

      {/* Filter Bar & Header */}
      <div className="flex flex-col justify-between gap-4 pt-1 md:flex-row md:items-center">
        <div className="flex items-center gap-2.5">
          <h2 className="font-heading text-lg font-bold tracking-[-0.02em] text-foreground">
            Nhật ký &amp; Tiến trình thẩm định hồ sơ
          </h2>
          <span className="rounded-full bg-muted px-2.5 py-0.5 text-xs font-semibold text-muted-foreground tabular-nums">
            {disputes.length} hồ sơ
          </span>
          <button
            type="button"
            onClick={handleRefresh}
            className="inline-flex size-9 cursor-pointer items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            title="Làm mới dữ liệu"
            aria-label="Làm mới dữ liệu"
          >
            <ArrowClockwise
              weight="bold"
              size={16}
              className={cn(isRefreshing && "motion-safe:animate-spin")}
            />
          </button>
        </div>

        {/* Pill Filters */}
        <div className="flex flex-wrap items-center gap-2">
          {(
            [
              { key: "ALL", label: "Tất cả", count: totalCount },
              { key: "IN_PROGRESS", label: "Đang thụ lý", count: inProgressCount },
              { key: "APPROVED", label: "Đã gỡ", count: approvedCount },
              { key: "REJECTED", label: "Từ chối", count: rejectedCount },
            ] as const
          ).map((tab) => {
            const isActive = activeFilter === tab.key
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => setActiveFilter(tab.key)}
                className={cn(
                  "inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-full border px-3.5 text-xs font-semibold transition-[background-color,border-color,color] duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
                  isActive
                    ? cn("border-transparent", theme.ctaButton)
                    : theme.secondaryButton
                )}
              >
                <span>{tab.label}</span>
                <span className="tabular-nums opacity-80">({tab.count})</span>
              </button>
            )
          })}
        </div>
      </div>

      {/* List Items */}
      {isLoading ? (
        <ScamTactileSurface innerClassName="flex flex-col items-center justify-center space-y-3 py-16 text-muted-foreground">
          <ArrowClockwise
            size={28}
            weight="bold"
            className={cn("motion-safe:animate-spin", theme.pillIcon)}
          />
          <p className="text-xs font-medium">Đang tải danh sách khiếu nại...</p>
        </ScamTactileSurface>
      ) : disputes.length === 0 ? (
        <ScamTactileSurface innerClassName="flex flex-col items-center justify-center p-12 text-center">
          <div className="mb-4 flex size-14 items-center justify-center rounded-2xl border border-black/10 bg-muted/50 text-muted-foreground dark:border-white/10">
            <FileText aria-hidden="true" weight="duotone" size={28} />
          </div>
          <h3 className="mb-1.5 font-heading text-base font-bold text-foreground">
            Chưa có hồ sơ khiếu nại nào
          </h3>
          <p className="mb-5 max-w-sm text-xs leading-relaxed text-muted-foreground">
            Nếu số điện thoại, tài khoản hoặc website chính chủ của bạn bị gắn nhãn nhầm vào Blacklist, hãy gửi hồ sơ để được thẩm định giải tỏa.
          </p>
          {onNavigateToSubmit && (
            <button
              type="button"
              onClick={onNavigateToSubmit}
              className={cn(
                "inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-full px-5 text-xs font-semibold transition-[background-color,color,opacity,transform] duration-150 active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
                theme.ctaButton
              )}
            >
              <Plus aria-hidden="true" size={15} weight="bold" />
              <span>Nộp đơn khiếu nại ngay</span>
            </button>
          )}
        </ScamTactileSurface>
      ) : (
        <div className="space-y-4">
          {disputes.map((item) => {
            const hasAttachments =
              item.attachments && item.attachments.length > 0
            const isApproved = item.status === "APPROVED"
            const isNeedsMoreInfo = item.status === "NEEDS_MORE_INFO"

            return (
              <ScamTactileSurface key={item.id}>
                <div className="p-5 md:p-6 pb-0">
                  {/* Top Bar: Code, Date, Priority, Badge */}
                  <div className="mb-5 flex flex-col justify-between gap-3 md:flex-row md:items-center">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-base font-bold tracking-tight text-slate-900 dark:text-white">
                        #{item.disputeCode || `DSP-${item.id}`}
                      </span>
                      <span className="mx-1 flex items-center gap-1 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                        • Nộp lúc {formatDate(item.createdAt)}
                      </span>
                      {item.priority === "HIGH" && (
                        <span className="rounded-md bg-indigo-50 px-2 py-0.5 text-[10px] font-bold text-indigo-600 dark:bg-indigo-900/30 dark:text-indigo-400">
                          Độ ưu tiên cao (Doanh nghiệp)
                        </span>
                      )}
                    </div>
                    {renderStatusBadge(item.status)}
                  </div>

                  {/* Indicators Grid */}
                  <div className="mb-5 grid grid-cols-1 gap-4 md:grid-cols-3">
                    {/* Indicator Value */}
                    <div className="flex items-start gap-3">
                      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                        {renderIndicatorIcon(item.indicator?.type)}
                      </div>
                      <div className="overflow-hidden">
                        <div className="mb-0.5 text-[10px] font-bold tracking-widest text-slate-500 uppercase">
                          CHỈ SỐ PHÚC KHẢO
                        </div>
                        <div className="truncate text-sm font-bold text-slate-900 dark:text-white">
                          {item.indicator?.displayValue || "Chưa rõ"}
                        </div>
                      </div>
                    </div>

                    {/* Legal Relationship */}
                    <div className="flex items-start gap-3">
                      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                        <LockKey weight="fill" />
                      </div>
                      <div>
                        <div className="mb-0.5 text-[10px] font-bold tracking-widest text-slate-500 uppercase">
                          TƯ CÁCH KHAI BÁO
                        </div>
                        <div className="text-sm font-bold text-slate-900 dark:text-white">
                          {getLegalRelText(item.legalRelationship)}
                        </div>
                      </div>
                    </div>

                    {/* Attachments Summary */}
                    <div className="flex items-start gap-3">
                      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                        <FileText weight="fill" />
                      </div>
                      <div>
                        <div className="mb-0.5 text-[10px] font-bold tracking-widest text-slate-500 uppercase">
                          TÀI LIỆU ĐÍNH KÈM
                        </div>
                        <div className="text-sm font-bold text-slate-900 dark:text-white">
                          {item.evidenceCount ||
                            (item.attachments?.length ?? 0)}{" "}
                          tệp minh chứng
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Reason Quote */}
                  {item.reason && (
                    <div className="mb-4 rounded-lg border border-slate-100 bg-slate-50 p-3 text-xs font-medium text-slate-600 dark:border-slate-800 dark:bg-slate-800/40 dark:text-slate-400">
                      <strong className="text-slate-700 dark:text-slate-300">
                        Lý do khiếu nại:{" "}
                      </strong>
                      {item.reason}
                    </div>
                  )}

                  {/* In-Review or General Progress Message */}
                  {item.progressMessage && (
                    <div className="mb-5 flex gap-3 rounded-lg border border-orange-200 bg-orange-50/60 p-4 dark:border-orange-900/30 dark:bg-orange-900/10">
                      <Info
                        weight="fill"
                        className="mt-0.5 shrink-0 text-lg text-orange-500"
                      />
                      <div>
                        <h4 className="mb-1 text-xs font-bold text-slate-900 dark:text-white">
                          Tiến trình thẩm định của Hội đồng:
                        </h4>
                        <p className="text-[13px] leading-relaxed font-medium text-slate-600 dark:text-slate-400">
                          {item.progressMessage}
                        </p>
                      </div>
                    </div>
                  )}

                  {/* Needs More Info Box */}
                  {isNeedsMoreInfo && item.supplementReason && (
                    <div className="mb-5 flex gap-3 rounded-lg border border-purple-200 bg-purple-50/60 p-4 dark:border-purple-900/30 dark:bg-purple-900/10">
                      <WarningCircle
                        weight="fill"
                        className="mt-0.5 shrink-0 text-lg text-purple-600"
                      />
                      <div className="space-y-1">
                        <h4 className="text-xs font-bold text-purple-900 dark:text-purple-200">
                          Yêu cầu bổ sung tài liệu từ Kiểm duyệt viên:
                        </h4>
                        <p className="text-[13px] leading-relaxed font-medium text-purple-800 dark:text-purple-300">
                          {item.supplementReason}
                        </p>
                        {item.supplementDeadline && (
                          <div className="pt-1 text-xs font-bold text-red-600 dark:text-red-400">
                            Hạn chót bổ sung:{" "}
                            {formatDate(item.supplementDeadline)}
                          </div>
                        )}
                      </div>
                    </div>
                  )}

                  {/* Approved Resolution Box */}
                  {isApproved && (
                    <div className="mb-5 flex gap-3 rounded-lg border border-emerald-200 bg-emerald-50/60 p-4 dark:border-emerald-900/30 dark:bg-emerald-900/10">
                      <CheckCircle
                        weight="fill"
                        className="mt-0.5 shrink-0 text-lg text-emerald-500"
                      />
                      <div>
                        <h4 className="mb-1 text-xs font-bold text-slate-900 dark:text-white">
                          Kết luận thẩm định:
                        </h4>
                        <p className="text-[13px] leading-relaxed font-medium text-slate-600 dark:text-slate-400">
                          {item.resolutionReason ||
                            "Hồ sơ phản bác đã được chấp nhận. Xem kết luận xử lý và trạng thái chỉ báo để biết kết quả."}
                        </p>
                      </div>
                    </div>
                  )}

                  {/* Attachments List */}
                  {hasAttachments && (
                    <div className="pb-4">
                      <div className="mb-2 text-[11px] font-bold tracking-widest text-slate-500 uppercase">
                        Tệp chứng cứ đính kèm ({item.attachments.length}):
                      </div>
                      <div className="flex flex-wrap gap-2">
                        {item.attachments.map((att) => {
                          const isPdf = att.contentType === "application/pdf"
                          return (
                            <a
                              key={att.id}
                              href={att.fileUrl || "#"}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100 dark:border-slate-800 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                            >
                              {isPdf ? (
                                <FilePdf
                                  weight="fill"
                                  className="text-base text-red-500"
                                />
                              ) : (
                                <FileImage
                                  weight="fill"
                                  className="text-base text-blue-500"
                                />
                              )}
                              <span className="max-w-[200px] truncate">
                                {att.fileName || `Tài liệu #${att.id}`}
                              </span>
                              <DownloadSimple
                                weight="bold"
                                className="text-xs text-slate-400"
                              />
                            </a>
                          )
                        })}
                      </div>
                    </div>
                  )}
                </div>

                {/* Bottom Footer Actions */}
                <div className="flex flex-col justify-between gap-4 border-t border-slate-100 bg-slate-50/80 p-4 sm:flex-row sm:items-center md:px-6 dark:border-slate-800 dark:bg-slate-800/50">
                  <div className="flex items-center gap-2 text-xs font-bold text-slate-500 dark:text-slate-400">
                    {item.estimatedResolutionAt ? (
                      <>
                        <Clock weight="bold" />
                        <span>
                          Ước tính có kết quả trước:{" "}
                          {formatDate(item.estimatedResolutionAt)}
                        </span>
                      </>
                    ) : item.resolvedAt ? (
                      <>
                        <Calendar weight="bold" />
                        <span>
                          Đã hoàn tất ngày: {formatDate(item.resolvedAt)}
                        </span>
                      </>
                    ) : (
                      <>
                        <Clock weight="bold" />
                        <span>Cam kết thẩm định trong 48 giờ làm việc</span>
                      </>
                    )}
                  </div>

                  <div className="flex gap-2">
                    {item.resolutionDocumentUrl && (
                      <a
                        href={item.resolutionDocumentUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 py-1.5 text-[11px] font-bold text-slate-700 transition-colors hover:bg-slate-100 dark:border-slate-600 dark:bg-slate-700 dark:text-slate-200 dark:hover:bg-slate-600"
                      >
                        <DownloadSimple weight="bold" /> Tải biên bản giải tỏa
                        (.PDF)
                      </a>
                    )}
                  </div>
                </div>
              </ScamTactileSurface>
            )
          })}
        </div>
      )}
    </div>
  )
}
