// Lucian UX/UI Prompt #454 & #453 · MIT License (c) 2026 Seokwoooo · https://lucianlabs.dev/uxui-prompt/#454
"use client"

import { useEffect, useId, useRef, useState } from "react"
import "./lucian-454.css"
import "./lucian-453.css"

export interface LucianAgentStepItem {
  label: string
  meta?: string
}

export interface LucianAgentStepsProps {
  steps: LucianAgentStepItem[]
  activeIndex: number
  elapsedSeconds: number
  isDone?: boolean
  workingLabel?: string
  doneLabel?: string
  ariaLabel?: string
}

export function LucianAgentSteps({
  steps,
  activeIndex,
  elapsedSeconds,
  isDone = false,
  workingLabel = "Đang phân tích",
  doneLabel = "Hoàn tất",
  ariaLabel = "Các bước kiểm tra",
}: LucianAgentStepsProps) {
  const denom = Math.max(1, steps.length - 1)
  const clampedActive = Math.max(0, Math.min(steps.length - 1, activeIndex))
  const fillProgress = isDone
    ? 1
    : steps.length <= 1
      ? 0
      : clampedActive / denom

  const currentStep = steps[clampedActive]

  return (
    <div className={`ux u454 ${isDone ? "is-done" : ""}`.trim()}>
      <div className="u454-c">
        {steps.length > 1 ? (
          <i className="u454-tr" aria-hidden="true">
            <i
              style={
                {
                  "--u454-p": fillProgress.toFixed(3),
                } as React.CSSProperties
              }
            />
          </i>
        ) : null}
        <ol className="u454-l" aria-label={ariaLabel}>
          {steps.map((step, index) => {
            const status =
              isDone || index < clampedActive
                ? "done"
                : index === clampedActive
                  ? "run"
                  : "wait"

            return (
              <li
                key={step.label}
                className="u454-s"
                data-s={status}
                aria-current={status === "run" ? "step" : undefined}
              >
                <span className="u454-ic" aria-hidden="true">
                  <i className="u454-d" />
                  <i className="u454-sp" />
                  <span className="u454-ck">
                    <svg viewBox="0 0 24 24">
                      <path d="m6 12.5 4 4 8-9" />
                    </svg>
                  </span>
                </span>
                <span className="u454-t">{step.label}</span>
                <span className="u454-m">
                  {status === "done"
                    ? step.meta || "Hoàn tất"
                    : status === "run"
                      ? "Đang xử lý"
                      : "Chờ"}
                </span>
              </li>
            )
          })}
        </ol>
        <div className="u454-f">
          <span className="u454-fi" aria-hidden="true">
            <i className="u454-pu" />
            <svg className="u454-ok" viewBox="0 0 24 24">
              <circle cx="12" cy="12" r="9.2" />
              <path d="m8 12.3 2.8 2.8L16.2 9.6" />
            </svg>
          </span>
          <span className="u454-fx">
            <span className="u454-fw" aria-hidden={isDone ? "true" : undefined}>
              <b>{workingLabel}</b>
              <small className="u454-el">{elapsedSeconds}s</small>
            </span>
            <span className="u454-fd" aria-hidden={isDone ? undefined : "true"}>
              <b>{doneLabel}</b>
              <small className="u454-tot">· {elapsedSeconds}s</small>
            </span>
          </span>
        </div>
      </div>
      <p className="u454-live" role="status">
        {isDone
          ? doneLabel
          : currentStep
            ? `${currentStep.label} đang xử lý`
            : workingLabel}
      </p>
    </div>
  )
}

export interface LucianThinkingTextProps {
  thinkingLabel: string
  doneLabel?: string
  thoughts: string[]
  isDone?: boolean
  defaultExpanded?: boolean
}

export function LucianThinkingText({
  thinkingLabel,
  doneLabel = "Đã phân tích xong",
  thoughts,
  isDone = false,
  defaultExpanded = false,
}: LucianThinkingTextProps) {
  const uid = useId().replace(/:/g, "")
  const [expanded, setExpanded] = useState(defaultExpanded)
  const [visibleCount, setVisibleCount] = useState(1)
  const starRef = useRef<SVGSVGElement>(null)

  useEffect(() => {
    const reduced =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches

    if (reduced) {
      setVisibleCount(thoughts.length)
      return
    }

    const timers: number[] = []
    thoughts.forEach((_, index) => {
      const id = window.setTimeout(() => {
        setVisibleCount((prev) => Math.max(prev, index + 1))
      }, 350 + index * 950)
      timers.push(id)
    })

    return () => {
      timers.forEach((id) => window.clearTimeout(id))
    }
  }, [thoughts])

  useEffect(() => {
    const svg = starRef.current
    if (!svg || !svg.animate) return
    const reduced =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    if (reduced || isDone) return

    const anim = svg.animate(
      [
        { transform: "rotate(0deg) scale(1)" },
        { transform: "rotate(180deg) scale(.78)" },
        { transform: "rotate(360deg) scale(1)" },
      ],
      { duration: 2400, iterations: Infinity }
    )
    return () => {
      anim.cancel()
    }
  }, [isDone])

  return (
    <div className={`ux u453 ${isDone ? "is-done" : ""}`.trim()}>
      <div className="u453-w">
        <button
          type="button"
          className="u453-h"
          aria-expanded={expanded}
          aria-controls={`${uid}-panel`}
          onClick={() => setExpanded((prev) => !prev)}
          onKeyDown={(e) => {
            if (e.key === "Escape" && expanded) {
              e.preventDefault()
              e.stopPropagation()
              setExpanded(false)
            }
          }}
        >
          <span className="u453-ic" aria-hidden="true">
            <svg ref={starRef} viewBox="0 0 24 24">
              <path d="M12 1.6c.8 5.3 5.1 9.6 10.4 10.4-5.3.8-9.6 5.1-10.4 10.4C11.2 17.1 6.9 12.8 1.6 12 6.9 11.2 11.2 6.9 12 1.6Z" />
            </svg>
          </span>
          <span className="u453-tx">
            <span className="u453-a" aria-hidden={isDone ? "true" : undefined}>
              {thinkingLabel}
            </span>
            <span className="u453-b" aria-hidden={isDone ? undefined : "true"}>
              {doneLabel}
            </span>
          </span>
          <svg className="u453-cv" viewBox="0 0 24 24" aria-hidden="true">
            <path d="m9.5 6 6 6-6 6" />
          </svg>
        </button>
        <div id={`${uid}-panel`} className="u453-pn">
          <div className="u453-in">
            <div className="u453-ls">
              {thoughts.map((line, index) => (
                <p
                  key={line}
                  className={`u453-ln ${index < visibleCount ? "is-on" : ""}`.trim()}
                >
                  <span>
                    <span>{line}</span>
                  </span>
                </p>
              ))}
            </div>
          </div>
        </div>
      </div>
      <p className="u453-live" role="status">
        {isDone ? doneLabel : thinkingLabel}
      </p>
    </div>
  )
}
