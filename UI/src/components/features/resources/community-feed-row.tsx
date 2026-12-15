"use client"

import Link from "next/link"
import {
  ArrowSquareOut,
  CalendarBlank,
  Flag,
  Globe,
  PhoneCall,
  Scales,
  Tag,
} from "@phosphor-icons/react"
import type { CommunityFeedItem } from "@/types/resource"
import { cn } from "@/lib/utils"
import { formatResourceDate, getResourceTypeMeta } from "./resource-helpers"

interface CommunityFeedRowProps {
  item: CommunityFeedItem
  reportHref: string
  disputeHref: string
}

function getSourceMeta(sourceName: string, sourceUrl: string | null) {
  const joined = `${sourceName} ${sourceUrl ?? ""}`.toLowerCase()
  if (joined.includes("facebook")) {
    return {
      label: "Facebook Group",
      className:
        "border-blue-500/25 bg-blue-500/10 text-blue-800 dark:text-blue-200",
    }
  }
  if (joined.includes("tinnhiemmang")) {
    return {
      label: "Tín Nhiệm Mạng",
      className:
        "border-emerald-500/25 bg-emerald-500/10 text-emerald-800 dark:text-emerald-200",
    }
  }
  if (joined.includes("chongluadao")) {
    return {
      label: "Chống Lừa Đảo",
      className:
        "border-violet-500/25 bg-violet-500/10 text-violet-800 dark:text-violet-200",
    }
  }
  return {
    label: sourceName || "Nguồn cộng đồng",
    className: "border-border bg-muted/60 text-muted-foreground",
  }
}

function getBlacklistStatusBadge(status: string) {
  switch ((status || "UNVERIFIED").toUpperCase()) {
    case "CONFIRMED":
      return {
        label: "Đã xác minh vào Blacklist",
        className:
          "border-rose-500/25 bg-rose-500/10 text-rose-800 dark:text-rose-200",
      }
    case "QUEUED_REPORT":
      return {
        label: "Đang chờ kiểm duyệt (WF-02)",
        className:
          "border-amber-500/30 bg-amber-500/15 text-amber-900 dark:text-amber-200",
      }
    default:
      return {
        label: "Tham khảo — Chưa xác minh",
        className:
          "border-amber-500/25 bg-amber-500/10 text-amber-900 dark:text-amber-200",
      }
  }
}

export function CommunityFeedRow({
  item,
  reportHref,
  disputeHref,
}: CommunityFeedRowProps) {
  const typeMeta = getResourceTypeMeta(item.indicatorType)
  const sourceMeta = getSourceMeta(item.sourceName, item.sourceUrl)
  const statusMeta = getBlacklistStatusBadge(item.blacklistStatus)
  const isUrl = item.indicatorType.toUpperCase() === "URL"

  return (
    <li className="flex flex-col justify-between gap-4 p-4 transition-colors hover:bg-muted/30 sm:p-5 lg:flex-row lg:items-center">
      <div className="flex min-w-0 items-start gap-3.5">
        <div
          className="mt-0.5 flex size-10 shrink-0 items-center justify-center rounded-lg border border-amber-500/25 bg-amber-500/10 text-amber-800 dark:text-amber-200"
          title={typeMeta.label}
        >
          {isUrl ? (
            <Globe size={20} weight="duotone" aria-hidden="true" />
          ) : (
            <PhoneCall size={20} weight="duotone" aria-hidden="true" />
          )}
        </div>

        <div className="min-w-0 space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-sm font-bold break-all text-foreground sm:text-base">
              {item.displayValue || item.normalizedValue}
            </span>

            <span className="inline-flex items-center rounded-md border border-border bg-muted/50 px-2 py-0.5 text-xs font-medium text-muted-foreground">
              {typeMeta.label}
            </span>

            <span
              className={cn(
                "inline-flex items-center rounded-md border px-2 py-0.5 text-xs font-medium",
                statusMeta.className
              )}
            >
              {statusMeta.label}
            </span>
          </div>

          {item.evidenceSummary && (
            <p className="max-w-[65ch] text-sm leading-relaxed text-muted-foreground">
              {item.evidenceSummary}
            </p>
          )}

          <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 pt-0.5 text-xs text-muted-foreground">
            <span
              className={cn(
                "inline-flex items-center rounded-full border px-2 py-0.5 font-medium",
                sourceMeta.className
              )}
            >
              {sourceMeta.label}
            </span>

            {item.categoryName && (
              <span className="inline-flex items-center gap-1">
                <Tag aria-hidden="true" size={13} weight="bold" />
                <span>{item.categoryName}</span>
              </span>
            )}

            <span className="inline-flex items-center gap-1 tabular-nums">
              <CalendarBlank aria-hidden="true" size={13} weight="bold" />
              <span>
                Ngày đăng tin:{" "}
                {item.reportedAt
                  ? item.reportedAt.slice(0, 10)
                  : formatResourceDate(item.updatedAt)}
              </span>
            </span>

            {item.sourceUrl && (
              <a
                href={item.sourceUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 font-medium text-sky-700 underline hover:text-sky-900 dark:text-sky-300"
              >
                <span>Bài gốc</span>
                <ArrowSquareOut aria-hidden="true" size={13} weight="bold" />
              </a>
            )}
          </div>
        </div>
      </div>

      <div className="flex shrink-0 flex-wrap items-center gap-2 lg:justify-end">
        <Link
          href={reportHref}
          className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-black/10 bg-background px-3 text-xs font-semibold text-foreground transition-colors hover:bg-muted dark:border-white/12"
        >
          <Flag aria-hidden="true" size={14} weight="bold" />
          <span>Gửi bằng chứng xác thực</span>
        </Link>

        <Link
          href={disputeHref}
          className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-black/10 bg-card px-3 text-xs font-semibold text-muted-foreground transition-colors hover:bg-muted hover:text-foreground dark:border-white/12"
        >
          <Scales aria-hidden="true" size={14} weight="bold" />
          <span>Khiếu nại gỡ bỏ</span>
        </Link>
      </div>
    </li>
  )
}
