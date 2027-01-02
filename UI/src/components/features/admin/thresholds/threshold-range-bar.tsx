import { cn } from "@/lib/utils"
import { formatThresholdPercent } from "./threshold-presets"

interface ThresholdRangeBarProps {
  low: number
  high: number
  variant: "tier1" | "tier2"
  title?: string
  compact?: boolean
}

const SEGMENT_META = {
  tier1: {
    lowLabel: "LOW_RISK (Nhanh)",
    midLabel: "Chuyển lên Tier-2",
    highLabel: "SCAM_RISK (Nhanh)",
  },
  tier2: {
    lowLabel: "LOW_RISK",
    midLabel: "UNKNOWN",
    highLabel: "SCAM_RISK",
  },
} as const

function clampRatio(value: number): number {
  if (!Number.isFinite(value)) return 0
  return Math.min(1, Math.max(0, value))
}

export function ThresholdRangeBar({
  low,
  high,
  variant,
  title,
  compact = false,
}: ThresholdRangeBarProps) {
  const safeLow = clampRatio(low)
  const safeHigh = Math.max(safeLow, clampRatio(high))

  const lowWidth = safeLow * 100
  const midWidth = Math.max(0, (safeHigh - safeLow) * 100)
  const highWidth = Math.max(0, (1 - safeHigh) * 100)

  const labels = SEGMENT_META[variant]
  const lowPct = formatThresholdPercent(safeLow)
  const highPct = formatThresholdPercent(safeHigh)

  return (
    <div className={cn("space-y-2", compact ? "text-[11px]" : "text-xs")}>
      {title && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="font-semibold text-foreground">{title}</p>
          <span className="font-mono text-[11px] text-muted-foreground tabular-nums">
            0% → {lowPct} → {highPct} → 100%
          </span>
        </div>
      )}

      <div
        role="img"
        aria-label={`${title ?? "Phân vùng ngưỡng"}: ${labels.lowLabel} từ 0% đến ${lowPct}, ${labels.midLabel} từ ${lowPct} đến ${highPct}, ${labels.highLabel} từ ${highPct} đến 100%`}
        className="flex h-3 w-full overflow-hidden rounded-full border border-border/80 bg-muted"
      >
        <div
          style={{ width: `${lowWidth}%` }}
          className="h-full bg-emerald-600 transition-[width] duration-200 dark:bg-emerald-500"
          title={`${labels.lowLabel}: 0% – ${lowPct}`}
        />
        <div
          style={{ width: `${midWidth}%` }}
          className="h-full bg-amber-500 transition-[width] duration-200 dark:bg-amber-400"
          title={`${labels.midLabel}: ${lowPct} – ${highPct}`}
        />
        <div
          style={{ width: `${highWidth}%` }}
          className="h-full bg-rose-600 transition-[width] duration-200 dark:bg-rose-500"
          title={`${labels.highLabel}: ${highPct} – 100%`}
        />
      </div>

      <div className="grid gap-2 sm:grid-cols-3">
        <div className="flex items-center justify-between gap-2 rounded-md border border-border/70 bg-muted/30 px-2.5 py-1.5">
          <span className="inline-flex min-w-0 items-center gap-1.5">
            <span
              aria-hidden="true"
              className="size-2 shrink-0 rounded-full bg-emerald-600 dark:bg-emerald-500"
            />
            <span className="truncate font-medium text-foreground">
              {labels.lowLabel}
            </span>
          </span>
          <span className="shrink-0 font-mono text-[11px] text-muted-foreground tabular-nums">
            0%–{lowPct}
          </span>
        </div>

        <div className="flex items-center justify-between gap-2 rounded-md border border-border/70 bg-muted/30 px-2.5 py-1.5">
          <span className="inline-flex min-w-0 items-center gap-1.5">
            <span
              aria-hidden="true"
              className="size-2 shrink-0 rounded-full bg-amber-500 dark:bg-amber-400"
            />
            <span className="truncate font-medium text-foreground">
              {labels.midLabel}
            </span>
          </span>
          <span className="shrink-0 font-mono text-[11px] text-muted-foreground tabular-nums">
            {lowPct}–{highPct}
          </span>
        </div>

        <div className="flex items-center justify-between gap-2 rounded-md border border-border/70 bg-muted/30 px-2.5 py-1.5">
          <span className="inline-flex min-w-0 items-center gap-1.5">
            <span
              aria-hidden="true"
              className="size-2 shrink-0 rounded-full bg-rose-600 dark:bg-rose-500"
            />
            <span className="truncate font-medium text-foreground">
              {labels.highLabel}
            </span>
          </span>
          <span className="shrink-0 font-mono text-[11px] text-muted-foreground tabular-nums">
            {highPct}–100%
          </span>
        </div>
      </div>
    </div>
  )
}
