// Lucian UX/UI Prompt #098 · MIT License (c) 2026 Seokwoooo · https://lucianlabs.dev/uxui-prompt/#098
"use client"

import { useEffect, useId, useMemo, useRef, useState } from "react"
import { AnimatePresence, MotionConfig, motion } from "motion/react"
import { CaretDown, CaretUp, Pause, Play } from "@phosphor-icons/react"
import { cn } from "@/lib/utils"

const EASE_OUT = [0.16, 1, 0.3, 1] as const
const viNf = new Intl.NumberFormat("vi-VN")

const SERIES_POINTS = 24
const CHART_WIDTH = 340
const CHART_HEIGHT = 112
const X_STEP = (CHART_WIDTH - 16) / (SERIES_POINTS - 1)

export interface RollingMetricItem {
  name: string
  title: string
  value: number
  base: number
  hasComparison?: boolean
  vol?: number
  tail?: string
  head?: string
  decimals?: number
}

export interface RollingMetricCardProps {
  metrics: RollingMetricItem[]
  comparisonLabel?: string
  livePulse?: boolean
  className?: string
}

function formatMetricValue(metric: RollingMetricItem, val: number): string {
  const formatted =
    metric.decimals && metric.decimals > 0
      ? val.toFixed(metric.decimals)
      : viNf.format(Math.max(0, Math.round(val)))
  return `${metric.head ?? ""}${formatted}${metric.tail ?? ""}`
}

function buildDeterministicSeries(
  base: number,
  target: number,
  n: number
): number[] {
  const start = Number.isFinite(base) ? base : target
  const out: number[] = []
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1)
    const smooth = t * t * (3 - 2 * t)
    out.push(start + (target - start) * smooth)
  }
  return out
}

function buildSparklineGeometry(series: number[]): {
  linePath: string
  areaPath: string
  endX: number
  endY: number
} {
  if (series.length === 0) {
    return { linePath: "", areaPath: "", endX: 0, endY: CHART_HEIGHT / 2 }
  }
  const minVal = Math.min(...series)
  const maxVal = Math.max(...series)
  const pad = (maxVal - minVal) * 0.35 || 1
  const domMin = minVal - pad
  const domMax = maxVal + pad

  const ys = series.map(
    (v) => 8 + (1 - (v - domMin) / (domMax - domMin)) * (CHART_HEIGHT - 16)
  )
  const linePath = ys
    .map((y, i) => `${i === 0 ? "M" : "L"}${(i * X_STEP).toFixed(1)} ${y.toFixed(1)}`)
    .join(" ")
  const lastIdx = ys.length - 1
  const endX = lastIdx * X_STEP
  const endY = ys[lastIdx]
  const areaPath = `${linePath} L${endX.toFixed(1)} ${CHART_HEIGHT + 4} L0 ${CHART_HEIGHT + 4} Z`

  return { linePath, areaPath, endX, endY }
}

export function RollingMetricCard({
  metrics,
  comparisonLabel = "so với kỳ trước",
  livePulse = false,
  className = "",
}: RollingMetricCardProps) {
  const rawId = useId()
  const gradId = `rolling-metric-gd-${rawId.replace(/:/g, "")}`
  const cardRef = useRef<HTMLDivElement>(null)

  const cappedMetrics = useMemo(() => metrics.slice(0, 3), [metrics])
  const [selectedIndex, setSelectedIndex] = useState(0)
  const [paused, setPaused] = useState(!livePulse)
  const [pulseOffsets, setPulseOffsets] = useState<Record<string, number[]>>({})

  const safeIndex = Math.min(selectedIndex, Math.max(0, cappedMetrics.length - 1))
  const activeMetric = cappedMetrics[safeIndex]

  useEffect(() => {
    if (!livePulse || paused || cappedMetrics.length === 0) return

    let visible = true
    let io: IntersectionObserver | null = null
    if (cardRef.current && "IntersectionObserver" in window) {
      io = new IntersectionObserver((entries) => {
        visible = entries[0]?.isIntersecting ?? true
      })
      io.observe(cardRef.current)
    }

    const timer = window.setInterval(() => {
      if (!visible || document.hidden) return
      const targetMetric = cappedMetrics[safeIndex]
      if (!targetMetric) return
      const vol =
        targetMetric.vol ?? Math.max(1, Math.round(targetMetric.value * 0.02))
      setPulseOffsets((prev) => {
        const key = targetMetric.name
        const current =
          prev[key] ??
          buildDeterministicSeries(
            targetMetric.base,
            targetMetric.value,
            SERIES_POINTS
          )
        const last = current[current.length - 1]
        const drift =
          (Math.random() - 0.5) * vol * 0.6 + (targetMetric.value - last) * 0.25
        const nextVal = Math.max(0, last + drift)
        return {
          ...prev,
          [key]: [...current.slice(1), nextVal],
        }
      })
    }, 3200)

    return () => {
      window.clearInterval(timer)
      io?.disconnect()
    }
  }, [livePulse, paused, cappedMetrics, safeIndex])

  if (!activeMetric) return null

  const getSeries = (m: RollingMetricItem): number[] => {
    if (livePulse && pulseOffsets[m.name]) {
      return pulseOffsets[m.name]
    }
    return buildDeterministicSeries(m.base, m.value, SERIES_POINTS)
  }

  const getDisplayValue = (m: RollingMetricItem): number => {
    if (!livePulse) return m.value
    const s = pulseOffsets[m.name]
    return s && s.length > 0 ? s[s.length - 1] : m.value
  }

  const activeSeries = getSeries(activeMetric)
  const activeValue = getDisplayValue(activeMetric)
  const formattedActive = formatMetricValue(activeMetric, activeValue)

  const deltaRatio =
    (activeValue - activeMetric.base) / (activeMetric.base || 1)
  const isUp = deltaRatio >= 0

  const geometry = buildSparklineGeometry(activeSeries)

  return (
    <MotionConfig reducedMotion="user">
      <div
        ref={cardRef}
        className={cn(
          "flex flex-col gap-3 rounded-xl border border-black/10 bg-card p-5 text-card-foreground shadow-[0_8px_30px_rgb(15,23,42,0.06),0_1px_2px_rgb(15,23,42,0.04)] dark:border-white/10 dark:shadow-[0_16px_44px_rgb(0,0,0,0.45),inset_0_1px_0_rgb(255,255,255,0.08)]",
          className
        )}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2">
            {livePulse ? (
              <span
                aria-hidden="true"
                className="relative flex h-2.5 w-2.5 shrink-0"
              >
                {!paused ? (
                  <span className="absolute inline-flex h-full w-full rounded-full bg-emerald-500 opacity-60 motion-safe:animate-ping" />
                ) : null}
                <span
                  className={cn(
                    "relative inline-flex h-2.5 w-2.5 rounded-full",
                    paused
                      ? "bg-muted-foreground/50"
                      : "bg-emerald-600 dark:bg-emerald-400"
                  )}
                />
              </span>
            ) : null}
            <span className="truncate text-xs font-semibold text-muted-foreground">
              {activeMetric.title}
            </span>
          </div>

          {livePulse ? (
            <button
              type="button"
              aria-pressed={paused}
              aria-label={
                paused
                  ? "Tiếp tục cập nhật trực tiếp"
                  : "Tạm dừng cập nhật trực tiếp"
              }
              onClick={() => setPaused((prev) => !prev)}
              className="inline-flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-full border border-border bg-background text-muted-foreground transition-colors duration-120 hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            >
              {paused ? (
                <Play size={14} weight="fill" aria-hidden="true" />
              ) : (
                <Pause size={14} weight="fill" aria-hidden="true" />
              )}
            </button>
          ) : null}
        </div>

        <div
          role="img"
          aria-label={`${activeMetric.title} ${formattedActive}`}
          className="flex items-baseline overflow-hidden font-heading text-3xl font-bold tracking-[-0.025em] text-foreground tabular-nums"
        >
          <AnimatePresence mode="popLayout" initial={false}>
            <motion.span
              key={`${activeMetric.name}-${formattedActive}`}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              transition={{ duration: 0.18, ease: EASE_OUT }}
              className="inline-block"
            >
              {formattedActive}
            </motion.span>
          </AnimatePresence>
        </div>

        {activeMetric.hasComparison !== false ? (
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span
              className={cn(
                "inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-xs font-semibold tabular-nums",
                isUp
                  ? "border-emerald-500/25 bg-emerald-500/10 text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-200"
                  : "border-rose-500/25 bg-rose-500/10 text-rose-800 dark:bg-rose-500/15 dark:text-rose-200"
              )}
            >
              {isUp ? (
                <CaretUp size={12} weight="fill" aria-hidden="true" />
              ) : (
                <CaretDown size={12} weight="fill" aria-hidden="true" />
              )}
              <span>{Math.abs(deltaRatio * 100).toFixed(1)}%</span>
            </span>
            <span className="text-xs text-muted-foreground">
              {comparisonLabel}
            </span>
          </div>
        ) : (
          <div className="text-xs text-muted-foreground">
            Ghi nhận trong kỳ hiện tại
          </div>
        )}

        <div aria-hidden="true" className="h-28 w-full overflow-hidden">
          <svg
            viewBox={`0 0 ${CHART_WIDTH} ${CHART_HEIGHT}`}
            preserveAspectRatio="none"
            className="h-full w-full"
          >
            <defs>
              <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
                <stop
                  offset="0%"
                  stopColor="#10B981"
                  stopOpacity="0.24"
                />
                <stop
                  offset="100%"
                  stopColor="#10B981"
                  stopOpacity="0"
                />
              </linearGradient>
            </defs>
            <motion.path
              d={geometry.areaPath}
              fill={`url(#${gradId})`}
              initial={false}
              animate={{ d: geometry.areaPath }}
              transition={{ duration: 0.22, ease: EASE_OUT }}
            />
            <motion.path
              d={geometry.linePath}
              fill="none"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="stroke-emerald-600 dark:stroke-emerald-400"
              initial={false}
              animate={{ d: geometry.linePath }}
              transition={{ duration: 0.22, ease: EASE_OUT }}
            />
            <motion.circle
              r="4.5"
              className="fill-emerald-600 stroke-card dark:fill-emerald-400"
              strokeWidth="2"
              initial={false}
              animate={{ cx: geometry.endX, cy: geometry.endY }}
              transition={{ duration: 0.22, ease: EASE_OUT }}
            />
          </svg>
        </div>

        {cappedMetrics.length > 1 ? (
          <div
            role="group"
            aria-label="Chọn chỉ số"
            className="grid grid-cols-1 gap-2 border-t border-border/70 pt-3 sm:grid-cols-3"
          >
            {cappedMetrics.map((m, idx) => {
              const isSelected = idx === safeIndex
              const mVal = getDisplayValue(m)
              const mRatio = (mVal - m.base) / (m.base || 1)
              return (
                <button
                  key={m.name}
                  type="button"
                  aria-pressed={isSelected}
                  onClick={() => setSelectedIndex(idx)}
                  className={cn(
                    "flex cursor-pointer flex-col items-start gap-0.5 rounded-lg border px-2.5 py-2 text-left transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
                    isSelected
                      ? "border-emerald-500/40 bg-emerald-500/10 dark:border-emerald-400/40 dark:bg-emerald-500/15"
                      : "border-border/70 bg-muted/30 hover:bg-muted/60"
                  )}
                >
                  <span className="truncate text-xs text-muted-foreground">
                    {m.name}
                  </span>
                  <span className="font-heading text-sm font-semibold text-foreground tabular-nums">
                    {formatMetricValue(m, mVal)}
                  </span>
                  <span
                    className={cn(
                      "font-mono text-xs font-medium tabular-nums",
                      m.hasComparison === false
                        ? "text-muted-foreground"
                        : mRatio < 0
                          ? "text-rose-700 dark:text-rose-300"
                          : "text-emerald-700 dark:text-emerald-300"
                    )}
                  >
                    {m.hasComparison === false
                      ? "—"
                      : `${mRatio >= 0 ? "+" : "−"}${Math.abs(mRatio * 100).toFixed(1)}%`}
                  </span>
                </button>
              )
            })}
          </div>
        ) : null}
      </div>
    </MotionConfig>
  )
}
