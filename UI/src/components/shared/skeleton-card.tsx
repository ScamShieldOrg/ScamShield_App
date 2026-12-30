// Lucian UX/UI Prompt #439 · MIT License (c) 2026 Seokwoooo · https://lucianlabs.dev/uxui-prompt/#439
"use client"

import { MotionConfig, motion } from "motion/react"
import { cn } from "@/lib/utils"

export interface SkeletonCardProps {
  count?: number
  variant?: "metric" | "profile"
  statusText?: string
  className?: string
}

export function SkeletonCard({
  count = 1,
  variant = "metric",
  statusText = "Đang tải dữ liệu…",
  className = "",
}: SkeletonCardProps) {
  const cards = Array.from({ length: count }, (_, idx) => idx)

  return (
    <MotionConfig reducedMotion="user">
      <div
        className={cn(
          variant === "metric"
            ? "grid gap-4 sm:grid-cols-2 xl:grid-cols-3"
            : "space-y-4",
          className
        )}
        role="status"
        aria-live="polite"
      >
        {cards.map((index) => (
          <motion.article
            key={index}
            aria-busy="true"
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{
              duration: 0.18,
              delay: Math.min(index * 0.04, 0.2),
              ease: [0.16, 1, 0.3, 1],
            }}
            className="rounded-xl border border-black/10 bg-white p-5 shadow-[0_8px_30px_rgb(15,23,42,0.04),0_1px_2px_rgb(15,23,42,0.03)] dark:border-white/10 dark:bg-slate-900/80 dark:shadow-[0_16px_44px_rgb(0,0,0,0.32),inset_0_1px_0_rgb(255,255,255,0.06)]"
          >
            <div className="space-y-4" aria-hidden="true">
              {variant === "metric" ? (
                <div className="flex items-start justify-between gap-4">
                  <div className="h-10 w-10 shrink-0 rounded-lg bg-slate-200/80 motion-safe:animate-pulse dark:bg-slate-800/80" />
                  <div className="flex-1 space-y-2.5">
                    <div className="h-3.5 w-2/5 rounded-md bg-slate-200/80 motion-safe:animate-pulse dark:bg-slate-800/80" />
                    <div className="h-6 w-3/5 rounded-md bg-slate-200/90 motion-safe:animate-pulse dark:bg-slate-700/80" />
                    <div className="h-3 w-4/5 rounded-md bg-slate-200/70 motion-safe:animate-pulse dark:bg-slate-800/70" />
                  </div>
                </div>
              ) : (
                <div className="space-y-2.5">
                  <div className="h-4 w-1/3 rounded-md bg-slate-200/90 motion-safe:animate-pulse dark:bg-slate-700/80" />
                  <div className="h-3.5 w-4/5 rounded-md bg-slate-200/80 motion-safe:animate-pulse dark:bg-slate-800/80" />
                  <div className="h-3.5 w-3/5 rounded-md bg-slate-200/70 motion-safe:animate-pulse dark:bg-slate-800/70" />
                </div>
              )}

              <div className="flex items-center gap-3 border-t border-black/5 pt-3 dark:border-white/8">
                <div className="h-3 w-20 rounded-md bg-slate-200/80 motion-safe:animate-pulse dark:bg-slate-800/80" />
                <div className="h-3 w-16 rounded-md bg-slate-200/60 motion-safe:animate-pulse dark:bg-slate-800/60" />
              </div>
            </div>
          </motion.article>
        ))}
        <span className="sr-only">{statusText}</span>
      </div>
    </MotionConfig>
  )
}
