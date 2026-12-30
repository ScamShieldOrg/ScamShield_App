// Lucian UX/UI Prompt #090 · MIT License (c) 2026 Seokwoooo · https://lucianlabs.dev/uxui-prompt/#090
"use client"

import { useCallback, useEffect, useId, useRef, useState } from "react"
import "./error-recovery-widget.css"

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
  const [zapped, setZapped] = useState(false)
  const ringRef = useRef<SVGCircleElement>(null)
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
    setZapped(false)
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
        setZapped(true)
        setSecondsLeft(autoRetrySeconds)
      })
    }, reduced ? 120 : 550)
  }, [status, autoRetrySeconds])

  // Countdown timer for automatic retry
  useEffect(() => {
    if (status !== "wait" || autoRetrySeconds <= 0) return

    const ring = ringRef.current
    if (ring) {
      ring.style.transition = "none"
      ring.style.strokeDashoffset = "0"
      ring.getBoundingClientRect()
      ring.style.transition = `stroke-dashoffset ${autoRetrySeconds}s linear`
      ring.style.strokeDashoffset = "100"
    }

    const interval = window.setInterval(() => {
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

  const pillColor = status === "try" ? "var(--ux-warn)" : "var(--ux-danger)"
  const pillText = status === "try" ? "Đang kết nối lại" : "Mất kết nối"

  return (
    <div
      className={`ux u090 ${zapped ? "zap" : ""} ${className}`.trim()}
      data-s={status}
      role="alert"
    >
      <div className="u090-h">
        <i aria-hidden="true">
          <svg viewBox="0 0 17 17">
            <path d="M3 14V9M8.5 14V4M14 14v-7" />
          </svg>
        </i>
        <b>{headerTitle}</b>
        <span
          className="u090-pill"
          role="status"
          style={{ "--c": pillColor } as React.CSSProperties}
        >
          {pillText}
        </span>
      </div>

      <div className="u090-stage">
        <div className="u090-err">
          <svg className="u090-plug" viewBox="0 0 220 70" aria-hidden="true">
            <g className="u090-L">
              <path className="u090-cord" d="M-14 54C24 54 40 35 72 35" />
              <path className="u090-pr" d="M100 28h14M100 42h14" />
              <rect
                className="u090-bd"
                x="68"
                y="19"
                width="34"
                height="32"
                rx="8"
              />
            </g>
            <g className="u090-spark">
              <path d="M121 20l-2-7M129 24l5-5M113 24l-5-5M121 50l-2 7M129 46l5 5M113 46l-5 5" />
            </g>
            <g className="u090-R">
              <rect
                className="u090-bd"
                x="124"
                y="17"
                width="38"
                height="36"
                rx="9"
              />
              <path className="u090-hole" d="M124 28h6M124 42h6" />
              <circle className="u090-led" cx="153" cy="25" r="3" />
              <path className="u090-cord" d="M162 35C188 35 194 16 236 16" />
            </g>
          </svg>

          <p className="u090-t">{title}</p>
          <p className="u090-s">{message}</p>

          <div className="u090-at">
            <span className="u090-dots" aria-hidden="true">
              {[0, 1, 2].map((idx) => (
                <i
                  key={idx}
                  className={
                    idx < attempts - 1
                      ? "f"
                      : idx === attempts - 1
                        ? status === "try"
                          ? "cur"
                          : "f"
                        : ""
                  }
                />
              ))}
            </span>
            <span className="u090-cd" aria-live="polite">
              {status === "try"
                ? `Đang thử lần ${attempts}…`
                : `Tự động thử lại sau ${secondsLeft}s`}
            </span>
          </div>

          {details ? (
            <>
              <button
                className="u090-more"
                type="button"
                aria-expanded={expanded}
                aria-controls={`${uid}-det`}
                onClick={() => setExpanded((prev) => !prev)}
              >
                Chi tiết kỹ thuật
                <svg viewBox="0 0 12 12" aria-hidden="true">
                  <path d="M3 4.5l3 3 3-3" />
                </svg>
              </button>
              <div id={`${uid}-det`} className="u090-det">
                <div>
                  <code>{details}</code>
                </div>
              </div>
            </>
          ) : null}
        </div>
      </div>

      <button
        className="u090-go"
        type="button"
        aria-disabled={status === "try" ? "true" : undefined}
        onClick={triggerRetry}
      >
        <svg className="u090-ring" viewBox="0 0 20 20" aria-hidden="true">
          <circle cx="10" cy="10" r="8" />
          <circle ref={ringRef} cx="10" cy="10" r="8" pathLength="100" />
        </svg>
        <span>{status === "try" ? "Đang kết nối…" : "Thử kết nối lại"}</span>
      </button>
    </div>
  )
}
