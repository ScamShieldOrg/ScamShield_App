// Lucian UX/UI Prompt #224 · MIT License (c) 2026 Seokwoooo · https://lucianlabs.dev/uxui-prompt/#224
"use client"

import { Fragment, useRef, useState } from "react"
import "./lucian-224.css"

export interface LucianTraceableSentence {
  text: string
  citations: number[]
}

export interface LucianTraceableSource {
  badge: string
  domain: string
  title: string
  quoteBefore: string
  quoteHighlight: string
  quoteAfter?: string
  color: string
}

interface LucianTraceableSourcesProps {
  heading?: string
  sourcesHeading?: string
  sentences: LucianTraceableSentence[]
  sources: LucianTraceableSource[]
  className?: string
}

export function LucianTraceableSources({
  heading = "Tổng hợp lập luận có trích dẫn",
  sourcesHeading = "Nguồn dẫn chứng",
  sentences,
  sources,
  className = "",
}: LucianTraceableSourcesProps) {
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
    const clampedLeft = Math.max(145, Math.min(Math.max(145, rr.width - 145), relLeft))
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
    <div ref={rootRef} className={`ux u224 ${className}`.trim()}>
      <div className="u224-hdr">
        <small>{heading}</small>
      </div>

      <p className="u224-an">
        {sentences.map((sentence, sIdx) => {
          const isSentenceHighlighted =
            activeSentence === sIdx ||
            (effectiveSource !== null &&
              sentence.citations.includes(effectiveSource + 1))

          return (
            <Fragment key={sIdx}>
              <span className={isSentenceHighlighted ? "is-hl" : undefined}>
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
                    className={`u224-ct${isOn ? " is-on" : ""}`}
                    aria-label={`Nguồn [${n}] ${src.title}`}
                    onPointerEnter={(e) => showCitation(e.currentTarget, sIdx, n)}
                    onFocus={(e) => showCitation(e.currentTarget, sIdx, n)}
                    onClick={(e) => showCitation(e.currentTarget, sIdx, n, true)}
                    onPointerLeave={clearHover}
                    onBlur={clearHover}
                  >
                    {n}
                  </button>
                )
              })}{" "}
            </Fragment>
          )
        })}
      </p>

      <div className="u224-sr">
        <small>{sourcesHeading}</small>
        <div className="u224-sl">
          {sources.map((src, k) => {
            const isOn = effectiveSource === k
            return (
              <button
                key={`${src.title}-${k}`}
                type="button"
                className={`u224-sc${isOn ? " is-on" : ""}`}
                aria-pressed={pinnedSource === k}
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
              >
                <header>
                  <i style={{ background: src.color }}>{src.badge}</i>
                  <em>[{k + 1}]</em>
                </header>
                <b>{src.title}</b>
                <small>{src.domain}</small>
              </button>
            )
          })}
        </div>
      </div>

      {activePreviewSource && previewPos ? (
        <div
          role="tooltip"
          className={`u224-pv is-on${previewPos.below ? " is-below" : ""}`}
          style={{ left: `${previewPos.left}px`, top: `${previewPos.top}px` }}
        >
          <header>
            <i style={{ background: activePreviewSource.color }}>
              {activePreviewSource.badge}
            </i>
            <span>{activePreviewSource.domain}</span>
          </header>
          <b>{activePreviewSource.title}</b>
          <p>
            {activePreviewSource.quoteBefore}
            <mark>{activePreviewSource.quoteHighlight}</mark>
            {activePreviewSource.quoteAfter ?? ""}
          </p>
        </div>
      ) : null}
    </div>
  )
}
