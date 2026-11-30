"use client"

import { ArrowLeft, Buildings, Paperclip, User } from "@phosphor-icons/react"
import type { ModeratorDisputeItem } from "@/features/moderator/types/moderator-dispute.types"
import { cn } from "@/lib/utils"

interface DisputeQueueItemCardProps {
  item: ModeratorDisputeItem
  isSelected: boolean
  onSelect: (item: ModeratorDisputeItem) => void
}

export function DisputeQueueItemCard({
  item,
  isSelected,
  onSelect,
}: DisputeQueueItemCardProps) {
  const isPartnerDispute = Boolean(item.partnerDispute)

  const getStatusBadge = (status: string) => {
    switch (status) {
      case "Đang xét":
        return "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/40 dark:text-amber-400 dark:border-amber-900"
      case "Chấp nhận":
        return "bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/40 dark:text-blue-400 dark:border-blue-900"
      case "Từ chối":
        return "bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/40 dark:text-rose-400 dark:border-rose-900"
      default:
        return "bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700"
    }
  }

  const getOriginalDecisionBadge = (decision: string) => {
    switch (decision) {
      case "Approved":
        return "border-emerald-300 bg-emerald-50 text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-400"
      case "Rejected":
        return "border-rose-300 bg-rose-50 text-rose-700 dark:border-rose-800 dark:bg-rose-950/40 dark:text-rose-400"
      default:
        return "border-slate-200 bg-slate-50 text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
    }
  }

  const count = item.evidenceCount ?? item.evidences?.length ?? 0

  return (
    <button
      type="button"
      onClick={() => onSelect(item)}
      className={cn(
        "group relative w-full cursor-pointer rounded-xl border p-3.5 text-left transition-all focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
        isSelected
          ? "border-amber-500 bg-amber-50/20 shadow-xs ring-1 ring-amber-500/30 dark:border-amber-500/80 dark:bg-amber-950/20"
          : isPartnerDispute
            ? "border-sky-200 bg-sky-50/20 hover:border-sky-300 hover:shadow-xs dark:border-sky-900/60 dark:bg-sky-950/15 dark:hover:border-sky-800"
            : "border-slate-200 bg-white hover:border-slate-300 hover:shadow-xs dark:border-slate-800 dark:bg-slate-900 dark:hover:border-slate-700"
      )}
    >
      {/* Top Header Row: ID + Original Report ID + Status */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-1.5 text-xs font-semibold text-slate-500 dark:text-slate-400">
          <span className="truncate">{item.id}</span>
          {item.originalReportId && (
            <>
              <ArrowLeft size={11} className="shrink-0 text-slate-400" />
              <span className="truncate text-[11px] text-slate-400">
                {item.originalReportId}
              </span>
            </>
          )}
        </div>
        <span
          className={`shrink-0 rounded-md border px-2 py-0.5 text-[10px] font-semibold ${getStatusBadge(
            item.status
          )}`}
        >
          {item.status}
        </span>
      </div>

      {/* Submitter Type & Name */}
      <div className="mt-2 flex flex-wrap items-center gap-1.5">
        {isPartnerDispute ? (
          <span className="inline-flex items-center gap-1 rounded-md border border-sky-300/80 bg-sky-50 px-2 py-0.5 text-[10px] font-bold text-sky-800 dark:border-sky-700 dark:bg-sky-950/60 dark:text-sky-200">
            <Buildings size={11} weight="fill" aria-hidden="true" />
            Đối tác doanh nghiệp
          </span>
        ) : (
          <span className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
            <User size={11} weight="bold" aria-hidden="true" />
            Người dùng
          </span>
        )}
        <span className="truncate text-[11px] font-medium text-slate-600 dark:text-slate-400">
          {item.disputedBy}
        </span>
      </div>

      {/* Target Identifier */}
      <div className="mt-2 text-sm font-bold tracking-tight break-all text-slate-900 group-hover:text-amber-600 dark:text-white dark:group-hover:text-amber-400">
        {item.targetIdentifier}
      </div>

      {/* Category */}
      <div className="mt-0.5 line-clamp-1 text-xs font-medium text-slate-500 dark:text-slate-400">
        {item.category}
      </div>

      {/* Footer Row: Original Decision & Date & Evidence Count */}
      <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-2 text-[11px] font-medium dark:border-slate-800">
        <div className="flex items-center gap-2">
          <span
            className={`rounded-md border px-1.5 py-0.5 text-[10px] font-medium ${getOriginalDecisionBadge(
              item.originalDecision
            )}`}
          >
            Gốc: {item.originalDecision}
          </span>
          <span className="text-slate-500 dark:text-slate-400">
            {item.disputedAt}
          </span>
        </div>

        {count > 0 && (
          <span className="flex items-center gap-1 text-[11px] text-slate-500 dark:text-slate-400">
            <Paperclip size={12} weight="bold" />
            <span>{count} tài liệu</span>
          </span>
        )}
      </div>
    </button>
  )
}
