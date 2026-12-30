// Lucian UX/UI Prompt #273 · MIT License (c) 2026 Seokwoooo · https://lucianlabs.dev/uxui-prompt/#273
"use client"

import { useEffect, useRef } from "react"
import Link from "next/link"
import { AnimatePresence, MotionConfig, motion } from "motion/react"
import { ArrowRight, CaretDown, CaretUp, X } from "@phosphor-icons/react"
import { cn } from "@/lib/utils"

export interface DetailSidePanelMetric {
  label: string
  value: string
}

export interface DetailSidePanelItem {
  id: string | number
  avatarText: string
  avatarColor?: string
  title: string
  subtitle: string
  metrics: DetailSidePanelMetric[]
  highlightsTitle?: string
  highlights?: string[]
  fullPageHref?: string
  fullPageLabel?: string
}

export interface DetailSidePanelProps {
  items: DetailSidePanelItem[]
  activeIndex: number | null
  direction?: -1 | 0 | 1
  onSelectIndex: (index: number, dir: -1 | 1) => void
  onClose: () => void
  extraActions?: React.ReactNode
}

export function DetailSidePanel({
  items,
  activeIndex,
  direction = 0,
  onSelectIndex,
  onClose,
  extraActions,
}: DetailSidePanelProps) {
  const closeBtnRef = useRef<HTMLButtonElement>(null)
  const isOpen =
    activeIndex !== null && activeIndex >= 0 && activeIndex < items.length
  const item = isOpen ? items[activeIndex] : null

  useEffect(() => {
    if (!isOpen) return
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT")
      ) {
        return
      }
      if (e.key === "Escape") {
        e.preventDefault()
        onClose()
      } else if (
        (e.key === "j" || e.key === "J") &&
        activeIndex < items.length - 1
      ) {
        e.preventDefault()
        onSelectIndex(activeIndex + 1, 1)
      } else if ((e.key === "k" || e.key === "K") && activeIndex > 0) {
        e.preventDefault()
        onSelectIndex(activeIndex - 1, -1)
      }
    }
    window.addEventListener("keydown", onKeyDown)
    return () => window.removeEventListener("keydown", onKeyDown)
  }, [isOpen, activeIndex, items.length, onClose, onSelectIndex])

  useEffect(() => {
    if (isOpen) {
      closeBtnRef.current?.focus({ preventScroll: true })
    }
  }, [isOpen])

  return (
    <MotionConfig reducedMotion="user">
      <AnimatePresence>
        {isOpen && item ? (
          <div className="fixed inset-0 z-[80] flex justify-end">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
              className="fixed inset-0 bg-slate-950/40 backdrop-blur-[2px]"
              aria-hidden="true"
              onClick={onClose}
            />

            <motion.aside
              initial={{ x: "100%" }}
              animate={{ x: 0 }}
              exit={{ x: "100%" }}
              transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
              role="dialog"
              aria-modal="true"
              aria-label={`Chi tiết ${item.title}`}
              className={cn(
                "relative z-10 flex h-dvh w-full max-w-md flex-col border-l border-black/10 bg-white dark:border-white/12 dark:bg-slate-900",
                "shadow-[-12px_0_40px_rgb(15,23,42,0.12)] dark:shadow-[-16px_0_48px_rgb(0,0,0,0.5),inset_1px_0_0_rgb(255,255,255,0.08)]"
              )}
            >
              <div className="flex items-center justify-between gap-2 border-b border-black/8 px-4 py-3 dark:border-white/10">
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    aria-label="Mục trước (K)"
                    disabled={activeIndex <= 0}
                    onClick={() => {
                      if (activeIndex > 0) onSelectIndex(activeIndex - 1, -1)
                    }}
                    className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-black/10 bg-white text-slate-700 transition-colors hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-500 disabled:cursor-not-allowed disabled:opacity-40 dark:border-white/12 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                  >
                    <CaretUp size={16} weight="bold" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    aria-label="Mục tiếp theo (J)"
                    disabled={activeIndex >= items.length - 1}
                    onClick={() => {
                      if (activeIndex < items.length - 1) {
                        onSelectIndex(activeIndex + 1, 1)
                      }
                    }}
                    className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-black/10 bg-white text-slate-700 transition-colors hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-500 disabled:cursor-not-allowed disabled:opacity-40 dark:border-white/12 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                  >
                    <CaretDown size={16} weight="bold" aria-hidden="true" />
                  </button>
                  <span className="ml-1.5 tabular-nums text-xs font-medium text-slate-500 dark:text-slate-400">
                    {activeIndex + 1} / {items.length}
                  </span>
                </div>

                <button
                  ref={closeBtnRef}
                  type="button"
                  aria-label="Đóng bảng chi tiết"
                  onClick={onClose}
                  className="inline-flex h-9 w-9 items-center justify-center rounded-full text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-500 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
                >
                  <X size={18} weight="bold" aria-hidden="true" />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto px-5 py-6" aria-live="polite">
                <AnimatePresence mode="wait" initial={false}>
                  <motion.div
                    key={item.id}
                    initial={{ opacity: 0, y: direction * 14 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -direction * 10 }}
                    transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
                    className="space-y-6"
                  >
                    <div className="flex items-start gap-3.5">
                      <span
                        className={cn(
                          "inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-sm font-bold text-white shadow-xs",
                          !item.avatarColor && "bg-emerald-600 dark:bg-emerald-500"
                        )}
                        style={
                          item.avatarColor
                            ? { background: item.avatarColor }
                            : undefined
                        }
                      >
                        {item.avatarText}
                      </span>
                      <div className="min-w-0 flex-1">
                        <h4 className="font-heading text-base font-semibold tracking-[-0.02em] text-slate-900 dark:text-slate-100">
                          {item.title}
                        </h4>
                        <p className="mt-0.5 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                          {item.subtitle}
                        </p>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      {item.metrics.map((metric) => (
                        <div
                          key={metric.label}
                          className="rounded-lg bg-slate-50 px-3.5 py-3 dark:bg-slate-800/60"
                        >
                          <p className="text-xs text-slate-500 dark:text-slate-400">
                            {metric.label}
                          </p>
                          <p className="mt-1 tabular-nums text-sm font-semibold text-slate-900 dark:text-slate-100">
                            {metric.value}
                          </p>
                        </div>
                      ))}
                    </div>

                    {item.highlights && item.highlights.length > 0 ? (
                      <div className="space-y-2.5">
                        <h5 className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                          {item.highlightsTitle ?? "Ghi chú & tín hiệu"}
                        </h5>
                        <div className="divide-y divide-black/8 rounded-lg bg-slate-50/90 dark:divide-white/8 dark:bg-slate-800/50">
                          {item.highlights.map((text, idx) => (
                            <div
                              key={idx}
                              className="px-3.5 py-3 text-sm leading-relaxed text-slate-700 dark:text-slate-300"
                            >
                              {text}
                            </div>
                          ))}
                        </div>
                      </div>
                    ) : null}
                  </motion.div>
                </AnimatePresence>
              </div>

              {item.fullPageHref || extraActions ? (
                <div className="flex flex-wrap items-center justify-end gap-2.5 border-t border-black/8 bg-slate-50/80 px-5 py-4 dark:border-white/10 dark:bg-slate-950/60">
                  {extraActions}
                  {item.fullPageHref ? (
                    <Link
                      href={item.fullPageHref}
                      onClick={onClose}
                      className="inline-flex min-h-10 items-center justify-center gap-2 rounded-full bg-emerald-600 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-emerald-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-500 dark:bg-emerald-500 dark:text-slate-950 dark:hover:bg-emerald-400"
                    >
                      <span>{item.fullPageLabel ?? "Mở trang đầy đủ"}</span>
                      <ArrowRight size={15} weight="bold" aria-hidden="true" />
                    </Link>
                  ) : null}
                </div>
              ) : null}
            </motion.aside>
          </div>
        ) : null}
      </AnimatePresence>
    </MotionConfig>
  )
}
