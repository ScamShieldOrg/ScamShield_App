// Lucian UX/UI Prompt #299 · MIT License (c) 2026 Seokwoooo · https://lucianlabs.dev/uxui-prompt/#299
"use client"

import { useState } from "react"
import Link from "next/link"
import { AnimatePresence, MotionConfig, motion } from "motion/react"
import { ArrowRight, Warning } from "@phosphor-icons/react"
import { cn } from "@/lib/utils"

export interface UsageMeterRow {
  id: string
  label: string
  current: number
  limit: number
  unit?: string
  projected?: number
  overrunNote?: string
  warnThreshold?: number
}

export interface UsageMeterProps {
  title: string
  subtitle?: string
  rows: UsageMeterRow[]
  warningText?: string
  actionHref?: string
  actionLabel?: string
  showForecastToggle?: boolean
  className?: string
}

const viNf = new Intl.NumberFormat("vi-VN")

function formatMetric(value: number, unit?: string) {
  const formatted = viNf.format(Math.round(value))
  return unit ? `${formatted} ${unit}` : formatted
}

export function UsageMeter({
  title,
  subtitle,
  rows,
  warningText = "Bạn sắp chạm ngưỡng hạn mức · nâng hạng uy tín để tăng thêm lượt",
  actionHref,
  actionLabel,
  showForecastToggle = true,
  className = "",
}: UsageMeterProps) {
  const [forecastOn, setForecastOn] = useState(false)

  const hasWarning = rows.some((row) => {
    const max = Math.max(1, row.limit)
    const ratio = row.current / max
    const threshold = row.warnThreshold ?? 0.8
    return ratio >= threshold
  })

  return (
    <MotionConfig reducedMotion="user">
      <div
        className={cn(
          "rounded-xl border border-black/10 bg-white p-5 dark:border-white/12 dark:bg-slate-900",
          "shadow-[0_8px_30px_rgb(15,23,42,0.06),0_1px_2px_rgb(15,23,42,0.04)] dark:shadow-[0_16px_44px_rgb(0,0,0,0.45),inset_0_1px_0_rgb(255,255,255,0.08)]",
          className
        )}
      >
        <AnimatePresence initial={false}>
          {hasWarning ? (
            <motion.div
              initial={{ opacity: 0, y: -4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
              role="status"
              className="mb-4 flex items-start gap-2.5 rounded-lg border border-amber-500/25 bg-amber-500/10 px-3.5 py-2.5 text-xs font-medium leading-relaxed text-amber-900 dark:bg-amber-500/15 dark:text-amber-200"
            >
              <Warning
                size={16}
                weight="fill"
                aria-hidden="true"
                className="mt-0.5 shrink-0 text-amber-600 dark:text-amber-400"
              />
              <span>{warningText}</span>
            </motion.div>
          ) : null}
        </AnimatePresence>

        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h3 className="font-heading text-base font-semibold tracking-[-0.02em] text-slate-900 dark:text-slate-100">
              {title}
            </h3>
            {subtitle ? (
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                {subtitle}
              </p>
            ) : null}
          </div>

          {showForecastToggle ? (
            <button
              type="button"
              role="switch"
              aria-checked={forecastOn}
              onClick={() => setForecastOn((prev) => !prev)}
              className="inline-flex min-h-9 items-center gap-2 rounded-full border border-black/10 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-500 dark:border-white/12 dark:bg-slate-800/80 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              <span>Dự báo</span>
              <span
                aria-hidden="true"
                className={cn(
                  "relative inline-flex h-5 w-9 shrink-0 items-center rounded-full p-0.5 transition-colors",
                  forecastOn
                    ? "bg-emerald-600 dark:bg-emerald-500"
                    : "bg-slate-300 dark:bg-slate-700"
                )}
              >
                <motion.span
                  layout
                  transition={{ type: "spring", stiffness: 420, damping: 32 }}
                  className={cn(
                    "h-4 w-4 rounded-full bg-white shadow-xs",
                    forecastOn ? "ml-auto" : "mr-auto"
                  )}
                />
              </span>
            </button>
          ) : null}
        </div>

        <div className="mt-5 space-y-4">
          {rows.map((row) => {
            const max = Math.max(1, row.limit)
            const pct = Math.max(0, Math.min(1, row.current / max))
            const threshold = row.warnThreshold ?? 0.8
            const isMax = pct >= 1
            const isHi = pct >= threshold && pct < 1
            const projected =
              row.projected ?? Math.min(max * 1.12, row.current * 1.18)
            const projPct = Math.max(pct, Math.min(1, projected / max))
            const willOver = projected > max

            return (
              <div key={row.id} className="space-y-1.5">
                <div className="flex items-baseline justify-between gap-2 text-xs">
                  <span className="font-medium text-slate-700 dark:text-slate-300">
                    {row.label}
                  </span>
                  <span className="tabular-nums text-slate-500 dark:text-slate-400">
                    <strong className="font-semibold text-slate-900 dark:text-slate-100">
                      {formatMetric(row.current, row.unit)}
                    </strong>{" "}
                    / {formatMetric(row.limit, row.unit)}{" "}
                    <span className="ml-1 text-slate-400 dark:text-slate-500">
                      ({Math.round(pct * 100)}%)
                    </span>
                  </span>
                </div>

                <div
                  className="relative h-2.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800"
                  role="progressbar"
                  aria-label={row.label}
                  aria-valuemin={0}
                  aria-valuemax={row.limit}
                  aria-valuenow={Math.round(row.current)}
                >
                  {forecastOn ? (
                    <motion.span
                      aria-hidden="true"
                      initial={{ scaleX: pct }}
                      animate={{ scaleX: projPct }}
                      transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
                      className={cn(
                        "absolute inset-0 origin-left rounded-full opacity-35",
                        willOver ? "bg-rose-500" : "bg-emerald-500"
                      )}
                    />
                  ) : null}

                  <motion.span
                    aria-hidden="true"
                    initial={{ scaleX: 0 }}
                    animate={{ scaleX: pct }}
                    transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
                    className={cn(
                      "absolute inset-0 origin-left rounded-full",
                      isMax
                        ? "bg-rose-500"
                        : isHi
                          ? "bg-amber-500"
                          : "bg-emerald-600 dark:bg-emerald-500"
                    )}
                  />
                </div>

                <AnimatePresence initial={false}>
                  {forecastOn && willOver ? (
                    <motion.p
                      initial={{ opacity: 0, y: -2 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -2 }}
                      transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
                      className="text-xs font-medium text-rose-700 dark:text-rose-300"
                    >
                      {row.overrunNote ??
                        "Dự kiến chạm ngưỡng sớm nếu duy trì tốc độ này"}
                    </motion.p>
                  ) : null}
                </AnimatePresence>
              </div>
            )
          })}
        </div>

        {hasWarning && actionHref && actionLabel ? (
          <div className="mt-5 flex justify-end border-t border-black/8 pt-4 dark:border-white/10">
            <Link
              href={actionHref}
              className="inline-flex min-h-10 items-center justify-center gap-2 rounded-full bg-emerald-600 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-emerald-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-500 dark:bg-emerald-500 dark:text-slate-950 dark:hover:bg-emerald-400"
            >
              <span>{actionLabel}</span>
              <ArrowRight size={14} weight="bold" aria-hidden="true" />
            </Link>
          </div>
        ) : null}
      </div>
    </MotionConfig>
  )
}
