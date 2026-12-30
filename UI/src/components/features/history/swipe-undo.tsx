// Lucian UX/UI Prompt #071 · MIT License (c) 2026 Seokwoooo · https://lucianlabs.dev/uxui-prompt/#071
"use client"

import { useEffect, useRef, useState, type ReactNode } from "react"
import { MotionConfig, motion } from "motion/react"
import { ArrowCounterClockwise, Trash } from "@phosphor-icons/react"
import { cn } from "@/lib/utils"

const EASE_OUT = [0.16, 1, 0.3, 1] as const

export interface SwipeUndoRowProps {
  ariaLabel: string
  onDelete: () => void
  children: ReactNode
  className?: string
}

export function SwipeUndoRow({
  ariaLabel,
  onDelete,
  children,
  className = "",
}: SwipeUndoRowProps) {
  const rowRef = useRef<HTMLDivElement>(null)
  const bgIconRef = useRef<HTMLSpanElement>(null)
  const [dragging, setDragging] = useState(false)
  const dragRef = useRef<{ down: boolean; startX: number; dx: number }>({
    down: false,
    startX: 0,
    dx: 0,
  })

  function triggerDelete() {
    const row = rowRef.current
    if (row) {
      row.style.transform = "translateX(-110%)"
    }
    const reduced =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    window.setTimeout(onDelete, reduced ? 0 : 150)
  }

  return (
    <div className="relative overflow-hidden rounded-xl">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 flex items-center justify-end rounded-xl bg-rose-500/15 pr-5 text-rose-700 dark:bg-rose-500/20 dark:text-rose-300"
      >
        <span
          ref={bgIconRef}
          className="inline-flex items-center justify-center transition-transform duration-100"
          style={{ transform: "scale(0.8)" }}
        >
          <Trash size={18} weight="bold" />
        </span>
      </div>

      <div
        ref={rowRef}
        tabIndex={0}
        aria-label={`${ariaLabel}. Nhấn Delete để xóa hoặc vuốt sang trái`}
        onPointerDown={(e) => {
          if (
            (e.target as HTMLElement).closest("button, a, input") ||
            e.button !== 0
          ) {
            return
          }
          const row = rowRef.current
          if (!row) return
          dragRef.current = { down: true, startX: e.clientX, dx: 0 }
          row.setPointerCapture(e.pointerId)
          setDragging(true)
        }}
        onPointerMove={(e) => {
          const drag = dragRef.current
          if (!drag.down) return
          const row = rowRef.current
          const bgIcon = bgIconRef.current
          if (!row || !bgIcon) return
          drag.dx = Math.min(0, e.clientX - drag.startX)
          const clamped =
            drag.dx < -100 ? -100 + (drag.dx + 100) * 0.6 : drag.dx
          row.style.transform = `translateX(${clamped}px)`
          const scale = Math.min(1.2, 0.75 + -drag.dx / 180)
          bgIcon.style.transform = `scale(${scale.toFixed(2)})`
        }}
        onPointerUp={(e) => {
          const drag = dragRef.current
          if (!drag.down) return
          drag.down = false
          setDragging(false)
          const row = rowRef.current
          const bgIcon = bgIconRef.current
          if (!row || !bgIcon) return
          const dx = Math.min(0, e.clientX - drag.startX)
          if (dx < -100) {
            triggerDelete()
          } else {
            row.style.transform = "translateX(0px)"
            bgIcon.style.transform = "scale(0.8)"
          }
        }}
        onPointerCancel={() => {
          const drag = dragRef.current
          if (!drag.down) return
          drag.down = false
          setDragging(false)
          const row = rowRef.current
          const bgIcon = bgIconRef.current
          if (row) row.style.transform = "translateX(0px)"
          if (bgIcon) bgIcon.style.transform = "scale(0.8)"
        }}
        onKeyDown={(e) => {
          if (
            (e.key === "Delete" || e.key === "Backspace") &&
            e.target === rowRef.current
          ) {
            e.preventDefault()
            triggerDelete()
          }
        }}
        className={cn(
          "relative z-10 touch-pan-y bg-card focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
          !dragging && "transition-transform duration-180 ease-[cubic-bezier(0.16,1,0.3,1)]",
          className
        )}
      >
        {children}
      </div>
    </div>
  )
}

export function SwipeDeleteButton({
  ariaLabel,
  onClick,
}: {
  ariaLabel: string
  onClick: () => void
}) {
  return (
    <button
      type="button"
      aria-label={ariaLabel}
      title={ariaLabel}
      onClick={onClick}
      className="inline-flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-full border border-transparent text-muted-foreground transition-colors duration-120 hover:border-rose-500/25 hover:bg-rose-500/10 hover:text-rose-700 active:scale-[0.97] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring dark:hover:bg-rose-500/15 dark:hover:text-rose-300"
    >
      <Trash size={16} weight="bold" aria-hidden="true" />
    </button>
  )
}

export interface UndoSnackbarProps {
  count: number
  durationMs?: number
  onUndo: () => void
  onCommit: () => void
}

export function UndoSnackbar({
  count,
  durationMs = 6000,
  onUndo,
  onCommit,
}: UndoSnackbarProps) {
  const ringRef = useRef<SVGCircleElement>(null)
  const pausedRef = useRef(false)
  const onCommitRef = useRef(onCommit)

  useEffect(() => {
    onCommitRef.current = onCommit
  }, [onCommit])

  useEffect(() => {
    let left = durationMs
    let last = performance.now()
    let rafId = 0
    let done = false

    const tick = (now: number) => {
      if (!pausedRef.current && !document.hidden) {
        left -= now - last
      }
      last = now
      const ratio = Math.max(0, left / durationMs)
      if (ringRef.current) {
        ringRef.current.style.strokeDashoffset = (100 * (1 - ratio)).toFixed(2)
      }
      if (left <= 0 && !done) {
        done = true
        onCommitRef.current()
        return
      }
      rafId = window.requestAnimationFrame(tick)
    }

    rafId = window.requestAnimationFrame(tick)
    return () => window.cancelAnimationFrame(rafId)
  }, [count, durationMs])

  return (
    <MotionConfig reducedMotion="user">
      <div className="pointer-events-none fixed inset-x-0 bottom-5 z-50 flex justify-center px-4">
        <motion.div
          role="status"
          aria-live="polite"
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: 8 }}
          transition={{ duration: 0.18, ease: EASE_OUT }}
          onPointerEnter={() => {
            pausedRef.current = true
          }}
          onPointerLeave={() => {
            pausedRef.current = false
          }}
          onFocus={() => {
            pausedRef.current = true
          }}
          onBlur={() => {
            pausedRef.current = false
          }}
          className="pointer-events-auto flex flex-wrap items-center gap-3 rounded-xl border border-black/10 bg-popover px-4 py-2.5 text-sm text-popover-foreground shadow-[0_12px_36px_rgb(15,23,42,0.16)] dark:border-white/12 dark:shadow-[0_16px_44px_rgb(0,0,0,0.55),inset_0_1px_0_rgb(255,255,255,0.08)]"
        >
          <p className="text-sm text-foreground">
            {count > 1 ? (
              <>
                Đã xóa <strong className="font-semibold tabular-nums">{count}</strong>{" "}
                bản ghi lịch sử
              </>
            ) : (
              "Đã xóa 1 bản ghi lịch sử"
            )}
          </p>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onUndo}
              className="inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-full bg-emerald-600 px-3.5 text-xs font-semibold text-white transition-[background-color,transform] duration-120 hover:bg-emerald-700 active:scale-[0.97] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring dark:bg-emerald-500 dark:text-slate-950 dark:hover:bg-emerald-400"
            >
              <span className="relative inline-flex h-4 w-4 items-center justify-center">
                <svg
                  viewBox="0 0 22 22"
                  aria-hidden="true"
                  className="h-4 w-4 -rotate-90"
                >
                  <circle
                    cx="11"
                    cy="11"
                    r="8.5"
                    fill="none"
                    stroke="currentColor"
                    strokeOpacity="0.25"
                    strokeWidth="2.5"
                  />
                  <circle
                    ref={ringRef}
                    cx="11"
                    cy="11"
                    r="8.5"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                    pathLength={100}
                    strokeDasharray={100}
                    strokeDashoffset={0}
                  />
                </svg>
                <ArrowCounterClockwise
                  size={10}
                  weight="bold"
                  aria-hidden="true"
                  className="sr-only"
                />
              </span>
              <span>Hoàn tác</span>
            </button>

            <button
              type="button"
              onClick={onCommit}
              className="inline-flex min-h-9 cursor-pointer items-center rounded-full border border-border bg-background px-3 text-xs font-medium text-muted-foreground transition-colors duration-120 hover:bg-muted hover:text-foreground active:scale-[0.97] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            >
              Xóa ngay
            </button>
          </div>
        </motion.div>
      </div>
    </MotionConfig>
  )
}
