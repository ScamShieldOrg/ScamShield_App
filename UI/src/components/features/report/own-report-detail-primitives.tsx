"use client"

import { useEffect, useRef, useState } from "react"
import { CaretDown, Check, FileText } from "@phosphor-icons/react"
import { cn } from "@/lib/utils"
import { formatReportHotline } from "@/features/report/utils/report-phone"
import type { OwnReportEvidence } from "@/features/report/types/report.types"

export const statusNames: Record<string, string> = {
  PENDING: "Đang chờ duyệt",
  IN_REVIEW: "Đang kiểm duyệt",
  APPROVED: "Đã vào Blacklist",
  REJECTED: "Bị từ chối",
  WITHDRAWN: "Đã thu hồi",
}

export const bannerStatusClasses: Record<string, string> = {
  PENDING: "border-amber-300 bg-amber-100 text-amber-950",
  IN_REVIEW: "border-sky-300 bg-sky-100 text-sky-950",
  APPROVED: "border-emerald-300 bg-emerald-100 text-emerald-950",
  REJECTED: "border-rose-300 bg-rose-100 text-rose-950",
  WITHDRAWN: "border-slate-300 bg-slate-100 text-slate-900",
}

export const buttonClass =
  "inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:cursor-not-allowed disabled:opacity-50 motion-reduce:transition-none"

export const secondaryButton = cn(
  buttonClass,
  "border border-black/10 bg-card text-foreground hover:bg-muted dark:border-white/10"
)

export const dangerButton = cn(
  buttonClass,
  "border border-destructive/30 bg-destructive/5 text-destructive hover:border-destructive/60 hover:bg-destructive/10"
)

export const cardClass =
  "min-w-0 rounded-2xl border border-border bg-card p-4 shadow-xs sm:p-6"

export const sectionHeadingClass =
  "flex items-center gap-2.5 font-heading text-lg leading-tight font-bold"

export const sectionIconClass =
  "grid size-9 shrink-0 place-items-center rounded-lg bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-200"

export const fieldClass =
  "min-h-11 w-full rounded-lg border border-input bg-background px-3 py-2.5 text-base text-foreground transition-colors hover:border-ring/50 focus:border-ring focus:outline-none focus:ring-2 focus:ring-ring/25 disabled:opacity-60 motion-reduce:transition-none dark:bg-muted/20 sm:text-sm"

export function displayTarget(value: string, type: string) {
  if (type !== "PHONE") return value
  const hotline = formatReportHotline(value)
  if (hotline !== value) return hotline
  const compact = value.replace(/[\s().-]/g, "")
  return /^0\d{9}$/.test(compact)
    ? `${compact.slice(0, 4)} ${compact.slice(4, 7)} ${compact.slice(7)}`
    : value
}

export function safeUrl(value: string | null | undefined) {
  if (!value) return undefined
  try {
    const url = new URL(value)
    return ["https:", "http:"].includes(url.protocol) ? url.href : undefined
  } catch {
    return undefined
  }
}

export function formatDateTime(value: string) {
  return new Date(value).toLocaleString("vi-VN")
}

export function FramedSelect({
  label,
  value,
  initialValue,
  options,
  onChange,
  disabled,
}: {
  label: string
  value: string
  initialValue: string
  options: Array<{ value: string; label: string }>
  onChange: (value: string) => void
  disabled?: boolean
}) {
  const [open, setOpen] = useState(false)
  const containerRef = useRef<HTMLDivElement>(null)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const selectedLabel =
    options.find((option) => option.value === value)?.label ??
    options[0]?.label ??
    ""

  useEffect(() => {
    if (!open) return
    function handlePointerDown(event: MouseEvent) {
      if (!containerRef.current?.contains(event.target as Node)) {
        setOpen(false)
      }
    }
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setOpen(false)
        triggerRef.current?.focus()
      }
    }
    document.addEventListener("mousedown", handlePointerDown)
    document.addEventListener("keydown", handleKeyDown)
    return () => {
      document.removeEventListener("mousedown", handlePointerDown)
      document.removeEventListener("keydown", handleKeyDown)
    }
  }, [open])

  return (
    <div ref={containerRef} className="relative space-y-2">
      <span className="block text-sm font-semibold">{label}</span>
      <button
        ref={triggerRef}
        type="button"
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={`${label}: ${selectedLabel}`}
        onClick={() => setOpen((current) => !current)}
        className={cn(
          fieldClass,
          "flex cursor-pointer items-center justify-between gap-2 text-left"
        )}
      >
        <span className="min-w-0 truncate">{selectedLabel}</span>
        <CaretDown
          size={16}
          aria-hidden="true"
          className={cn(
            "shrink-0 text-muted-foreground transition-transform duration-150 motion-reduce:transition-none",
            open && "rotate-180"
          )}
        />
      </button>
      {open && (
        <div
          role="listbox"
          aria-label={label}
          className="absolute z-30 mt-1.5 max-h-72 w-full space-y-2 overflow-y-auto rounded-xl border border-border bg-card p-2.5 shadow-lg"
        >
          {options.map((option) => {
            const isSelected = option.value === value
            const isInitial = option.value === initialValue
            if (isInitial) {
              return (
                <button
                  key={option.value}
                  type="button"
                  role="option"
                  aria-selected={isSelected}
                  onClick={() => {
                    onChange(option.value)
                    setOpen(false)
                    triggerRef.current?.focus()
                  }}
                  className={cn(
                    "relative mt-1.5 flex w-full cursor-pointer items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 text-left text-sm transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
                    isSelected
                      ? "border-[1.8px] border-sky-600 bg-sky-50 font-bold text-sky-800 dark:border-sky-400 dark:bg-sky-950/60 dark:text-sky-200"
                      : "border-sky-600 bg-background font-semibold text-foreground hover:bg-sky-50/50 dark:border-sky-400 dark:hover:bg-sky-950/30"
                  )}
                >
                  <span className="absolute -top-2.5 left-3 rounded-sm bg-card px-1.5 text-[11px] font-bold text-sky-700 dark:text-sky-300">
                    Đã chọn
                  </span>
                  <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">
                    {option.label}
                  </span>
                  {isSelected && (
                    <Check
                      size={16}
                      weight="bold"
                      aria-hidden="true"
                      className="shrink-0 text-sky-700 dark:text-sky-300"
                    />
                  )}
                </button>
              )
            }
            return (
              <button
                key={option.value}
                type="button"
                role="option"
                aria-selected={isSelected}
                onClick={() => {
                  onChange(option.value)
                  setOpen(false)
                  triggerRef.current?.focus()
                }}
                className={cn(
                  "flex w-full cursor-pointer items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 text-left text-sm transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
                  isSelected
                    ? "border-[1.8px] border-sky-600 bg-sky-50 font-bold text-sky-800 dark:border-sky-400 dark:bg-sky-950/60 dark:text-sky-200"
                    : "border-border bg-background font-medium text-foreground hover:border-ring/50 hover:bg-muted/50"
                )}
              >
                <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">
                  {option.label}
                </span>
                {isSelected && (
                  <Check
                    size={16}
                    weight="bold"
                    aria-hidden="true"
                    className="shrink-0 text-sky-700 dark:text-sky-300"
                  />
                )}
              </button>
            )
          })}
        </div>
      )}
    </div>
  )
}

export function EvidenceThumbnail({
  item,
  src,
}: {
  item: OwnReportEvidence
  src?: string | null
}) {
  const [failed, setFailed] = useState(false)
  const url = src === undefined ? safeUrl(item.readUrl) : src
  const isImage = ["JPG", "JPEG", "PNG", "IMAGE/JPEG", "IMAGE/PNG"].includes(
    item.evidenceType.toUpperCase()
  )
  return (
    <span className="flex size-14 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-border bg-muted text-muted-foreground">
      {isImage && url && !failed ? (
        // Original evidence URLs may be signed; load directly without an optimization proxy.
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={url}
          alt=""
          width={64}
          height={64}
          loading="lazy"
          decoding="async"
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
          className="size-full object-contain transition-transform group-hover:scale-105 motion-reduce:transform-none"
        />
      ) : (
        <FileText size={25} aria-hidden="true" />
      )}
    </span>
  )
}

export const MODERATION_ACTION_META: Record<
  string,
  { label: string; dot: string }
> = {
  APPROVE: {
    label: "Đã chấp thuận",
    dot: "bg-emerald-500 dark:bg-emerald-400",
  },
  REJECT: {
    label: "Từ chối",
    dot: "bg-rose-500 dark:bg-rose-400",
  },
  IN_REVIEW: {
    label: "Bắt đầu kiểm duyệt",
    dot: "bg-sky-500 dark:bg-sky-400",
  },
}
