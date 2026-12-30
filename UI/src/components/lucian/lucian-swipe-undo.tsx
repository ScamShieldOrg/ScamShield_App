// Lucian UX/UI Prompt #071 · MIT License (c) 2026 Seokwoooo · https://lucianlabs.dev/uxui-prompt/#071
"use client"

import { useEffect, useRef, type ReactNode } from "react"
import "./lucian-071.css"

const TRASH_PATH =
  "M4 6.5h14M9 6.5V4.5h4v2M6 6.5l1 11a1.5 1.5 0 0 0 1.5 1.4h5a1.5 1.5 0 0 0 1.5-1.4l1-11"

export interface LucianSwipeUndoRowProps {
  ariaLabel: string
  onDelete: () => void
  children: ReactNode
  className?: string
}

export function LucianSwipeUndoRow({
  ariaLabel,
  onDelete,
  children,
  className = "",
}: LucianSwipeUndoRowProps) {
  const rowRef = useRef<HTMLDivElement>(null)
  const bgRef = useRef<HTMLSpanElement>(null)
  const dragRef = useRef<{ down: boolean; startX: number; dx: number }>({
    down: false,
    startX: 0,
    dx: 0,
  })

  function triggerDelete() {
    const row = rowRef.current
    if (row) {
      row.style.setProperty("--x", "-110%")
    }
    const reduced =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    window.setTimeout(onDelete, reduced ? 0 : 150)
  }

  return (
    <div className="ux u071-it">
      <div>
        <span ref={bgRef} className="u071-bg" aria-hidden="true">
          <svg viewBox="0 0 22 22">
            <path d={TRASH_PATH} />
          </svg>
        </span>
        <div
          ref={rowRef}
          className={`u071-row ${className}`.trim()}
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
            row.classList.add("drag")
          }}
          onPointerMove={(e) => {
            const drag = dragRef.current
            if (!drag.down) return
            const row = rowRef.current
            const bg = bgRef.current
            if (!row || !bg) return
            drag.dx = Math.min(0, e.clientX - drag.startX)
            const clamped =
              drag.dx < -100 ? -100 + (drag.dx + 100) * 0.6 : drag.dx
            row.style.setProperty("--x", `${clamped}px`)
            bg.style.setProperty(
              "--k",
              Math.min(1.25, 0.6 + -drag.dx / 160).toFixed(2)
            )
          }}
          onPointerUp={(e) => {
            const drag = dragRef.current
            if (!drag.down) return
            drag.down = false
            const row = rowRef.current
            const bg = bgRef.current
            if (!row || !bg) return
            const dx = Math.min(0, e.clientX - drag.startX)
            row.classList.remove("drag")
            if (dx < -100) {
              triggerDelete()
            } else {
              row.style.setProperty("--x", "0px")
              bg.style.setProperty("--k", "0.6")
            }
          }}
          onPointerCancel={() => {
            const drag = dragRef.current
            if (!drag.down) return
            drag.down = false
            const row = rowRef.current
            const bg = bgRef.current
            if (row) {
              row.classList.remove("drag")
              row.style.setProperty("--x", "0px")
            }
            if (bg) bg.style.setProperty("--k", "0.6")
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
        >
          {children}
        </div>
      </div>
    </div>
  )
}

export function LucianSwipeDeleteButton({
  ariaLabel,
  onClick,
}: {
  ariaLabel: string
  onClick: () => void
}) {
  return (
    <button
      type="button"
      className="ux u071-del"
      aria-label={ariaLabel}
      title={ariaLabel}
      onClick={onClick}
    >
      <svg viewBox="0 0 22 22" aria-hidden="true">
        <path d={TRASH_PATH} />
      </svg>
    </button>
  )
}

export interface LucianUndoSnackbarProps {
  count: number
  durationMs?: number
  onUndo: () => void
  onCommit: () => void
}

export function LucianUndoSnackbar({
  count,
  durationMs = 6000,
  onUndo,
  onCommit,
}: LucianUndoSnackbarProps) {
  const undoBtnRef = useRef<HTMLButtonElement>(null)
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
      if (!pausedRef.current) {
        left -= now - last
      }
      last = now
      if (undoBtnRef.current) {
        undoBtnRef.current.style.setProperty(
          "--left",
          Math.max(0, left / durationMs).toFixed(3)
        )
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
    <div className="ux u071-snack-wrap">
      <div
        className="u071-snack"
        role="status"
        aria-live="polite"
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
      >
        <p>
          {count > 1 ? (
            <>
              Đã xóa <b>{count}</b> bản ghi lịch sử
            </>
          ) : (
            "Đã xóa 1 bản ghi lịch sử"
          )}
        </p>
        <button
          ref={undoBtnRef}
          type="button"
          className="u071-undo"
          onClick={onUndo}
        >
          <svg viewBox="0 0 22 22" aria-hidden="true">
            <circle className="t" cx="11" cy="11" r="8.5" />
            <circle className="p" cx="11" cy="11" r="8.5" pathLength="100" />
          </svg>
          Hoàn tác
        </button>
        <button type="button" className="u071-now" onClick={onCommit}>
          Xóa ngay
        </button>
      </div>
    </div>
  )
}
