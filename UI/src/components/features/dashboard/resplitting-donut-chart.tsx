// Lucian UX/UI Prompt #097 · MIT License (c) 2026 Seokwoooo · https://lucianlabs.dev/uxui-prompt/#097
"use client"

import { useMemo, useState } from "react"
import { MotionConfig, motion } from "motion/react"
import { cn } from "@/lib/utils"

const EASE_OUT = [0.16, 1, 0.3, 1] as const
const viNf = new Intl.NumberFormat("vi-VN")
const RADIUS = 80
const CIRCUMFERENCE = 2 * Math.PI * RADIUS
const GAP = 3

export interface ResplittingDonutItem {
  label: string
  value: number
  color: string
}

export interface ResplittingDonutChartProps {
  eyebrow: string
  title: string
  items: ResplittingDonutItem[]
  totalLabel?: string
  subLabel?: string
  unitLabel?: string
  className?: string
}

export function ResplittingDonutChart({
  eyebrow,
  title,
  items,
  totalLabel = "Tổng báo cáo",
  subLabel = "Nhấn danh mục để lọc",
  unitLabel = "",
  className = "",
}: ResplittingDonutChartProps) {
  const [disabledSet, setDisabledSet] = useState<Set<string>>(() => new Set())
  const [activeIndex, setActiveIndex] = useState<number | null>(null)
  const [shakeIndex, setShakeIndex] = useState<number | null>(null)

  const enabledFlags = useMemo(
    () => items.map((item) => !disabledSet.has(item.label)),
    [items, disabledSet]
  )

  const enabledCount = enabledFlags.filter(Boolean).length
  const grandTotal = useMemo(
    () => items.reduce((sum, item) => sum + item.value, 0),
    [items]
  )
  const activeTotal = useMemo(
    () =>
      items.reduce(
        (sum, item, idx) => sum + (enabledFlags[idx] ? item.value : 0),
        0
      ),
    [items, enabledFlags]
  )

  const slices = useMemo(() => {
    const denom = activeTotal || 1
    return items.reduce<{
      acc: number
      list: Array<{
        item: ResplittingDonutItem
        enabled: boolean
        visibleLen: number
        dashOffset: number
        dx: number
        dy: number
      }>
    }>(
      (state, item, idx) => {
        const enabled = enabledFlags[idx]
        const fraction = enabled ? item.value / denom : 0
        const len = fraction * CIRCUMFERENCE
        const visibleLen = Math.max(0, len - GAP)
        const dashOffset = -state.acc - GAP / 2
        const midAngle =
          ((state.acc + len / 2) / CIRCUMFERENCE) * Math.PI * 2 - Math.PI / 2
        state.list.push({
          item,
          enabled,
          visibleLen,
          dashOffset,
          dx: Math.cos(midAngle) * 6,
          dy: Math.sin(midAngle) * 6,
        })
        return { acc: state.acc + len, list: state.list }
      },
      { acc: 0, list: [] }
    ).list
  }, [items, enabledFlags, activeTotal])

  if (items.length === 0) return null

  const formatVal = (v: number) => `${viNf.format(Math.round(v))}${unitLabel}`

  const toggleItem = (idx: number) => {
    const label = items[idx].label
    const isCurrentlyEnabled = enabledFlags[idx]
    if (isCurrentlyEnabled && enabledCount <= 1) {
      setShakeIndex(idx)
      window.setTimeout(() => setShakeIndex(null), 260)
      return
    }
    setDisabledSet((prev) => {
      const next = new Set(prev)
      if (isCurrentlyEnabled) {
        next.add(label)
      } else {
        next.delete(label)
      }
      return next
    })
    if (isCurrentlyEnabled && activeIndex === idx) {
      setActiveIndex(null)
    }
  }

  const focusedSlice =
    activeIndex !== null && enabledFlags[activeIndex]
      ? items[activeIndex]
      : null

  const centerTop = focusedSlice
    ? focusedSlice.label
    : enabledCount === items.length
      ? totalLabel
      : `Đang chọn ${enabledCount}`

  const centerValue = focusedSlice
    ? formatVal(focusedSlice.value)
    : formatVal(activeTotal)

  const centerSub = focusedSlice
    ? activeTotal > 0
      ? `${Math.round((focusedSlice.value / activeTotal) * 100)}% tổng số`
      : "0%"
    : enabledCount === items.length
      ? subLabel
      : `trên tổng ${formatVal(grandTotal)}`

  return (
    <MotionConfig reducedMotion="user">
      <div
        className={cn(
          "flex flex-col gap-4 rounded-xl border border-black/10 bg-card p-5 text-card-foreground shadow-[0_8px_30px_rgb(15,23,42,0.06),0_1px_2px_rgb(15,23,42,0.04)] dark:border-white/10 dark:shadow-[0_16px_44px_rgb(0,0,0,0.45),inset_0_1px_0_rgb(255,255,255,0.08)]",
          className
        )}
      >
        <div className="space-y-0.5">
          <p className="text-xs font-medium text-muted-foreground">{eyebrow}</p>
          <h3 className="font-heading text-base font-semibold tracking-[-0.02em] text-foreground">
            {title}
          </h3>
        </div>

        <div className="relative mx-auto flex h-56 w-56 items-center justify-center">
          <svg
            viewBox="0 0 216 216"
            aria-hidden="true"
            onPointerLeave={() => setActiveIndex(null)}
            className="h-full w-full overflow-visible"
          >
            <circle
              cx="108"
              cy="108"
              r={RADIUS}
              fill="none"
              strokeWidth="18"
              className="stroke-muted/50"
            />
            <g transform="rotate(-90 108 108)">
              {slices.map((slice, idx) => {
                const isFocused = activeIndex === idx && slice.enabled
                const isDimmed =
                  activeIndex !== null &&
                  enabledFlags[activeIndex] &&
                  !isFocused

                return (
                  <motion.circle
                    key={slice.item.label}
                    cx="108"
                    cy="108"
                    r={RADIUS}
                    fill="none"
                    stroke={slice.item.color}
                    strokeWidth={isFocused ? 22 : 18}
                    strokeLinecap="butt"
                    initial={false}
                    animate={{
                      strokeDasharray: `${slice.visibleLen.toFixed(2)} ${CIRCUMFERENCE.toFixed(2)}`,
                      strokeDashoffset: slice.dashOffset,
                      opacity: !slice.enabled ? 0 : isDimmed ? 0.35 : 1,
                      x: isFocused ? slice.dy : 0,
                      y: isFocused ? -slice.dx : 0,
                    }}
                    transition={{ duration: 0.22, ease: EASE_OUT }}
                    onPointerEnter={() => setActiveIndex(idx)}
                    onClick={() => toggleItem(idx)}
                    className="cursor-pointer"
                  />
                )
              })}
            </g>
          </svg>

          <div
            aria-live="polite"
            className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center px-8 text-center"
          >
            <span className="line-clamp-1 text-xs font-medium text-muted-foreground">
              {centerTop}
            </span>
            <motion.span
              key={centerValue}
              initial={{ opacity: 0.6, y: 3 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.16, ease: EASE_OUT }}
              className="font-heading text-2xl font-bold tracking-[-0.02em] text-foreground tabular-nums"
            >
              {centerValue}
            </motion.span>
            <span className="line-clamp-1 text-xs text-muted-foreground tabular-nums">
              {centerSub}
            </span>
          </div>
        </div>

        <div
          role="group"
          aria-label="Danh mục phân bố"
          onPointerLeave={() => setActiveIndex(null)}
          className="grid grid-cols-1 gap-1.5 sm:grid-cols-2"
        >
          {items.map((item, idx) => {
            const isEnabled = enabledFlags[idx]
            const isFocused = activeIndex === idx
            const isShaking = shakeIndex === idx

            return (
              <motion.button
                key={item.label}
                type="button"
                aria-pressed={isEnabled}
                aria-label={`${item.label} ${formatVal(item.value)}, ${isEnabled ? "đang bật" : "đã ẩn"}`}
                animate={
                  isShaking ? { x: [0, -5, 4, 0] } : { x: 0 }
                }
                transition={{ duration: 0.22 }}
                onPointerEnter={() => setActiveIndex(idx)}
                onFocus={() => setActiveIndex(idx)}
                onBlur={() => setActiveIndex(null)}
                onClick={() => toggleItem(idx)}
                className={cn(
                  "flex min-h-9 cursor-pointer items-center gap-2 rounded-lg border px-2.5 py-1.5 text-left transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
                  isFocused
                    ? "border-emerald-500/35 bg-emerald-500/10 dark:border-emerald-400/35 dark:bg-emerald-500/15"
                    : "border-border/70 bg-muted/30 hover:bg-muted/60",
                  !isEnabled && "opacity-45"
                )}
              >
                <span
                  aria-hidden="true"
                  className="h-2.5 w-2.5 shrink-0 rounded-full"
                  style={{ backgroundColor: item.color }}
                />
                <span
                  className={cn(
                    "min-w-0 flex-1 truncate text-xs font-medium text-foreground",
                    !isEnabled && "line-through"
                  )}
                >
                  {item.label}
                </span>
                <span className="shrink-0 font-mono text-xs text-muted-foreground tabular-nums">
                  {viNf.format(Math.round(item.value))}
                </span>
              </motion.button>
            )
          })}
        </div>
      </div>
    </MotionConfig>
  )
}
