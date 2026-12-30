// Lucian UX/UI Prompt #178 · MIT License (c) 2026 Seokwoooo · https://lucianlabs.dev/uxui-prompt/#178
"use client"

import { AnimatePresence, MotionConfig, motion } from "motion/react"
import { ArrowCounterClockwise } from "@phosphor-icons/react"
import { cn } from "@/lib/utils"

export interface BulkSelectionAction {
  id: string
  label: string
  variant?: "default" | "primary" | "danger"
  onClick: () => void
}

export interface BulkSelectionDockProps {
  selectedCount: number
  itemUnit?: string
  actions: BulkSelectionAction[]
  onClear: () => void
  undoLabel?: string | null
  onUndo?: () => void
}

export function BulkSelectionDock({
  selectedCount,
  itemUnit = "mục",
  actions,
  onClear,
  undoLabel = null,
  onUndo,
}: BulkSelectionDockProps) {
  const showDock = selectedCount > 0
  const showUndo = !showDock && Boolean(undoLabel && onUndo)

  return (
    <MotionConfig reducedMotion="user">
      <div
        className="pointer-events-none fixed right-4 bottom-5 left-4 z-50 flex justify-center"
        aria-live="polite"
      >
        <AnimatePresence mode="wait">
          {showDock ? (
            <motion.div
              key="dock"
              initial={{ opacity: 0, y: 16, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 12, scale: 0.96 }}
              transition={{ type: "spring", stiffness: 420, damping: 32 }}
              role="region"
              aria-label="Thanh thao tác hàng loạt"
              className={cn(
                "pointer-events-auto flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-black/10 bg-white/95 px-4 py-2.5 text-slate-900 backdrop-blur-md dark:border-white/12 dark:bg-slate-900/95 dark:text-slate-100",
                "shadow-[0_12px_36px_rgb(15,23,42,0.14),0_2px_6px_rgb(15,23,42,0.06)] dark:shadow-[0_20px_50px_rgb(0,0,0,0.55),inset_0_1px_0_rgb(255,255,255,0.08)]"
              )}
            >
              <div className="flex items-center gap-2.5">
                <span className="inline-flex h-7 min-w-7 items-center justify-center rounded-full bg-emerald-600 px-2 tabular-nums text-xs font-bold text-white dark:bg-emerald-500 dark:text-slate-950">
                  {selectedCount}
                </span>
                <span className="tabular-nums text-sm font-medium text-slate-800 dark:text-slate-200">
                  Đã chọn {selectedCount} {itemUnit}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {actions.map((action) => (
                  <motion.button
                    key={action.id}
                    type="button"
                    whileTap={{ scale: 0.97 }}
                    onClick={action.onClick}
                    className={cn(
                      "inline-flex min-h-10 items-center justify-center rounded-full px-4 py-2 text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-500",
                      action.variant === "primary"
                        ? "bg-emerald-600 text-white hover:bg-emerald-700 dark:bg-emerald-500 dark:text-slate-950 dark:hover:bg-emerald-400"
                        : action.variant === "danger"
                          ? "border border-rose-500/25 bg-rose-500/10 text-rose-800 hover:bg-rose-500/20 dark:bg-rose-500/15 dark:text-rose-200 dark:hover:bg-rose-500/25"
                          : "border border-black/10 bg-slate-50 text-slate-800 hover:bg-slate-100 dark:border-white/12 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                    )}
                  >
                    {action.label}
                  </motion.button>
                ))}
                <button
                  type="button"
                  onClick={onClear}
                  className="inline-flex min-h-10 items-center justify-center rounded-full px-3.5 py-2 text-xs font-medium text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-500 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
                >
                  Bỏ chọn
                </button>
              </div>
            </motion.div>
          ) : showUndo ? (
            <motion.div
              key="undo"
              initial={{ opacity: 0, y: 12, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 8, scale: 0.96 }}
              transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
              className="pointer-events-auto"
            >
              <motion.button
                type="button"
                whileTap={{ scale: 0.97 }}
                onClick={onUndo}
                className={cn(
                  "inline-flex min-h-10 items-center gap-2 rounded-full border border-emerald-500/30 bg-white/95 px-4 py-2 text-sm font-semibold text-emerald-800 backdrop-blur-md transition-colors hover:bg-emerald-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-500 dark:border-emerald-400/30 dark:bg-slate-900/95 dark:text-emerald-200 dark:hover:bg-slate-800",
                  "shadow-[0_12px_36px_rgb(15,23,42,0.12),0_2px_6px_rgb(15,23,42,0.05)] dark:shadow-[0_16px_44px_rgb(0,0,0,0.45),inset_0_1px_0_rgb(255,255,255,0.08)]"
                )}
              >
                <span>{undoLabel}</span>
                <ArrowCounterClockwise
                  size={16}
                  weight="bold"
                  aria-hidden="true"
                />
              </motion.button>
            </motion.div>
          ) : null}
        </AnimatePresence>
      </div>
    </MotionConfig>
  )
}
