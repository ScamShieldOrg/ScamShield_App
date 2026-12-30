"use client"

import { useState } from "react"
import Link from "next/link"
import { AnimatePresence, motion } from "motion/react"
import { toast } from "react-toastify"
import {
  ArrowCounterClockwise,
  ArrowsClockwise,
  Bank,
  Car,
  ChatDots,
  Check,
  CircleNotch,
  ClockCounterClockwise,
  CurrencyBtc,
  Eye,
  FileText,
  Link as LinkIcon,
  PhoneCall,
  ShieldCheck,
  ShieldPlus,
  Trash,
} from "@phosphor-icons/react"
import type { HistoryItem } from "@/features/history/types/history.types"
import { cn } from "@/lib/utils"
import { useScamCheckTheme } from "@/components/features/check/scam-check-theme"
import { ScamTactileSurface } from "@/components/features/check/scam-tactile-surface"
import {
  LucianSwipeDeleteButton,
  LucianSwipeUndoRow,
} from "@/components/lucian/lucian-swipe-undo"
import {
  getHistoryRiskMeta,
  formatHistoryTarget,
  getHistoryTargetMeta,
  isIdentifierTargetType,
  getHistorySecondaryText,
  type HistoryTargetMeta,
} from "./history-helpers"

interface HistoryDataTableProps {
  items: HistoryItem[]
  selectedIds: string[]
  onToggleSelect: (id: string) => void
  onToggleSelectAll: () => void
  onDeleteSelected: () => void
  onDeleteItem?: (id: string) => void
  isLoading?: boolean
  isDeleting?: boolean
  hasActiveFilters?: boolean
  onResetFilters?: () => void
}

function TargetIcon({ iconKey }: { iconKey: HistoryTargetMeta["iconKey"] }) {
  const props = { size: 18, weight: "duotone" as const, "aria-hidden": true }
  switch (iconKey) {
    case "phone":
      return <PhoneCall {...props} />
    case "url":
      return <LinkIcon {...props} />
    case "sms":
      return <ShieldCheck {...props} />
    case "chat":
      return <ChatDots {...props} />
    case "bank":
      return <Bank {...props} />
    case "traffic":
      return <Car {...props} />
    case "crypto":
      return <CurrencyBtc {...props} />
    case "message":
    default:
      return <FileText {...props} />
  }
}

function TargetCopyButton({
  item,
  targetMeta,
  className,
}: {
  item: HistoryItem
  targetMeta: HistoryTargetMeta
  className?: string
}) {
  const [copied, setCopied] = useState(false)

  const handleCopy = async () => {
    const textToCopy =
      targetMeta.iconKey === "phone"
        ? item.targetValue.trim()
        : (item.snippet || item.targetValue || "").trim()
    if (targetMeta.iconKey === "phone" && /^(?:\[NUMBER\]|N\/A)$/i.test(textToCopy)) {
      toast.info("Bản ghi này không có số điện thoại để sao chép")
      return
    }
    if (!textToCopy) return
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(textToCopy)
      } else {
        const textarea = document.createElement("textarea")
        textarea.value = textToCopy
        textarea.style.position = "fixed"
        textarea.style.opacity = "0"
        document.body.appendChild(textarea)
        textarea.select()
        document.execCommand("copy")
        document.body.removeChild(textarea)
      }
      setCopied(true)
      toast.success("Đã sao chép nội dung tra cứu")
      window.setTimeout(() => setCopied(false), 1800)
    } catch {
      toast.error("Không thể sao chép nội dung")
    }
  }

  return (
    <button
      type="button"
      onClick={handleCopy}
      aria-label={`Sao chép nội dung: ${targetMeta.label}`}
      title={copied ? "Đã sao chép!" : `${targetMeta.label} — Nhấn để sao chép nội dung`}
      className={cn(
        "group/tip relative flex size-9 shrink-0 cursor-pointer items-center justify-center rounded-lg border transition-all duration-120 hover:border-primary/40 hover:bg-primary/5 active:scale-[0.96] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
        copied
          ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:border-emerald-400/40 dark:bg-emerald-400/15 dark:text-emerald-300"
          : targetMeta.surfaceClass,
        className
      )}
    >
      {copied ? (
        <Check aria-hidden="true" size={18} weight="bold" />
      ) : (
        <TargetIcon iconKey={targetMeta.iconKey} />
      )}
      <span
        role="tooltip"
        className="pointer-events-none absolute -top-9 left-0 z-20 rounded-md border border-black/10 bg-popover px-2.5 py-1 text-xs font-semibold whitespace-nowrap text-popover-foreground opacity-0 shadow-sm transition-opacity duration-150 group-hover/tip:opacity-100 group-focus-visible/tip:opacity-100 dark:border-white/12"
      >
        {copied ? "Đã sao chép!" : "Sao chép nội dung"}
      </span>
    </button>
  )
}

function RiskVerdictCell({ item }: { item: HistoryItem }) {
  const meta = getHistoryRiskMeta(item.verdictStatus)
  const scoreStr =
    item.riskScore != null ? String(Math.round(item.riskScore)).padStart(2, "0") : null

  return (
    <div className="flex flex-col items-start gap-1.5">
      <span
        className={cn(
          "inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-semibold",
          meta.badgeClass
        )}
      >
        <span
          aria-hidden="true"
          className={cn("size-1.5 shrink-0 rounded-full", meta.dotClass)}
        />
        <span>{item.verdictLabel || meta.label}</span>
      </span>
      {item.decidedByStage === "CACHE_TIER2" && (
        <span
          title="Tái sử dụng kết quả phân tích chuyên sâu trước đó"
          className="inline-flex items-center gap-1 rounded-md border border-indigo-500/25 bg-indigo-500/10 px-2 py-0.5 text-[11px] font-medium text-indigo-800 dark:border-indigo-400/25 dark:bg-indigo-400/15 dark:text-indigo-200"
        >
          <span>AI chuyên gia đã kiểm tra</span>
        </span>
      )}
      {scoreStr != null && (
        <span
          className={cn(
            "font-mono text-xs font-semibold tabular-nums",
            meta.scoreClass
          )}
        >
          Điểm rủi ro: {scoreStr}/100
        </span>
      )}
    </div>
  )
}

export function HistoryDataTable({
  items,
  selectedIds,
  onToggleSelect,
  onToggleSelectAll,
  onDeleteSelected,
  onDeleteItem,
  isLoading = false,
  isDeleting = false,
  hasActiveFilters = false,
  onResetFilters,
}: HistoryDataTableProps) {
  const { theme } = useScamCheckTheme()
  const selectedOnThisPageCount = items.filter((item) =>
    selectedIds.includes(item.id)
  ).length
  const isAllSelected =
    items.length > 0 && selectedOnThisPageCount === items.length

  return (
    <ScamTactileSurface>
      {/* Selection Toolbar */}
      <div
        className={cn(
          "flex min-h-13 flex-wrap items-center justify-between gap-3 border-b px-4 py-2.5 sm:px-5",
          theme.tableHeaderBg
        )}
      >
        <label className="inline-flex min-h-9 cursor-pointer items-center gap-2.5 text-xs font-semibold text-foreground select-none">
          <input
            type="checkbox"
            checked={isAllSelected}
            onChange={onToggleSelectAll}
            disabled={items.length === 0 || isLoading}
            className="size-4 cursor-pointer rounded-md border-border accent-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:cursor-not-allowed disabled:opacity-50"
          />
          <span className="tabular-nums">
            Chọn trang này ({selectedOnThisPageCount}/{items.length})
          </span>
        </label>

        <AnimatePresence initial={false}>
          {selectedOnThisPageCount > 0 && (
            <motion.button
              type="button"
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
              onClick={onDeleteSelected}
              disabled={isDeleting}
              className="inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-full border border-rose-500/25 bg-rose-500/10 px-3.5 text-xs font-semibold text-rose-800 transition-colors duration-120 hover:bg-rose-500/20 active:scale-[0.97] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:cursor-not-allowed disabled:opacity-50 dark:bg-rose-500/15 dark:text-rose-200 dark:hover:bg-rose-500/25"
            >
              {isDeleting ? (
                <div className="motion-safe:animate-spin">
                  <CircleNotch aria-hidden="true" size={14} weight="bold" />
                </div>
              ) : (
                <Trash aria-hidden="true" size={14} weight="bold" />
              )}
              <span className="tabular-nums">
                {isDeleting
                  ? "Đang xóa..."
                  : `Xóa mục đã chọn (${selectedOnThisPageCount})`}
              </span>
            </motion.button>
          )}
        </AnimatePresence>
      </div>

      {/* Data Region */}
      <div className="relative">
        {isLoading && (
          <div
            role="status"
            aria-live="polite"
            className="absolute inset-0 z-10 flex items-center justify-center bg-card/70 backdrop-blur-[2px]"
          >
            <div className="inline-flex items-center gap-2 rounded-lg border border-black/10 bg-card px-4 py-2.5 text-sm font-medium text-foreground shadow-sm dark:border-white/10">
              <div className="motion-safe:animate-spin">
                <CircleNotch
                  aria-hidden="true"
                  size={18}
                  weight="bold"
                  className="text-primary"
                />
              </div>
              <span>Đang tải lịch sử...</span>
            </div>
          </div>
        )}

        {items.length === 0 && !isLoading ? (
          <div className="flex flex-col items-center justify-center px-6 py-14 text-center">
            <div className="flex size-12 items-center justify-center rounded-xl border border-black/10 bg-muted/40 text-muted-foreground dark:border-white/10">
              <ClockCounterClockwise aria-hidden="true" size={24} weight="duotone" />
            </div>
            <h2 className="mt-4 font-heading text-base font-bold tracking-[-0.02em] text-foreground">
              {hasActiveFilters
                ? "Không tìm thấy kết quả phù hợp"
                : "Chưa có lịch sử kiểm tra nào"}
            </h2>
            <p className="mt-1.5 max-w-[46ch] text-sm leading-relaxed text-muted-foreground">
              {hasActiveFilters
                ? "Thử đổi từ khóa tìm kiếm, mở rộng khoảng thời gian hoặc đặt lại bộ lọc."
                : "Mọi số điện thoại, đường dẫn hoặc tin nhắn bạn kiểm tra sẽ được lưu tại đây để dễ đối chiếu lại."}
            </p>
            <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
              {hasActiveFilters && onResetFilters ? (
                <button
                  type="button"
                  onClick={onResetFilters}
                  className="inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-lg border border-black/10 bg-background px-4 text-sm font-semibold text-foreground transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring dark:border-white/12"
                >
                  <ArrowCounterClockwise aria-hidden="true" size={16} weight="bold" />
                  <span>Đặt lại bộ lọc</span>
                </button>
              ) : (
                <Link
                  href="/user/check"
                  className={cn(
                    "inline-flex min-h-10 items-center gap-2 rounded-full px-5 text-sm font-semibold transition-[background-color,color,opacity,transform] duration-150 active:scale-[0.97] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
                    theme.ctaButton
                  )}
                >
                  <ShieldPlus aria-hidden="true" size={16} weight="bold" />
                  <span>Kiểm tra lừa đảo ngay</span>
                </Link>
              )}
            </div>
          </div>
        ) : (
          <>
            {/* Mobile Card List (< md): Zero horizontal overflow + Lucian #071 swipe-to-delete */}
            <ul className="divide-y divide-border/70 md:hidden">
              {items.map((item) => {
                const isSelected = selectedIds.includes(item.id)
                const targetMeta = getHistoryTargetMeta(item.targetType)
                const secondaryText = getHistorySecondaryText(item.targetValue, item.snippet, item.targetType, targetMeta)
                const rowContent = (
                  <div
                    className={cn(
                      "space-y-3 p-4 transition-colors",
                      theme.tableRowHover,
                      isSelected && theme.tableRowSelected
                    )}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex min-w-0 items-start gap-3">
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={() => onToggleSelect(item.id)}
                          aria-label={`Chọn bản ghi ${item.targetValue}`}
                          className="mt-1 size-4 shrink-0 cursor-pointer rounded-md border-border accent-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                        />
                        <TargetCopyButton item={item} targetMeta={targetMeta} />
                        <div className="min-w-0 space-y-1">
                          <p
                            className={cn(
                              "line-clamp-2 text-sm font-semibold text-foreground",
                              isIdentifierTargetType(item.targetType)
                                ? "font-mono break-all"
                                : "leading-relaxed break-words"
                            )}
                          >
                            {formatHistoryTarget(item.targetValue, item.targetType)}
                          </p>
                          <p className="text-xs text-muted-foreground tabular-nums">
                            {item.timestamp}
                          </p>
                        </div>
                      </div>
                      {onDeleteItem && (
                        <LucianSwipeDeleteButton
                          ariaLabel={`Xóa bản ghi ${item.targetValue}`}
                          onClick={() => onDeleteItem(item.id)}
                        />
                      )}
                    </div>

                    {secondaryText && (
                      <p className="line-clamp-2 text-sm leading-relaxed text-muted-foreground">
                        {secondaryText}
                      </p>
                    )}

                    <div className="flex flex-wrap items-center gap-2">
                      <span className="inline-flex items-center rounded-md border border-border bg-muted/50 px-2 py-0.5 text-xs font-medium text-foreground">
                        {item.category}
                      </span>
                      {item.isRetroactive && (
                        <span className="inline-flex items-center gap-1 rounded-md border border-amber-500/25 bg-amber-500/10 px-2 py-0.5 text-xs font-semibold text-amber-900 dark:bg-amber-500/15 dark:text-amber-200">
                          <ArrowsClockwise aria-hidden="true" size={12} weight="bold" />
                          <span>Cập nhật hồi tố</span>
                        </span>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                      <RiskVerdictCell item={item} />
                      <Link
                        href={`/user/history/${item.id}`}
                        aria-label="Xem chi tiết"
                        title="Xem chi tiết"
                        className={cn(
                          "group/tip relative inline-flex size-10 shrink-0 items-center justify-center rounded-full border transition-[background-color,border-color,color,transform] duration-120 active:scale-[0.97] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
                          theme.secondaryButton
                        )}
                      >
                        <Eye aria-hidden="true" size={16} weight="bold" />
                        <span
                          role="tooltip"
                          className="pointer-events-none absolute -top-9 right-0 z-20 rounded-md border border-black/10 bg-popover px-2.5 py-1 text-xs font-semibold whitespace-nowrap text-popover-foreground opacity-0 shadow-sm transition-opacity duration-150 group-hover/tip:opacity-100 group-focus-visible/tip:opacity-100 dark:border-white/12"
                        >
                          Xem chi tiết
                        </span>
                      </Link>
                    </div>
                  </div>
                )

                return (
                  <li key={item.id}>
                    {onDeleteItem ? (
                      <LucianSwipeUndoRow
                        ariaLabel={`Bản ghi ${item.targetValue}`}
                        onDelete={() => onDeleteItem(item.id)}
                      >
                        {rowContent}
                      </LucianSwipeUndoRow>
                    ) : (
                      rowContent
                    )}
                  </li>
                )
              })}
            </ul>

            {/* Desktop Table (md+) */}
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full text-left">
                <thead>
                  <tr
                    className={cn(
                      "border-b text-xs font-semibold",
                      theme.tableHeaderBg
                    )}
                  >
                    <th className="w-12 px-4 py-3.5 text-center">
                      <span className="sr-only">Chọn</span>
                    </th>
                    <th className="w-48 px-4 py-3.5">Thời gian</th>
                    <th className="px-4 py-3.5">Mục tiêu & Nội dung tra cứu</th>
                    <th className="w-44 px-4 py-3.5">Phân loại</th>
                    <th className="w-52 px-4 py-3.5">Kết luận</th>
                    <th className="w-32 px-4 py-3.5 text-right">Thao tác</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/70">
                  {items.map((item) => {
                    const isSelected = selectedIds.includes(item.id)
                    const targetMeta = getHistoryTargetMeta(item.targetType)
                    const secondaryText = getHistorySecondaryText(item.targetValue, item.snippet, item.targetType, targetMeta)
                    return (
                      <tr
                        key={item.id}
                        className={cn(
                          "transition-colors",
                          theme.tableRowHover,
                          isSelected && theme.tableRowSelected
                        )}
                      >
                        <td className="px-4 py-4 text-center align-top">
                          <input
                            type="checkbox"
                            checked={isSelected}
                            onChange={() => onToggleSelect(item.id)}
                            aria-label={`Chọn bản ghi ${item.targetValue}`}
                            className="mt-1 size-4 cursor-pointer rounded-md border-border accent-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                          />
                        </td>

                        <td className="px-4 py-4 align-top">
                          <div className="space-y-1.5">
                            <p className="text-sm font-medium text-foreground tabular-nums">
                              {item.timestamp}
                            </p>
                            {item.ip && (
                              <p className="font-mono text-xs text-muted-foreground tabular-nums">
                                IP: {item.ip}
                              </p>
                            )}
                            {item.isRetroactive && (
                              <span className="inline-flex items-center gap-1 rounded-md border border-amber-500/25 bg-amber-500/10 px-2 py-0.5 text-xs font-semibold text-amber-900 dark:bg-amber-500/15 dark:text-amber-200">
                                <ArrowsClockwise
                                  aria-hidden="true"
                                  size={12}
                                  weight="bold"
                                />
                                <span>Cập nhật hồi tố</span>
                              </span>
                            )}
                          </div>
                        </td>

                        <td className="px-4 py-4 align-top">
                          <div className="flex items-start gap-3">
                            <TargetCopyButton
                              item={item}
                              targetMeta={targetMeta}
                              className="mt-0.5"
                            />
                            <div className="min-w-0 space-y-1">
                              <p
                                className={cn(
                                  "line-clamp-2 max-w-[60ch] text-sm font-semibold text-foreground",
                                  isIdentifierTargetType(item.targetType)
                                    ? "font-mono break-all"
                                    : "leading-relaxed break-words"
                                )}
                              >
                                {formatHistoryTarget(item.targetValue, item.targetType)}
                              </p>
                              {secondaryText && (
                                <p className="line-clamp-2 max-w-[60ch] text-sm leading-relaxed text-muted-foreground">
                                  {secondaryText}
                                </p>
                              )}
                            </div>
                          </div>
                        </td>

                        <td className="px-4 py-4 align-top">
                          <span className="inline-flex items-center rounded-md border border-border bg-muted/50 px-2.5 py-1 text-xs font-medium text-foreground">
                            {item.category}
                          </span>
                        </td>

                        <td className="px-4 py-4 align-top">
                          <RiskVerdictCell item={item} />
                        </td>

                        <td className="px-4 py-4 text-right align-top">
                          <div className="inline-flex items-center justify-end gap-1.5">
                            <Link
                              href={`/user/history/${item.id}`}
                              aria-label="Xem chi tiết"
                              title="Xem chi tiết"
                              className={cn(
                                "group/tip relative inline-flex size-10 shrink-0 items-center justify-center rounded-full border transition-[background-color,border-color,color,transform] duration-120 active:scale-[0.97] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
                                theme.secondaryButton
                              )}
                            >
                              <Eye aria-hidden="true" size={16} weight="bold" />
                              <span
                                role="tooltip"
                                className="pointer-events-none absolute -top-9 right-0 z-20 rounded-md border border-black/10 bg-popover px-2.5 py-1 text-xs font-semibold whitespace-nowrap text-popover-foreground opacity-0 shadow-sm transition-opacity duration-150 group-hover/tip:opacity-100 group-focus-visible/tip:opacity-100 dark:border-white/12"
                              >
                                Xem chi tiết
                              </span>
                            </Link>
                            {onDeleteItem && (
                              <LucianSwipeDeleteButton
                                ariaLabel={`Xóa bản ghi ${item.targetValue}`}
                                onClick={() => onDeleteItem(item.id)}
                              />
                            )}
                          </div>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>
    </ScamTactileSurface>
  )
}
