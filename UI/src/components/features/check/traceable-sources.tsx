// Lucian UX/UI Prompt #224 · MIT License (c) 2026 Seokwoooo · https://lucianlabs.dev/uxui-prompt/#224
"use client"

import { Fragment, useRef, useState } from "react"
import { AnimatePresence, MotionConfig, motion } from "motion/react"
import { cn } from "@/lib/utils"

const EASE_OUT = [0.16, 1, 0.3, 1] as const

export interface TraceableSentence {
  text: string
  citations: number[]
}

export interface TraceableSource {
  badge: string
  domain: string
  title: string
  quoteBefore: string
  quoteHighlight: string
  quoteAfter?: string
  color: string
}

export interface TraceableSourcesProps {
  heading?: string
  sourcesHeading?: string
  sentences: TraceableSentence[]
  sources: TraceableSource[]
  className?: string
}

export function TraceableSources({
  heading = "Tổng hợp lập luận có trích dẫn",
  sourcesHeading = "Nguồn dẫn chứng",
  sentences,
  sources,
  className = "",
}: TraceableSourcesProps) {
  const rootRef = useRef<HTMLDivElement>(null)
  const [activeSentence, setActiveSentence] = useState<number | null>(null)
  const [activeSource, setActiveSource] = useState<number | null>(null)
  const [pinnedSource, setPinnedSource] = useState<number | null>(null)
  const [previewPos, setPreviewPos] = useState<{
    left: number
    top: number
    below: boolean
    sourceIndex: number
  } | null>(null)

  if (sentences.length === 0 || sources.length === 0) return null

  const effectiveSource = activeSource ?? pinnedSource

  const showCitation = (
    btn: HTMLButtonElement,
    sentenceIdx: number,
    sourceNum: number,
    pin = false
  ) => {
    const sourceIdx = sourceNum - 1
    if (sourceIdx < 0 || sourceIdx >= sources.length) return
    setActiveSentence(sentenceIdx)
    setActiveSource(sourceIdx)
    if (pin) {
      setPinnedSource((prev) => (prev === sourceIdx ? null : sourceIdx))
    }
    const root = rootRef.current
    if (!root) return
    const rr = root.getBoundingClientRect()
    const br = btn.getBoundingClientRect()
    const relLeft = br.left + br.width / 2 - rr.left
    const relTop = br.top - rr.top
    const clampedLeft = Math.max(
      145,
      Math.min(Math.max(145, rr.width - 145), relLeft)
    )
    setPreviewPos({
      left: clampedLeft,
      top: relTop,
      below: relTop < 140,
      sourceIndex: sourceIdx,
    })
  }

  const clearHover = () => {
    setActiveSentence(null)
    setActiveSource(null)
    setPreviewPos(null)
  }

  const activePreviewSource =
    previewPos !== null ? sources[previewPos.sourceIndex] : null

  return (
    <MotionConfig reducedMotion="user">
      <div
        ref={rootRef}
        onKeyDown={(e) => {
          if (e.key === "Escape") {
            setPinnedSource(null)
            clearHover()
          }
        }}
        className={cn(
          "relative space-y-4 rounded-xl border border-black/10 bg-card p-4 text-card-foreground shadow-[0_8px_30px_rgb(15,23,42,0.06),0_1px_2px_rgb(15,23,42,0.04)] dark:border-white/10 dark:shadow-[0_16px_44px_rgb(0,0,0,0.45),inset_0_1px_0_rgb(255,255,255,0.08)]",
          className
        )}
      >
        <div className="flex items-center justify-between gap-2">
          <p className="text-xs font-semibold text-muted-foreground">
            {heading}
          </p>
        </div>

        <p className="max-w-[65ch] text-sm leading-relaxed text-foreground">
          {sentences.map((sentence, sIdx) => {
            const isSentenceHighlighted =
              activeSentence === sIdx ||
              (effectiveSource !== null &&
                sentence.citations.includes(effectiveSource + 1))

            return (
              <Fragment key={sIdx}>
                <span
                  className={cn(
                    "rounded-sm transition-colors duration-150",
                    isSentenceHighlighted &&
                      "bg-emerald-500/15 px-0.5 text-foreground dark:bg-emerald-500/20"
                  )}
                >
                  {sentence.text}
                </span>
                {sentence.citations.map((n) => {
                  const src = sources[n - 1]
                  if (!src) return null
                  const isOn = effectiveSource === n - 1
                  return (
                    <button
                      key={`${sIdx}-${n}`}
                      type="button"
                      aria-label={`Nguồn [${n}] ${src.title}`}
                      onPointerEnter={(e) =>
                        showCitation(e.currentTarget, sIdx, n)
                      }
                      onFocus={(e) => showCitation(e.currentTarget, sIdx, n)}
                      onClick={(e) =>
                        showCitation(e.currentTarget, sIdx, n, true)
                      }
                      onPointerLeave={clearHover}
                      onBlur={clearHover}
                      className={cn(
                        "mx-0.5 inline-flex h-5 min-w-5 cursor-pointer items-center justify-center rounded-md px-1 align-baseline font-mono text-xs font-semibold tabular-nums transition-colors duration-120 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
                        isOn
                          ? "bg-emerald-600 text-white dark:bg-emerald-500 dark:text-slate-950"
                          : "border border-emerald-500/25 bg-emerald-500/10 text-emerald-800 hover:bg-emerald-500/20 dark:bg-emerald-500/15 dark:text-emerald-200 dark:hover:bg-emerald-500/25"
                      )}
                    >
                      {n}
                    </button>
                  )
                })}{" "}
              </Fragment>
            )
          })}
        </p>

        <div className="space-y-2.5 border-t border-border/70 pt-3">
          <p className="text-xs font-semibold text-muted-foreground">
            {sourcesHeading}
          </p>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {sources.map((src, k) => {
              const isOn = effectiveSource === k
              const isPinned = pinnedSource === k
              return (
                <button
                  key={`${src.title}-${k}`}
                  type="button"
                  aria-pressed={isPinned}
                  onPointerEnter={() => {
                    setActiveSentence(null)
                    setActiveSource(k)
                  }}
                  onFocus={() => {
                    setActiveSentence(null)
                    setActiveSource(k)
                  }}
                  onClick={() =>
                    setPinnedSource((prev) => (prev === k ? null : k))
                  }
                  onPointerLeave={clearHover}
                  onBlur={clearHover}
                  className={cn(
                    "flex cursor-pointer flex-col items-start gap-1.5 rounded-lg border p-3 text-left transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
                    isOn
                      ? "border-emerald-500/40 bg-emerald-500/10 dark:border-emerald-400/40 dark:bg-emerald-500/15"
                      : "border-border/70 bg-muted/30 hover:bg-muted/60"
                  )}
                >
                  <div className="flex w-full items-center justify-between gap-2">
                    <span
                      className="inline-flex h-5 min-w-5 items-center justify-center rounded-md px-1.5 text-xs font-semibold text-white"
                      style={{ backgroundColor: src.color }}
                    >
                      {src.badge}
                    </span>
                    <span className="font-mono text-xs font-medium text-muted-foreground tabular-nums">
                      [{k + 1}]
                    </span>
                  </div>
                  <span className="line-clamp-2 text-xs font-semibold text-foreground">
                    {src.title}
                  </span>
                  <span className="truncate font-mono text-xs text-muted-foreground">
                    {src.domain}
                  </span>
                </button>
              )
            })}
          </div>
        </div>

        <AnimatePresence>
          {activePreviewSource && previewPos ? (
            <motion.div
              key={previewPos.sourceIndex}
              role="tooltip"
              initial={{ opacity: 0, y: previewPos.below ? -6 : 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: previewPos.below ? -4 : 4 }}
              transition={{ duration: 0.16, ease: EASE_OUT }}
              style={{
                left: `${previewPos.left}px`,
                top: previewPos.below
                  ? `${previewPos.top + 28}px`
                  : `${previewPos.top - 10}px`,
              }}
              className={cn(
                "pointer-events-none absolute z-30 w-72 -translate-x-1/2 rounded-xl border border-black/10 bg-popover p-3 text-popover-foreground shadow-[0_12px_32px_rgb(15,23,42,0.14)] dark:border-white/12 dark:shadow-[0_16px_44px_rgb(0,0,0,0.55)]",
                !previewPos.below && "-translate-y-full"
              )}
            >
              <div className="mb-1.5 flex items-center gap-2">
                <span
                  className="inline-flex h-5 min-w-5 items-center justify-center rounded-md px-1.5 text-xs font-semibold text-white"
                  style={{ backgroundColor: activePreviewSource.color }}
                >
                  {activePreviewSource.badge}
                </span>
                <span className="truncate font-mono text-xs text-muted-foreground">
                  {activePreviewSource.domain}
                </span>
              </div>
              <p className="mb-1 text-xs font-semibold text-foreground">
                {activePreviewSource.title}
              </p>
              <p className="text-xs leading-relaxed text-muted-foreground">
                {activePreviewSource.quoteBefore}
                <mark className="rounded-sm bg-emerald-500/20 px-0.5 text-foreground dark:bg-emerald-500/25">
                  {activePreviewSource.quoteHighlight}
                </mark>
                {activePreviewSource.quoteAfter ?? ""}
              </p>
            </motion.div>
          ) : null}
        </AnimatePresence>
      </div>
    </MotionConfig>
  )
}
