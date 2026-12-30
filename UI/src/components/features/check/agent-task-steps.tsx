// Lucian UX/UI Prompt #454 & #453 · MIT License (c) 2026 Seokwoooo · https://lucianlabs.dev/uxui-prompt/#454
"use client"

import { useEffect, useId, useState } from "react"
import {
  AnimatePresence,
  MotionConfig,
  motion,
  useReducedMotion,
} from "motion/react"
import {
  CaretRight,
  Check,
  CheckCircle,
  CircleNotch,
  Sparkle,
} from "@phosphor-icons/react"
import { cn } from "@/lib/utils"

const EASE_OUT = [0.16, 1, 0.3, 1] as const

export interface AgentTaskStepItem {
  label: string
  meta?: string
}

export interface AgentTaskStepsProps {
  steps: AgentTaskStepItem[]
  activeIndex: number
  elapsedSeconds: number
  isDone?: boolean
  workingLabel?: string
  doneLabel?: string
  ariaLabel?: string
}

export function AgentTaskSteps({
  steps,
  activeIndex,
  elapsedSeconds,
  isDone = false,
  workingLabel = "Đang phân tích",
  doneLabel = "Hoàn tất",
  ariaLabel = "Các bước kiểm tra",
}: AgentTaskStepsProps) {
  const denom = Math.max(1, steps.length - 1)
  const clampedActive = Math.max(0, Math.min(steps.length - 1, activeIndex))
  const fillProgress = isDone
    ? 1
    : steps.length <= 1
      ? 0
      : clampedActive / denom

  const currentStep = steps[clampedActive]

  return (
    <MotionConfig reducedMotion="user">
      <div className="w-full rounded-xl border border-black/10 bg-card/80 p-4 text-card-foreground shadow-[0_8px_30px_rgb(15,23,42,0.06),0_1px_2px_rgb(15,23,42,0.04)] dark:border-white/10 dark:shadow-[0_16px_44px_rgb(0,0,0,0.45),inset_0_1px_0_rgb(255,255,255,0.08)]">
        <div className="relative">
          {steps.length > 1 ? (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute top-3.5 bottom-3.5 left-[11px] w-0.5 overflow-hidden rounded-full bg-border"
            >
              <motion.div
                className="h-full w-full origin-top rounded-full bg-emerald-600 dark:bg-emerald-500"
                initial={{ scaleY: 0 }}
                animate={{ scaleY: fillProgress }}
                transition={{ duration: 0.22, ease: EASE_OUT }}
              />
            </div>
          ) : null}

          <ol className="relative space-y-3" aria-label={ariaLabel}>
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
                  aria-current={status === "run" ? "step" : undefined}
                  className="flex items-center gap-3"
                >
                  <span
                    aria-hidden="true"
                    className={cn(
                      "relative z-10 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border transition-colors duration-150",
                      status === "done" &&
                        "border-emerald-600 bg-emerald-600 text-white dark:border-emerald-500 dark:bg-emerald-500 dark:text-slate-950",
                      status === "run" &&
                        "border-emerald-600/40 bg-emerald-500/10 text-emerald-700 dark:border-emerald-400/40 dark:bg-emerald-500/15 dark:text-emerald-300",
                      status === "wait" &&
                        "border-border bg-muted/60 text-muted-foreground"
                    )}
                  >
                    {status === "done" ? (
                      <Check size={12} weight="bold" />
                    ) : status === "run" ? (
                      <div className="motion-safe:animate-spin">
                        <CircleNotch size={14} weight="bold" />
                      </div>
                    ) : (
                      <span className="h-1.5 w-1.5 rounded-full bg-muted-foreground/50" />
                    )}
                  </span>

                  <span
                    className={cn(
                      "min-w-0 flex-1 text-sm leading-snug transition-colors duration-150",
                      status === "run" && "font-medium text-foreground",
                      status === "done" && "text-foreground/90",
                      status === "wait" && "text-muted-foreground"
                    )}
                  >
                    {step.label}
                  </span>

                  <span
                    className={cn(
                      "shrink-0 rounded-md px-2 py-0.5 text-xs font-medium tabular-nums",
                      status === "done" &&
                        "border border-emerald-500/25 bg-emerald-500/10 text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-200",
                      status === "run" &&
                        "border border-amber-500/25 bg-amber-500/10 text-amber-900 dark:bg-amber-500/15 dark:text-amber-200",
                      status === "wait" && "text-muted-foreground"
                    )}
                  >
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

          <div className="mt-4 flex items-center gap-2.5 border-t border-border/70 pt-3">
            <span
              aria-hidden="true"
              className="flex h-5 w-5 shrink-0 items-center justify-center"
            >
              {isDone ? (
                <CheckCircle
                  size={18}
                  weight="fill"
                  className="text-emerald-600 dark:text-emerald-400"
                />
              ) : (
                <span className="relative flex h-2.5 w-2.5">
                  <span className="absolute inline-flex h-full w-full rounded-full bg-emerald-500 opacity-60 motion-safe:animate-ping" />
                  <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-emerald-600 dark:bg-emerald-400" />
                </span>
              )}
            </span>

            <div className="flex min-w-0 flex-1 items-center justify-between gap-2 text-xs">
              <span className="font-semibold text-foreground">
                {isDone ? doneLabel : workingLabel}
              </span>
              <span className="font-mono text-xs text-muted-foreground tabular-nums">
                {isDone ? `· ${elapsedSeconds}s` : `${elapsedSeconds}s`}
              </span>
            </div>
          </div>
        </div>

        <p className="sr-only" role="status">
          {isDone
            ? doneLabel
            : currentStep
              ? `${currentStep.label} đang xử lý`
              : workingLabel}
        </p>
      </div>
    </MotionConfig>
  )
}

export interface ThinkingTextProps {
  thinkingLabel: string
  doneLabel?: string
  thoughts: string[]
  isDone?: boolean
  defaultExpanded?: boolean
}

export function ThinkingText({
  thinkingLabel,
  doneLabel = "Đã phân tích xong",
  thoughts,
  isDone = false,
  defaultExpanded = false,
}: ThinkingTextProps) {
  const uid = useId().replace(/:/g, "")
  const prefersReduced = useReducedMotion()
  const [expanded, setExpanded] = useState(defaultExpanded)
  const [revealedCount, setRevealedCount] = useState(1)

  useEffect(() => {
    if (prefersReduced || isDone) return

    const timers: number[] = []
    thoughts.forEach((_, index) => {
      const id = window.setTimeout(() => {
        setRevealedCount((prev) => Math.max(prev, index + 1))
      }, 350 + index * 950)
      timers.push(id)
    })

    return () => {
      timers.forEach((id) => window.clearTimeout(id))
    }
  }, [thoughts, prefersReduced, isDone])

  const visibleCount =
    prefersReduced || isDone ? thoughts.length : Math.min(thoughts.length, revealedCount)

  return (
    <MotionConfig reducedMotion="user">
      <div className="w-full rounded-xl border border-black/10 bg-muted/30 text-foreground dark:border-white/10">
        <button
          type="button"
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
          className="flex min-h-10 w-full cursor-pointer items-center gap-2.5 rounded-xl px-3.5 py-2.5 text-left text-xs font-medium text-foreground transition-colors duration-150 hover:bg-muted/60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
        >
          <span
            aria-hidden="true"
            className="flex h-5 w-5 shrink-0 items-center justify-center text-emerald-600 dark:text-emerald-400"
          >
            <motion.div
              animate={
                isDone || prefersReduced
                  ? { rotate: 0, scale: 1 }
                  : { rotate: [0, 180, 360], scale: [1, 0.82, 1] }
              }
              transition={
                isDone || prefersReduced
                  ? { duration: 0.16 }
                  : { duration: 2.4, repeat: Infinity, ease: "linear" }
              }
            >
              <Sparkle size={15} weight="fill" />
            </motion.div>
          </span>

          <span className="min-w-0 flex-1 truncate text-xs font-semibold text-foreground">
            {isDone ? doneLabel : thinkingLabel}
          </span>

          <motion.span
            aria-hidden="true"
            animate={{ rotate: expanded ? 90 : 0 }}
            transition={{ duration: 0.16, ease: EASE_OUT }}
            className="shrink-0 text-muted-foreground"
          >
            <CaretRight size={14} weight="bold" />
          </motion.span>
        </button>

        <AnimatePresence initial={false}>
          {expanded ? (
            <motion.div
              id={`${uid}-panel`}
              initial={{ opacity: 0, y: -4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.18, ease: EASE_OUT }}
              className="border-t border-border/70 px-3.5 py-3"
            >
              <div className="space-y-1.5">
                {thoughts.slice(0, visibleCount).map((line) => (
                  <motion.p
                    key={line}
                    initial={{ opacity: 0, y: 4 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.18, ease: EASE_OUT }}
                    className="text-xs leading-relaxed text-muted-foreground"
                  >
                    {line}
                  </motion.p>
                ))}
              </div>
            </motion.div>
          ) : null}
        </AnimatePresence>

        <p className="sr-only" role="status">
          {isDone ? doneLabel : thinkingLabel}
        </p>
      </div>
    </MotionConfig>
  )
}
