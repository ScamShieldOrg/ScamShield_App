"use client"

import { cn } from "@/lib/utils"

export interface CompactStatItem {
  label: string
  value: string
  valueClassName?: string
  subtext?: string
}

interface CompactStatsStripProps {
  items: CompactStatItem[]
  isLoading?: boolean
  skeletonCount?: number
  className?: string
}

function getGridColsClass(count: number) {
  if (count <= 3) {
    return "grid-cols-1 divide-y sm:grid-cols-3 sm:divide-x sm:divide-y-0"
  }
  return "grid-cols-1 divide-y sm:grid-cols-2 lg:grid-cols-4 lg:divide-x lg:divide-y-0"
}

export function CompactStatsStrip({
  items,
  isLoading = false,
  skeletonCount = 4,
  className,
}: CompactStatsStripProps) {
  const colClass = getGridColsClass(isLoading ? skeletonCount : items.length)

  if (isLoading) {
    return (
      <div
        className={cn(
          "grid divide-border/60 rounded-xl border border-border/70 bg-card/85 shadow-2xs motion-safe:animate-pulse dark:border-white/10",
          colClass,
          className
        )}
      >
        {Array.from({ length: skeletonCount }, (_, idx) => (
          <div key={idx} className="flex items-center justify-between gap-2 px-5 py-2.5">
            <div className="h-3.5 w-16 rounded bg-muted" />
            <div className="h-5 w-12 rounded bg-muted" />
          </div>
        ))}
      </div>
    )
  }

  return (
    <div
      className={cn(
        "grid divide-border/60 rounded-xl border border-border/70 bg-card/85 text-sm shadow-2xs dark:border-white/10",
        colClass,
        className
      )}
    >
      {items.map((item) => (
        <div
          key={item.label}
          className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5 px-5 py-2.5"
        >
          <span className="text-xs font-medium text-muted-foreground">
            {item.label}
          </span>
          <div className="flex items-baseline gap-1.5">
            <span
              className={cn(
                "font-heading text-base font-bold tracking-[-0.02em] tabular-nums",
                item.valueClassName ?? "text-foreground"
              )}
            >
              {item.value}
            </span>
            {item.subtext && (
              <span className="text-xs text-muted-foreground tabular-nums">
                ({item.subtext})
              </span>
            )}
          </div>
        </div>
      ))}
    </div>
  )
}
