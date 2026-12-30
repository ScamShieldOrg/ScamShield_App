// Lucian UX/UI Prompt #281 · MIT License (c) 2026 Seokwoooo · https://lucianlabs.dev/uxui-prompt/#281
"use client"

import { useState } from "react"
import { MotionConfig, motion } from "motion/react"
import { ArrowClockwise } from "@phosphor-icons/react"
import { cn } from "@/lib/utils"

const EASE_OUT = [0.16, 1, 0.3, 1] as const
const DEFAULT_TONE = "#F59E0B"

export interface SweepSegment {
  id: string
  text: string
  highlighted: boolean
  toneColor?: string
}

export interface SweepingHighlightProps {
  segments: SweepSegment[]
  selectedId?: string | null
  onSelectSegment?: (id: string) => void
  showControls?: boolean
  className?: string
}

export function SweepingHighlight({
  segments,
  selectedId = null,
  onSelectSegment,
  showControls = false,
  className = "",
}: SweepingHighlightProps) {
  const [replayKey, setReplayKey] = useState(0)
  const hasHighlights = segments.some((seg) => seg.highlighted)

  const timedSegments = segments.reduce<
    Array<{ seg: SweepSegment; duration: number; wait: number }>
  >((acc, seg) => {
    const prev = acc[acc.length - 1]
    const nextWait = prev
      ? prev.seg.highlighted
        ? prev.wait + prev.duration * 0.45
        : prev.wait
      : 0.08
    const duration = seg.highlighted
      ? Math.min(0.42, 0.16 + seg.text.length * 0.008)
      : 0
    acc.push({ seg, duration, wait: nextWait })
    return acc
  }, [])

  return (
    <MotionConfig reducedMotion="user">
      <div className={cn("space-y-3", className)}>
        <p className="max-w-[65ch] text-sm leading-relaxed text-foreground">
          {timedSegments.map(({ seg, duration, wait }) => {
            if (!seg.highlighted) {
              return <span key={seg.id}>{seg.text}</span>
            }

            const isSelected = selectedId === seg.id
            const tone = seg.toneColor ?? DEFAULT_TONE

            return (
              <button
                key={`${seg.id}-${replayKey}`}
                type="button"
                aria-expanded={isSelected}
                onClick={() => onSelectSegment?.(seg.id)}
                className={cn(
                  "inline cursor-pointer rounded-sm border-0 bg-transparent p-0 text-left font-inherit text-inherit transition-shadow duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
                  isSelected && "ring-2 ring-emerald-600/50 dark:ring-emerald-400/60"
                )}
              >
                <motion.mark
                  initial={{ backgroundSize: "0% 100%" }}
                  animate={{ backgroundSize: "100% 100%" }}
                  transition={{ duration, delay: wait, ease: EASE_OUT }}
                  style={{
                    backgroundImage: `linear-gradient(to right, color-mix(in srgb, ${tone} 26%, transparent), color-mix(in srgb, ${tone} 26%, transparent))`,
                    backgroundRepeat: "no-repeat",
                    backgroundPosition: "0% 100%",
                  }}
                  className={cn(
                    "rounded-sm bg-transparent px-0.5 py-0.5 text-foreground transition-colors duration-150",
                    isSelected && "font-medium underline decoration-emerald-600 decoration-2 underline-offset-2 dark:decoration-emerald-400"
                  )}
                >
                  {seg.text}
                </motion.mark>
              </button>
            )
          })}
        </p>

        {showControls && hasHighlights ? (
          <div className="flex items-center justify-end pt-1">
            <button
              type="button"
              onClick={() => setReplayKey((prev) => prev + 1)}
              className="inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-full border border-border bg-background px-3.5 text-xs font-medium text-foreground transition-colors duration-120 hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            >
              <ArrowClockwise size={14} weight="bold" aria-hidden="true" />
              <span>Tô lại</span>
            </button>
          </div>
        ) : null}
      </div>
    </MotionConfig>
  )
}
