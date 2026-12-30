// Lucian UX/UI Prompt #281 · MIT License (c) 2026 Seokwoooo · https://lucianlabs.dev/uxui-prompt/#281
"use client"

import { useEffect, useRef, useState } from "react"
import "./lucian-281.css"

export interface LucianSweepSegment {
  id: string
  text: string
  highlighted: boolean
  toneColor?: string
}

interface LucianSweepingHighlightProps {
  segments: LucianSweepSegment[]
  selectedId?: string | null
  onSelectSegment?: (id: string) => void
  showControls?: boolean
  className?: string
}

const PEN_COLORS = [
  { id: "amber", label: "Màu hổ phách", color: "#F59E0B" },
  { id: "rose", label: "Màu cảnh báo đỏ", color: "#F43F5E" },
  { id: "emerald", label: "Màu ngọc lục bảo", color: "#10B981" },
] as const

export function LucianSweepingHighlight({
  segments,
  selectedId = null,
  onSelectSegment,
  showControls = false,
  className = "",
}: LucianSweepingHighlightProps) {
  const rootRef = useRef<HTMLDivElement>(null)
  const [penColor, setPenColor] = useState<string>(PEN_COLORS[0].color)
  const [sweepState, setSweepState] = useState<"idle" | "on" | "off">("idle")
  const timerRef = useRef<number>(0)

  const hasHighlights = segments.some((seg) => seg.highlighted)

  useEffect(() => {
    const root = rootRef.current
    if (!root) return
    const rm = window.matchMedia("(prefers-reduced-motion: reduce)").matches
    if (rm) {
      setSweepState("on")
      return
    }
    let raf1 = 0
    let raf2 = 0
    raf1 = window.requestAnimationFrame(() => {
      raf2 = window.requestAnimationFrame(() => {
        setSweepState("on")
      })
    })
    return () => {
      window.cancelAnimationFrame(raf1)
      window.cancelAnimationFrame(raf2)
      window.clearTimeout(timerRef.current)
    }
  }, [segments])

  const redraw = () => {
    const rm = window.matchMedia("(prefers-reduced-motion: reduce)").matches
    window.clearTimeout(timerRef.current)
    setSweepState("off")
    timerRef.current = window.setTimeout(() => {
      setSweepState("on")
    }, rm ? 0 : 380)
  }

  let delayCursor = 0.2

  return (
    <div
      ref={rootRef}
      className={`ux u281${sweepState === "on" ? " is-on" : ""}${sweepState === "off" ? " is-off" : ""} ${className}`.trim()}
      style={{ "--u281-m": penColor } as React.CSSProperties}
    >
      <p className="u281-p">
        {segments.map((seg) => {
          if (!seg.highlighted) {
            return <span key={seg.id}>{seg.text}</span>
          }
          const duration = Math.min(1.3, 0.25 + seg.text.length * 0.04)
          const wait = delayCursor
          delayCursor += duration + 0.1
          const isSelected = selectedId === seg.id

          return (
            <button
              key={seg.id}
              type="button"
              aria-expanded={isSelected}
              onClick={() => onSelectSegment?.(seg.id)}
              className={`u281-mark-btn${isSelected ? " is-active" : ""}`}
            >
              <mark
                style={
                  {
                    "--d": `${duration.toFixed(2)}s`,
                    "--w": `${wait.toFixed(2)}s`,
                    ...(seg.toneColor ? { "--u281-m": seg.toneColor } : {}),
                  } as React.CSSProperties
                }
              >
                {seg.text}
              </mark>
            </button>
          )
        })}
      </p>

      {showControls && hasHighlights ? (
        <div className="u281-ft">
          <div className="u281-pens" role="group" aria-label="Chọn màu bút đánh dấu">
            {PEN_COLORS.map((pen) => (
              <button
                key={pen.id}
                type="button"
                className="u281-pen"
                aria-pressed={penColor === pen.color}
                aria-label={pen.label}
                style={{ "--c": pen.color } as React.CSSProperties}
                onClick={() => setPenColor(pen.color)}
              >
                <i aria-hidden="true" />
              </button>
            ))}
          </div>
          <button type="button" className="u281-again" onClick={redraw}>
            Tô lại
          </button>
        </div>
      ) : null}
    </div>
  )
}
