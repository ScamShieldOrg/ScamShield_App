// Lucian UX/UI Prompt #070 · MIT License (c) 2026 Seokwoooo · https://lucianlabs.dev/uxui-prompt/#070
"use client"

import { useEffect, useRef, useState, useSyncExternalStore } from "react"
import { AnimatePresence, MotionConfig, motion } from "motion/react"
import {
  CheckCircle,
  CircleNotch,
  Info,
  WarningCircle,
  X,
} from "@phosphor-icons/react"
import {
  appToast,
  type AppToastItem,
  type AppToastKind,
} from "@/lib/app-toast"
import { cn } from "@/lib/utils"

const KIND_STYLES: Record<
  AppToastKind,
  { badge: string; bar: string }
> = {
  ok: {
    badge:
      "border-emerald-500/25 bg-emerald-500/10 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300",
    bar: "bg-emerald-500",
  },
  err: {
    badge:
      "border-rose-500/25 bg-rose-500/10 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300",
    bar: "bg-rose-500",
  },
  info: {
    badge:
      "border-sky-500/25 bg-sky-500/10 text-sky-700 dark:bg-sky-500/15 dark:text-sky-300",
    bar: "bg-sky-500",
  },
  wait: {
    badge:
      "border-amber-500/25 bg-amber-500/10 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300",
    bar: "bg-amber-500",
  },
}

function ToastIcon({ kind }: { kind: AppToastKind }) {
  if (kind === "ok") {
    return <CheckCircle size={18} weight="fill" aria-hidden="true" />
  }
  if (kind === "err") {
    return <WarningCircle size={18} weight="fill" aria-hidden="true" />
  }
  if (kind === "info") {
    return <Info size={18} weight="fill" aria-hidden="true" />
  }
  return (
    <span className="inline-flex motion-safe:animate-spin" aria-hidden="true">
      <CircleNotch size={18} weight="bold" />
    </span>
  )
}

const EMPTY_LIST: AppToastItem[] = []

export function StackingToasts() {
  const toasts = useSyncExternalStore(
    appToast.subscribe,
    appToast.getSnapshot,
    () => EMPTY_LIST
  )
  const [open, setOpen] = useState(false)
  const zoneRef = useRef<HTMLDivElement>(null)
  const barRefs = useRef<Map<number, HTMLSpanElement>>(new Map())
  const leftMsRef = useRef<Map<number, number>>(new Map())
  const draggingIdRef = useRef<number | null>(null)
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
      if (!document.hidden && !openRef.current) {
        const current = toastsRef.current.filter((t) => !t.leaving)
        if (current.length > 0) {
          const front = current[0]
          const remaining = leftMsRef.current.get(front.id)
          if (
            remaining !== undefined &&
            Number.isFinite(remaining) &&
            draggingIdRef.current !== front.id
          ) {
            const next = remaining - dt
            leftMsRef.current.set(front.id, next)
            const bar = barRefs.current.get(front.id)
            if (bar) {
              const ratio = Math.max(0, Math.min(1, next / front.durationMs))
              bar.style.transform = `scaleX(${ratio.toFixed(3)})`
            }
            if (next <= 0) {
              appToast.dismiss(front.id)
            }
          }
        }
      }
      rafId = window.requestAnimationFrame(loop)
    }
    rafId = window.requestAnimationFrame(loop)
    return () => window.cancelAnimationFrame(rafId)
  }, [])

  const activeList = toasts.filter((t) => !t.leaving)
  const latest = activeList[0]

  if (toasts.length === 0) return null

  return (
    <MotionConfig reducedMotion="user">
      <div className="pointer-events-none fixed right-4 bottom-4 z-[100] w-[min(380px,calc(100vw-2rem))] sm:right-5 sm:bottom-5">
        <div
          ref={zoneRef}
          className="pointer-events-auto relative flex flex-col-reverse items-stretch"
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
          <AnimatePresence initial={false}>
            {activeList.map((t, index) => {
              const isHiddenBehind = !open && index > 2
              const stackedY = open ? -(index * 84) : -(index * 12)
              const stackedScale = open ? 1 : Math.max(0.86, 1 - index * 0.05)
              const styles = KIND_STYLES[t.kind]

              return (
                <motion.div
                  key={t.id}
                  layout
                  role={t.kind === "err" ? "alert" : "status"}
                  drag="x"
                  dragConstraints={{ left: 0, right: 0 }}
                  dragElastic={0.45}
                  onDragStart={() => {
                    draggingIdRef.current = t.id
                  }}
                  onDragEnd={(_, info) => {
                    draggingIdRef.current = null
                    if (Math.abs(info.offset.x) > 90) {
                      appToast.dismiss(t.id, info.offset.x > 0 ? 1 : -1)
                    }
                  }}
                  initial={{ opacity: 0, y: 18, scale: 0.96 }}
                  animate={{
                    opacity: isHiddenBehind ? 0 : 1,
                    y: stackedY,
                    scale: stackedScale,
                  }}
                  exit={{
                    opacity: 0,
                    x: t.leaveDir ? t.leaveDir * 140 : 0,
                    y: t.leaveDir ? stackedY : stackedY + 12,
                    scale: 0.95,
                  }}
                  transition={{
                    type: "spring",
                    stiffness: 420,
                    damping: 32,
                  }}
                  style={{ zIndex: 50 - index }}
                  className={cn(
                    "absolute right-0 bottom-0 left-0 flex cursor-grab items-start gap-3 overflow-hidden rounded-xl border border-black/10 bg-white/95 p-3.5 text-slate-900 backdrop-blur-md active:cursor-grabbing dark:border-white/12 dark:bg-slate-900/95 dark:text-slate-100",
                    "shadow-[0_8px_30px_rgb(15,23,42,0.08),0_1px_2px_rgb(15,23,42,0.05)] dark:shadow-[0_16px_44px_rgb(0,0,0,0.45),inset_0_1px_0_rgb(255,255,255,0.08)]",
                    !open && index > 0 && "pointer-events-none select-none"
                  )}
                >
                  <span
                    className={cn(
                      "mt-0.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border",
                      styles.badge
                    )}
                  >
                    <ToastIcon kind={t.kind} />
                  </span>

                  <div className="min-w-0 flex-1 space-y-0.5">
                    <p className="text-sm font-semibold leading-snug text-slate-900 dark:text-slate-100">
                      {t.title}
                    </p>
                    {t.description ? (
                      <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                        {t.description}
                      </p>
                    ) : null}
                  </div>

                  <div className="flex shrink-0 items-center gap-1.5">
                    {t.action ? (
                      <button
                        type="button"
                        onClick={() => {
                          t.action?.onClick()
                          appToast.dismiss(t.id)
                        }}
                        className="rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1.5 text-xs font-semibold text-emerald-700 transition-colors hover:bg-emerald-500/20 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-500 dark:bg-emerald-500/15 dark:text-emerald-300 dark:hover:bg-emerald-500/25"
                      >
                        {t.action.label}
                      </button>
                    ) : null}
                    <button
                      type="button"
                      aria-label="Đóng thông báo"
                      onClick={() => appToast.dismiss(t.id)}
                      className="inline-flex h-8 w-8 items-center justify-center rounded-full text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-500 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
                    >
                      <X size={15} weight="bold" aria-hidden="true" />
                    </button>
                  </div>

                  {t.kind !== "wait" ? (
                    <span
                      ref={(node) => {
                        if (node) barRefs.current.set(t.id, node)
                        else barRefs.current.delete(t.id)
                      }}
                      aria-hidden="true"
                      className={cn(
                        "pointer-events-none absolute right-0 bottom-0 left-0 h-0.5 origin-left opacity-80",
                        styles.bar
                      )}
                      style={{ transform: "scaleX(1)" }}
                    />
                  ) : null}
                </motion.div>
              )
            })}
          </AnimatePresence>

          <div className="sr-only" aria-live="polite">
            {latest ? latest.title : ""}
          </div>
        </div>
      </div>
    </MotionConfig>
  )
}
