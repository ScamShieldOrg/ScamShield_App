// Lucian UX/UI Prompt #070 · MIT License (c) 2026 Seokwoooo · https://lucianlabs.dev/uxui-prompt/#070
"use client"

import { useEffect, useRef, useState, useSyncExternalStore } from "react"
import {
  lucianToast,
  type LucianToastItem,
  type LucianToastKind,
} from "@/lib/lucian-toast"
import "./lucian-070.css"

const KIND_COLOR: Record<LucianToastKind, string> = {
  ok: "var(--ux-mint)",
  err: "var(--ux-danger)",
  info: "var(--ux-accent)",
  wait: "var(--ux-warn)",
}

function ToastIcon({ kind }: { kind: LucianToastKind }) {
  if (kind === "ok") {
    return (
      <svg viewBox="0 0 18 18">
        <path d="M4 9.4l3.2 3.2L14 5.6" />
      </svg>
    )
  }
  if (kind === "err") {
    return (
      <svg viewBox="0 0 18 18">
        <path d="M9 5v5M9 13h.01" />
      </svg>
    )
  }
  if (kind === "info") {
    return (
      <svg viewBox="0 0 18 18">
        <path d="M3.5 4.5h11v7h-6l-3 2.5v-2.5h-2z" />
      </svg>
    )
  }
  return <i />
}

const EMPTY_LIST: LucianToastItem[] = []

export function LucianStackingToasts() {
  const toasts = useSyncExternalStore(
    lucianToast.subscribe,
    lucianToast.getSnapshot,
    () => EMPTY_LIST
  )
  const [open, setOpen] = useState(false)
  const zoneRef = useRef<HTMLDivElement>(null)
  const rowRefs = useRef<Map<number, HTMLDivElement>>(new Map())
  const leftMsRef = useRef<Map<number, number>>(new Map())
  const dragRef = useRef<{
    id: number
    startX: number
    dx: number
    el: HTMLDivElement
  } | null>(null)
  const openRef = useRef(open)
  const toastsRef = useRef(toasts)

  useEffect(() => {
    openRef.current = open
  }, [open])

  useEffect(() => {
    toastsRef.current = toasts
    const activeIds = new Set(toasts.map((t) => t.id))
    toasts.forEach((t) => {
      if (t.kind === "wait") {
        leftMsRef.current.set(t.id, Number.POSITIVE_INFINITY)
      } else if (
        !leftMsRef.current.has(t.id) ||
        leftMsRef.current.get(t.id) === Number.POSITIVE_INFINITY
      ) {
        leftMsRef.current.set(t.id, t.durationMs)
      }
    })
    Array.from(leftMsRef.current.keys()).forEach((id) => {
      if (!activeIds.has(id)) leftMsRef.current.delete(id)
    })
  }, [toasts])

  // Auto-dismiss rAF countdown for the front toast when not fanned open
  useEffect(() => {
    let rafId = 0
    let last = performance.now()
    const loop = (now: number) => {
      const dt = now - last
      last = now
      const current = toastsRef.current.filter((t) => !t.leaving)
      if (!openRef.current && current.length > 0) {
        const front = current[0]
        const remaining = leftMsRef.current.get(front.id)
        if (
          remaining !== undefined &&
          Number.isFinite(remaining) &&
          dragRef.current?.id !== front.id
        ) {
          const next = remaining - dt
          leftMsRef.current.set(front.id, next)
          const el = rowRefs.current.get(front.id)
          if (el) {
            el.style.setProperty(
              "--left",
              Math.max(0, next / front.durationMs).toFixed(3)
            )
          }
          if (next <= 0) {
            lucianToast.dismiss(front.id)
          }
        }
      }
      rafId = window.requestAnimationFrame(loop)
    }
    rafId = window.requestAnimationFrame(loop)
    return () => window.cancelAnimationFrame(rafId)
  }, [])

  // Recalculate stack positions on open/toasts change
  useEffect(() => {
    const visible = toasts.filter((t) => !t.leaving)
    let acc = 0
    visible.forEach((t, i) => {
      const el = rowRefs.current.get(t.id)
      if (!el) return
      if (open) {
        el.style.setProperty("--y", `${-acc}px`)
        el.style.setProperty("--s", "1")
        el.style.setProperty("--o", "1")
        acc += (el.offsetHeight || 68) + 8
      } else {
        el.style.setProperty("--y", `${-(i * 14)}px`)
        el.style.setProperty("--s", (1 - i * 0.06).toFixed(2))
        el.style.setProperty("--o", i > 2 ? "0" : "1")
      }
      el.style.zIndex = String(50 - i)
    })
  }, [toasts, open])

  if (toasts.length === 0) return null

  const activeList = toasts.filter((t) => !t.leaving)
  const latest = activeList[0]

  return (
    <div className="ux u070 u070-dock">
      <div
        ref={zoneRef}
        className="u070-zone"
        role="region"
        aria-label="Thông báo hệ thống"
        tabIndex={-1}
        onPointerEnter={(e) => {
          if (e.pointerType === "mouse") setOpen(true)
        }}
        onPointerLeave={(e) => {
          if (
            e.pointerType === "mouse" &&
            !zoneRef.current?.contains(document.activeElement)
          ) {
            setOpen(false)
          }
        }}
        onFocus={() => setOpen(true)}
        onBlur={(e) => {
          if (!zoneRef.current?.contains(e.relatedTarget as Node | null)) {
            setOpen(false)
          }
        }}
        onClick={(e) => {
          if (
            !(e.target as HTMLElement).closest("button") &&
            activeList.length > 1
          ) {
            setOpen((prev) => !prev)
          }
        }}
      >
        {toasts.map((t) => {
          const activeIndex = activeList.findIndex((item) => item.id === t.id)
          const isBack = !open && activeIndex > 0
          const classes = [
            "u070-t",
            isBack ? "back" : "",
            t.leaving ? "leave" : "",
            t.leaving && t.leaveDir ? "side" : "",
          ]
            .filter(Boolean)
            .join(" ")

          return (
            <div
              key={t.id}
              ref={(node) => {
                if (node) rowRefs.current.set(t.id, node)
                else rowRefs.current.delete(t.id)
              }}
              role={t.kind === "err" ? "alert" : "status"}
              className={classes}
              style={
                {
                  "--c": KIND_COLOR[t.kind],
                  "--dir": t.leaveDir ?? 1,
                } as React.CSSProperties
              }
              onPointerDown={(e) => {
                if ((e.target as HTMLElement).closest("button")) return
                const el = rowRefs.current.get(t.id)
                if (!el) return
                dragRef.current = { id: t.id, startX: e.clientX, dx: 0, el }
                el.setPointerCapture(e.pointerId)
                el.classList.add("drag")
              }}
              onPointerMove={(e) => {
                const drag = dragRef.current
                if (!drag || drag.id !== t.id) return
                drag.dx = e.clientX - drag.startX
                drag.el.style.setProperty("--dx", `${drag.dx}px`)
                drag.el.style.setProperty(
                  "--o",
                  String(Math.max(0.2, 1 - Math.abs(drag.dx) / 260))
                )
              }}
              onPointerUp={() => {
                const drag = dragRef.current
                if (!drag || drag.id !== t.id) return
                dragRef.current = null
                drag.el.classList.remove("drag")
                if (Math.abs(drag.dx) > 90) {
                  lucianToast.dismiss(t.id, drag.dx > 0 ? 1 : -1)
                } else {
                  drag.el.style.setProperty("--dx", "0px")
                  drag.el.style.setProperty("--o", "1")
                }
              }}
              onPointerCancel={() => {
                const drag = dragRef.current
                if (!drag || drag.id !== t.id) return
                dragRef.current = null
                drag.el.classList.remove("drag")
                drag.el.style.setProperty("--dx", "0px")
                drag.el.style.setProperty("--o", "1")
              }}
            >
              <span className="u070-ic" aria-hidden="true">
                <ToastIcon kind={t.kind} />
              </span>
              <span className="u070-tx">
                <b>{t.title}</b>
                {t.description ? <small>{t.description}</small> : null}
              </span>
              {t.action ? (
                <button
                  type="button"
                  className="u070-act"
                  onClick={() => {
                    t.action?.onClick()
                    lucianToast.dismiss(t.id)
                  }}
                >
                  {t.action.label}
                </button>
              ) : null}
              <button
                type="button"
                className="u070-x"
                aria-label="Đóng thông báo"
                onClick={() => lucianToast.dismiss(t.id)}
              >
                <svg viewBox="0 0 14 14" aria-hidden="true">
                  <path d="M3.5 3.5l7 7M10.5 3.5l-7 7" />
                </svg>
              </button>
              <span className="u070-bar" aria-hidden="true" />
            </div>
          )
        })}
        <div className="u070-live" aria-live="polite">
          {latest ? latest.title : ""}
        </div>
      </div>
    </div>
  )
}
