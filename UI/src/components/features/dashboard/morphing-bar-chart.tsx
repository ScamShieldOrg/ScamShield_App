// Lucian UX/UI Prompt #095 · MIT License (c) 2026 Seokwoooo · https://lucianlabs.dev/uxui-prompt/#095
"use client"

import { useId, useMemo, useRef, useState } from "react"
import { AnimatePresence, MotionConfig, motion } from "motion/react"
import { cn } from "@/lib/utils"

const EASE_OUT = [0.16, 1, 0.3, 1] as const
const PILL_SPRING = { type: "spring" as const, stiffness: 420, damping: 32 }
const viNf = new Intl.NumberFormat("vi-VN")

export interface MorphingBarDataset {
  key: string
  shortLabel: string
  title: string
  periodLabel: string
  changeRatio?: number | null
  labels: string[]
  fullLabels: string[]
  values: number[]
}

export interface MorphingBarChartProps {
  datasets: MorphingBarDataset[]
  unitSuffix?: string
  ariaLabel?: string
  className?: string
}

function niceCeiling(maxVal: number): number {
  const safe = Math.max(3, maxVal)
  const p = Math.pow(10, Math.floor(Math.log10(safe / 3)))
  const step =
    [1, 2, 2.5, 5, 10]
      .map((k) => k * p)
      .find((k) => k * 3 >= safe) ?? 10 * p
  return step * 3
}

function formatAxisTick(v: number): string {
  if (!v) return "0"
  if (v >= 1000) return `${+(v / 1000).toFixed(1)}K`
  return String(Math.round(v))
}

function formatDeltaPct(current: number, previous: number): {
  text: string
  negative: boolean
} {
  if (!previous) {
    return { text: current > 0 ? "+100%" : "0%", negative: false }
  }
  const r = (current - previous) / previous
  return {
    text: `${r >= 0 ? "+" : "−"}${Math.abs(Math.round(r * 100))}%`,
    negative: r < 0,
  }
}

export function MorphingBarChart({
  datasets,
  unitSuffix = "",
  ariaLabel = "Biểu đồ cột xu hướng báo cáo",
  className = "",
}: MorphingBarChartProps) {
  const pillId = useId()
  const [selectedSet, setSelectedSet] = useState(0)
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null)
  const [pinnedIdx, setPinnedIdx] = useState<number | null>(null)
  const barRefs = useRef<(HTMLButtonElement | null)[]>([])

  const safeSetIndex = Math.min(selectedSet, Math.max(0, datasets.length - 1))
  const currentDataset = datasets[safeSetIndex]

  const stats = useMemo(() => {
    if (!currentDataset || currentDataset.values.length === 0) {
      return { max: 3, mean: 0, sum: 0 }
    }
    const vals = currentDataset.values
    const sum = vals.reduce((a, b) => a + b, 0)
    const maxVal = Math.max(...vals, 1)
    return {
      max: niceCeiling(maxVal),
      mean: sum / vals.length,
      sum,
    }
  }, [currentDataset])

  if (!currentDataset) return null

  const formatVal = (v: number) => `${viNf.format(Math.round(v))}${unitSuffix}`
  const activeIdx = hoveredIdx ?? pinnedIdx
  const validActiveIdx =
    activeIdx !== null && activeIdx < currentDataset.values.length
      ? activeIdx
      : null

  const headerLabel =
    validActiveIdx !== null
      ? (currentDataset.fullLabels[validActiveIdx] ??
        currentDataset.labels[validActiveIdx] ??
        currentDataset.title)
      : currentDataset.title

  const headerValue =
    validActiveIdx !== null
      ? currentDataset.values[validActiveIdx]
      : stats.sum

  const headerDelta = (() => {
    if (validActiveIdx !== null) {
      if (validActiveIdx === 0) return null
      const d = formatDeltaPct(
        currentDataset.values[validActiveIdx],
        currentDataset.values[validActiveIdx - 1]
      )
      return { text: `${d.text} so với trước`, negative: d.negative }
    }
    const r = currentDataset.changeRatio
    if (r === null || r === undefined || !Number.isFinite(r)) return null
    return {
      text: `${r >= 0 ? "+" : "−"}${Math.abs(Math.round(r * 100))}% ${currentDataset.periodLabel}`,
      negative: r < 0,
    }
  })()

  const meanRatio = Math.max(0, Math.min(1, stats.mean / stats.max))
  const n = currentDataset.values.length

  const handleBarKeyDown = (e: React.KeyboardEvent, idx: number) => {
    let next: number | null = null
    if (e.key === "ArrowRight") next = idx + 1
    else if (e.key === "ArrowLeft") next = idx - 1
    else if (e.key === "Home") next = 0
    else if (e.key === "End") next = n - 1
    if (next === null) return
    e.preventDefault()
    const clamped = Math.max(0, Math.min(n - 1, next))
    barRefs.current[clamped]?.focus()
    setHoveredIdx(clamped)
  }

  return (
    <MotionConfig reducedMotion="user">
      <div
        className={cn(
          "rounded-xl border border-black/10 bg-card p-5 text-card-foreground shadow-[0_8px_30px_rgb(15,23,42,0.06),0_1px_2px_rgb(15,23,42,0.04)] dark:border-white/10 dark:shadow-[0_16px_44px_rgb(0,0,0,0.45),inset_0_1px_0_rgb(255,255,255,0.08)]",
          className
        )}
      >
        <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-medium text-muted-foreground">
                {headerLabel}
              </span>
              {headerDelta ? (
                <span
                  className={cn(
                    "inline-flex items-center rounded-md border px-1.5 py-0.5 text-xs font-medium tabular-nums",
                    headerDelta.negative
                      ? "border-rose-500/25 bg-rose-500/10 text-rose-800 dark:bg-rose-500/15 dark:text-rose-200"
                      : "border-emerald-500/25 bg-emerald-500/10 text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-200"
                  )}
                >
                  {headerDelta.text}
                </span>
              ) : null}
            </div>
            <motion.p
              key={`${safeSetIndex}-${validActiveIdx ?? "sum"}-${headerValue}`}
              initial={{ opacity: 0.65, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.16, ease: EASE_OUT }}
              className="font-heading text-2xl font-bold tracking-[-0.02em] text-foreground tabular-nums"
            >
              {formatVal(headerValue)}
            </motion.p>
          </div>

          {datasets.length > 1 ? (
            <div
              role="group"
              aria-label="Chu kỳ biểu đồ"
              className="inline-flex items-center gap-1 rounded-lg border border-border/70 bg-muted/40 p-1"
            >
              {datasets.map((d, idx) => {
                const isSelected = idx === safeSetIndex
                return (
                  <button
                    key={d.key}
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => {
                      setSelectedSet(idx)
                      setHoveredIdx(null)
                      setPinnedIdx(null)
                    }}
                    className={cn(
                      "relative cursor-pointer rounded-md px-2.5 py-1 text-xs font-medium transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
                      isSelected
                        ? "text-foreground"
                        : "text-muted-foreground hover:text-foreground"
                    )}
                  >
                    {isSelected ? (
                      <motion.span
                        layoutId={`bar-period-${pillId}`}
                        transition={PILL_SPRING}
                        className="absolute inset-0 rounded-md border border-black/10 bg-background shadow-xs dark:border-white/10"
                      />
                    ) : null}
                    <span className="relative z-10">{d.shortLabel}</span>
                  </button>
                )
              })}
            </div>
          ) : null}
        </div>

        <div
          className="relative h-56 select-none pt-6 pb-7 pl-10"
          onPointerLeave={() => setHoveredIdx(null)}
        >
          {/* Horizontal gridlines */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-6 bottom-7"
          >
            {[0, 1, 2, 3].map((k) => {
              const frac = k / 3
              const hideLabel = Math.abs(frac - meanRatio) < 0.08
              return (
                <div
                  key={k}
                  style={{ bottom: `${(frac * 100).toFixed(2)}%` }}
                  className="absolute inset-x-0 flex items-center"
                >
                  <span
                    className={cn(
                      "w-9 pr-2 text-right font-mono text-xs text-muted-foreground tabular-nums transition-opacity duration-150",
                      hideLabel && "opacity-0"
                    )}
                  >
                    {formatAxisTick((stats.max * k) / 3)}
                  </span>
                  <div className="h-px flex-1 border-b border-dashed border-border/70" />
                </div>
              )
            })}

            {/* Average reference line */}
            <div
              style={{ bottom: `${(meanRatio * 100).toFixed(2)}%` }}
              className="absolute inset-x-0 flex items-center transition-[bottom] duration-200 ease-[cubic-bezier(0.16,1,0.3,1)]"
            >
              <span className="w-9 pr-2 text-right font-mono text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                TB
              </span>
              <div className="h-px flex-1 border-b border-dashed border-emerald-600/60 dark:border-emerald-400/60" />
            </div>
          </div>

          {/* Bars */}
          <div
            role="group"
            aria-label={ariaLabel}
            className="relative z-10 flex h-full items-end gap-1.5 sm:gap-2"
          >
            {currentDataset.values.map((val, idx) => {
              const ratio = Math.max(0.02, Math.min(1, val / stats.max))
              const isActive = validActiveIdx === idx
              const isPinned = pinnedIdx === idx
              const isDimmed = validActiveIdx !== null && !isActive
              const isLast = idx === n - 1
              const barDelta =
                idx > 0
                  ? formatDeltaPct(val, currentDataset.values[idx - 1])
                  : null

              return (
                <div
                  key={`${currentDataset.key}-${idx}`}
                  className="relative flex h-full min-w-0 flex-1 flex-col items-center justify-end"
                >
                  <AnimatePresence>
                    {isActive ? (
                      <motion.div
                        initial={{ opacity: 0, y: 4 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: 2 }}
                        transition={{ duration: 0.14, ease: EASE_OUT }}
                        className="pointer-events-none absolute -top-7 left-1/2 z-20 flex -translate-x-1/2 items-center gap-1.5 rounded-md border border-black/10 bg-popover px-2 py-0.5 whitespace-nowrap text-xs font-semibold text-popover-foreground shadow-sm dark:border-white/12"
                      >
                        <span className="tabular-nums">{formatVal(val)}</span>
                        {barDelta ? (
                          <span
                            className={cn(
                              "font-mono text-xs tabular-nums",
                              barDelta.negative
                                ? "text-rose-700 dark:text-rose-300"
                                : "text-emerald-700 dark:text-emerald-300"
                            )}
                          >
                            {barDelta.text}
                          </span>
                        ) : null}
                      </motion.div>
                    ) : null}
                  </AnimatePresence>

                  <button
                    ref={(el) => {
                      barRefs.current[idx] = el
                    }}
                    type="button"
                    aria-label={`${currentDataset.fullLabels[idx] ?? currentDataset.labels[idx]} ${formatVal(val)}`}
                    aria-pressed={isPinned}
                    onPointerEnter={() => setHoveredIdx(idx)}
                    onFocus={() => setHoveredIdx(idx)}
                    onBlur={() => setHoveredIdx(null)}
                    onClick={() =>
                      setPinnedIdx((prev) => (prev === idx ? null : idx))
                    }
                    onKeyDown={(e) => handleBarKeyDown(e, idx)}
                    className="group relative flex h-full w-full cursor-pointer items-end justify-center rounded-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                  >
                    <motion.div
                      initial={{ scaleY: 0 }}
                      animate={{ scaleY: ratio }}
                      transition={{
                        duration: 0.22,
                        delay: Math.min(idx * 0.015, 0.15),
                        ease: EASE_OUT,
                      }}
                      className={cn(
                        "h-full w-full max-w-9 origin-bottom rounded-t-md transition-[background-color,opacity] duration-150",
                        isActive || isLast
                          ? "bg-emerald-600 dark:bg-emerald-500"
                          : "bg-emerald-600/35 group-hover:bg-emerald-600/70 dark:bg-emerald-400/30 dark:group-hover:bg-emerald-400/65",
                        isDimmed && "opacity-40",
                        isPinned &&
                          "ring-2 ring-emerald-700/50 ring-offset-1 ring-offset-card dark:ring-emerald-300/60"
                      )}
                    />
                  </button>

                  <span
                    className={cn(
                      "pointer-events-none absolute -bottom-6 truncate text-xs tabular-nums transition-colors duration-150",
                      isActive || isLast
                        ? "font-semibold text-foreground"
                        : "text-muted-foreground"
                    )}
                  >
                    {currentDataset.labels[idx] ?? ""}
                  </span>
                </div>
              )
            })}
          </div>
        </div>
      </div>
    </MotionConfig>
  )
}
