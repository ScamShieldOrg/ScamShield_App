// Lucian UX/UI Prompt #090 · MIT License (c) 2026 Seokwoooo · https://lucianlabs.dev/uxui-prompt/#090
"use client"

import { useCallback, useEffect, useId, useRef, useState } from "react"
import { AnimatePresence, MotionConfig, motion } from "motion/react"
import {
  ArrowCounterClockwise,
  CaretDown,
  ChartBar,
  CircleNotch,
  Plugs,
} from "@phosphor-icons/react"
import { cn } from "@/lib/utils"

export interface ErrorRecoveryWidgetProps {
  headerTitle?: string
  title: string
  message: string
  details?: string
  autoRetrySeconds?: number
  onRetry: () => void | Promise<void>
  className?: string
}

export function ErrorRecoveryWidget({
  headerTitle = "Kết nối dữ liệu",
  title,
  message,
  details,
  autoRetrySeconds = 12,
  onRetry,
  className = "",
}: ErrorRecoveryWidgetProps) {
  const uid = useId().replace(/:/g, "")
  const [status, setStatus] = useState<"wait" | "try">("wait")
  const [attempts, setAttempts] = useState(1)
  const [secondsLeft, setSecondsLeft] = useState(autoRetrySeconds)
  const [expanded, setExpanded] = useState(false)
  const onRetryRef = useRef(onRetry)
  const retryTimerRef = useRef<number | null>(null)
  const mountedRef = useRef(true)

  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
      if (retryTimerRef.current !== null) {
        window.clearTimeout(retryTimerRef.current)
      }
    }
  }, [])

  useEffect(() => {
    onRetryRef.current = onRetry
  }, [onRetry])

  const triggerRetry = useCallback(() => {
    if (status === "try") return
    setStatus("try")
    setAttempts((prev) => Math.min(prev + 1, 3))

    const reduced =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches

    if (retryTimerRef.current !== null) {
      window.clearTimeout(retryTimerRef.current)
    }
    retryTimerRef.current = window.setTimeout(() => {
      void Promise.resolve(onRetryRef.current()).finally(() => {
        if (!mountedRef.current) return
        setStatus("wait")
        setSecondsLeft(autoRetrySeconds)
      })
    }, reduced ? 120 : 500)
  }, [status, autoRetrySeconds])

  useEffect(() => {
    if (status !== "wait" || autoRetrySeconds <= 0) return

    const interval = window.setInterval(() => {
      if (document.hidden) return
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          window.clearInterval(interval)
          triggerRetry()
          return 0
        }
        return prev - 1
      })
    }, 1000)

    return () => window.clearInterval(interval)
  }, [status, autoRetrySeconds, triggerRetry])

  const isRetrying = status === "try"
  const progressRatio =
    autoRetrySeconds > 0
      ? Math.max(0, Math.min(1, secondsLeft / autoRetrySeconds))
      : 0

  return (
    <MotionConfig reducedMotion="user">
      <div
        role="alert"
        className={cn(
          "overflow-hidden rounded-xl border border-black/10 bg-white dark:border-white/12 dark:bg-slate-900",
          "shadow-[0_8px_30px_rgb(15,23,42,0.06),0_1px_2px_rgb(15,23,42,0.04)] dark:shadow-[0_16px_44px_rgb(0,0,0,0.45),inset_0_1px_0_rgb(255,255,255,0.08)]",
          className
        )}
      >
        <div className="flex items-center justify-between gap-3 border-b border-black/8 px-5 py-3.5 dark:border-white/10">
          <div className="flex items-center gap-2.5 text-sm font-semibold text-slate-900 dark:text-slate-100">
            <span
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300"
              aria-hidden="true"
            >
              <ChartBar size={16} weight="duotone" />
            </span>
            <span>{headerTitle}</span>
          </div>

          <span
            role="status"
            className={cn(
              "inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-medium",
              isRetrying
                ? "border-amber-500/25 bg-amber-500/10 text-amber-900 dark:bg-amber-500/15 dark:text-amber-200"
                : "border-rose-500/25 bg-rose-500/10 text-rose-800 dark:bg-rose-500/15 dark:text-rose-200"
            )}
          >
            <span
              aria-hidden="true"
              className={cn(
                "h-1.5 w-1.5 rounded-full",
                isRetrying ? "bg-amber-500" : "bg-rose-500"
              )}
            />
            {isRetrying ? "Đang kết nối lại" : "Mất kết nối"}
          </span>
        </div>

        <div className="flex flex-col items-center px-6 py-8 text-center">
          <div
            aria-hidden="true"
            className={cn(
              "mb-4 flex h-14 w-14 items-center justify-center rounded-2xl border transition-colors",
              isRetrying
                ? "border-amber-500/25 bg-amber-500/10 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300"
                : "border-rose-500/25 bg-rose-500/10 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300"
            )}
          >
            {isRetrying ? (
              <span className="inline-flex motion-safe:animate-spin">
                <CircleNotch size={26} weight="bold" />
              </span>
            ) : (
              <Plugs size={26} weight="duotone" />
            )}
          </div>

          <p className="font-heading text-base font-semibold tracking-[-0.02em] text-slate-900 dark:text-slate-100">
            {title}
          </p>
          <p className="mt-1.5 max-w-[54ch] text-sm leading-relaxed text-slate-600 dark:text-slate-400">
            {message}
          </p>

          <div className="mt-4 flex items-center gap-2.5 text-xs text-slate-600 dark:text-slate-400">
            <span className="inline-flex items-center gap-1.5" aria-hidden="true">
              {[0, 1, 2].map((idx) => {
                const isDone = idx < attempts - 1
                const isCurrent = idx === attempts - 1
                return (
                  <span
                    key={idx}
                    className={cn(
                      "h-2 w-2 rounded-full transition-colors",
                      isDone
                        ? "bg-rose-500"
                        : isCurrent
                          ? isRetrying
                            ? "bg-amber-500 motion-safe:animate-pulse"
                            : "bg-rose-500"
                          : "bg-slate-200 dark:bg-slate-700"
                    )}
                  />
                )
              })}
            </span>
            <span className="tabular-nums font-medium" aria-live="polite">
              {isRetrying
                ? `Đang thử lần ${attempts}…`
                : autoRetrySeconds > 0
                  ? `Tự động thử lại sau ${secondsLeft}s`
                  : "Sẵn sàng kết nối lại"}
            </span>
          </div>

          {details ? (
            <div className="mt-4 w-full max-w-md">
              <button
                type="button"
                aria-expanded={expanded}
                aria-controls={`${uid}-det`}
                onClick={() => setExpanded((prev) => !prev)}
                className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-500 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200"
              >
                <span>Chi tiết kỹ thuật</span>
                <CaretDown
                  size={14}
                  weight="bold"
                  aria-hidden="true"
                  className={cn(
                    "transition-transform duration-200",
                    expanded && "rotate-180"
                  )}
                />
              </button>

              <AnimatePresence initial={false}>
                {expanded ? (
                  <motion.div
                    id={`${uid}-det`}
                    initial={{ opacity: 0, y: -4 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -4 }}
                    transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
                    className="mt-2 rounded-lg bg-slate-100/90 p-3 text-left dark:bg-slate-800/80"
                  >
                    <code className="block break-all font-mono text-xs leading-relaxed text-slate-700 dark:text-slate-300">
                      {details}
                    </code>
                  </motion.div>
                ) : null}
              </AnimatePresence>
            </div>
          ) : null}

          <div className="mt-6 flex flex-col items-center gap-2.5">
            <motion.button
              type="button"
              whileTap={isRetrying ? undefined : { scale: 0.97 }}
              disabled={isRetrying}
              aria-disabled={isRetrying ? "true" : undefined}
              onClick={triggerRetry}
              className="inline-flex min-h-10 items-center justify-center gap-2 rounded-full bg-emerald-600 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-emerald-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-500 disabled:cursor-not-allowed disabled:opacity-60 dark:bg-emerald-500 dark:text-slate-950 dark:hover:bg-emerald-400"
            >
              {isRetrying ? (
                <span className="inline-flex motion-safe:animate-spin" aria-hidden="true">
                  <CircleNotch size={16} weight="bold" />
                </span>
              ) : (
                <ArrowCounterClockwise size={16} weight="bold" aria-hidden="true" />
              )}
              <span>{isRetrying ? "Đang kết nối…" : "Thử kết nối lại"}</span>
            </motion.button>

            {autoRetrySeconds > 0 ? (
              <div
                aria-hidden="true"
                className="h-1 w-36 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800"
              >
                <motion.div
                  className={cn(
                    "h-full w-full origin-left rounded-full",
                    isRetrying ? "bg-amber-500" : "bg-emerald-500"
                  )}
                  animate={{ scaleX: isRetrying ? 1 : progressRatio }}
                  transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
                />
              </div>
            ) : null}
          </div>
        </div>
      </div>
    </MotionConfig>
  )
}
