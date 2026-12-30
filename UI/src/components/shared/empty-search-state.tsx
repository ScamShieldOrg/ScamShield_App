// Lucian UX/UI Prompt #092 · MIT License (c) 2026 Seokwoooo · https://lucianlabs.dev/uxui-prompt/#092
"use client"

import { MotionConfig, motion } from "motion/react"
import { ArrowRight, MagnifyingGlass } from "@phosphor-icons/react"
import { cn } from "@/lib/utils"

export interface FilterLoosenOption {
  id: string
  filterLabel: string
  resultHint: string
  onLoosen: () => void
}

export interface EmptySearchStateProps {
  title: string
  subtitle: string
  suggestions?: FilterLoosenOption[]
  quickActions?: Array<{ label: string; onClick: () => void }>
  className?: string
}

export function EmptySearchState({
  title,
  subtitle,
  suggestions = [],
  quickActions = [],
  className = "",
}: EmptySearchStateProps) {
  return (
    <MotionConfig reducedMotion="user">
      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
        role="status"
        className={cn(
          "flex flex-col items-center justify-center rounded-xl border border-dashed border-black/15 bg-slate-50/70 px-6 py-12 text-center dark:border-white/15 dark:bg-slate-900/50",
          className
        )}
      >
        <div
          className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl border border-emerald-500/20 bg-emerald-500/10 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300"
          aria-hidden="true"
        >
          <MagnifyingGlass size={26} weight="duotone" />
        </div>

        <p className="font-heading text-base font-semibold tracking-[-0.02em] text-slate-900 dark:text-slate-100">
          {title}
        </p>
        <p className="mt-1.5 max-w-[52ch] text-sm leading-relaxed text-slate-600 dark:text-slate-400">
          {subtitle}
        </p>

        {suggestions.length > 0 ? (
          <div className="mt-6 flex flex-wrap items-center justify-center gap-2">
            {suggestions.map((opt, index) => (
              <motion.button
                key={opt.id}
                type="button"
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{
                  duration: 0.18,
                  delay: Math.min(index * 0.04, 0.2),
                  ease: [0.16, 1, 0.3, 1],
                }}
                whileTap={{ scale: 0.97 }}
                aria-label={`Bỏ bộ lọc ${opt.filterLabel} để ${opt.resultHint}`}
                onClick={opt.onLoosen}
                className="group inline-flex min-h-10 items-center gap-2 rounded-full border border-black/10 bg-white px-4 py-2 text-xs font-medium text-slate-700 shadow-xs transition-colors hover:border-emerald-500/40 hover:bg-emerald-500/10 hover:text-emerald-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-500 dark:border-white/12 dark:bg-slate-900 dark:text-slate-200 dark:hover:border-emerald-400/40 dark:hover:bg-emerald-500/15 dark:hover:text-emerald-200"
              >
                <span className="text-slate-500 line-through decoration-slate-400 dark:text-slate-400">
                  {opt.filterLabel}
                </span>
                <span className="font-semibold text-slate-900 group-hover:text-emerald-800 dark:text-slate-100 dark:group-hover:text-emerald-200">
                  {opt.resultHint}
                </span>
                <ArrowRight
                  size={14}
                  weight="bold"
                  aria-hidden="true"
                  className="text-slate-400 transition-transform group-hover:translate-x-0.5 group-hover:text-emerald-600 dark:group-hover:text-emerald-300"
                />
              </motion.button>
            ))}
          </div>
        ) : quickActions.length > 0 ? (
          <div className="mt-6 flex flex-wrap items-center justify-center gap-2">
            {quickActions.map((act, index) => (
              <motion.button
                key={act.label}
                type="button"
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{
                  duration: 0.18,
                  delay: Math.min(index * 0.04, 0.2),
                  ease: [0.16, 1, 0.3, 1],
                }}
                whileTap={{ scale: 0.97 }}
                onClick={act.onClick}
                className="inline-flex min-h-10 items-center gap-2 rounded-full border border-black/10 bg-white px-4 py-2 text-xs font-semibold text-slate-700 shadow-xs transition-colors hover:border-emerald-500/40 hover:bg-emerald-500/10 hover:text-emerald-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-500 dark:border-white/12 dark:bg-slate-900 dark:text-slate-200 dark:hover:border-emerald-400/40 dark:hover:bg-emerald-500/15 dark:hover:text-emerald-200"
              >
                {act.label}
              </motion.button>
            ))}
          </div>
        ) : null}
      </motion.div>
    </MotionConfig>
  )
}
