// Lucian UX/UI Prompt #273 · MIT License (c) 2026 Seokwoooo · https://lucianlabs.dev/uxui-prompt/#273
"use client"

import { useEffect, useRef } from "react"
import Link from "next/link"
import "./lucian-273.css"

export interface LucianDetailPanelMetric {
  label: string
  value: string
}

export interface LucianDetailPanelItem {
  id: string | number
  avatarText: string
  avatarColor?: string
  title: string
  subtitle: string
  metrics: LucianDetailPanelMetric[]
  highlightsTitle?: string
  highlights?: string[]
  fullPageHref?: string
  fullPageLabel?: string
}

interface LucianDetailPanelProps {
  items: LucianDetailPanelItem[]
  activeIndex: number | null
  direction?: -1 | 0 | 1
  onSelectIndex: (index: number, dir: -1 | 1) => void
  onClose: () => void
  extraActions?: React.ReactNode
}

export function LucianDetailPanel({
  items,
  activeIndex,
  direction = 0,
  onSelectIndex,
  onClose,
  extraActions,
}: LucianDetailPanelProps) {
  const closeBtnRef = useRef<HTMLButtonElement>(null)
  const isOpen = activeIndex !== null && activeIndex >= 0 && activeIndex < items.length
  const item = isOpen ? items[activeIndex] : null

  useEffect(() => {
    if (!isOpen) return
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT")
      ) {
        return
      }
      if (e.key === "Escape") {
        e.preventDefault()
        onClose()
      } else if ((e.key === "j" || e.key === "J") && activeIndex < items.length - 1) {
        e.preventDefault()
        onSelectIndex(activeIndex + 1, 1)
      } else if ((e.key === "k" || e.key === "K") && activeIndex > 0) {
        e.preventDefault()
        onSelectIndex(activeIndex - 1, -1)
      }
    }
    window.addEventListener("keydown", onKeyDown)
    return () => window.removeEventListener("keydown", onKeyDown)
  }, [isOpen, activeIndex, items.length, onClose, onSelectIndex])

  useEffect(() => {
    if (isOpen) {
      closeBtnRef.current?.focus({ preventScroll: true })
    }
  }, [isOpen])

  return (
    <div className={`ux u273-portal${isOpen ? " is-open" : ""}`}>
      <div className="u273-ov" aria-hidden="true" onClick={onClose} />
      <aside
        className="u273-pn"
        role="dialog"
        aria-modal="true"
        aria-label={item ? `Chi tiết ${item.title}` : "Chi tiết mục đã chọn"}
        aria-hidden={!isOpen}
      >
        <div className="u273-tb">
          <button
            type="button"
            aria-label="Mục trước (K)"
            disabled={!isOpen || activeIndex <= 0}
            onClick={() => {
              if (isOpen && activeIndex > 0) onSelectIndex(activeIndex - 1, -1)
            }}
          >
            <svg viewBox="0 0 11 11" aria-hidden="true">
              <path
                d="M2 7l3.5-3.5L9 7"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </button>
          <button
            type="button"
            aria-label="Mục tiếp theo (J)"
            disabled={!isOpen || activeIndex >= items.length - 1}
            onClick={() => {
              if (isOpen && activeIndex < items.length - 1) {
                onSelectIndex(activeIndex + 1, 1)
              }
            }}
          >
            <svg viewBox="0 0 11 11" aria-hidden="true">
              <path
                d="M2 4l3.5 3.5L9 4"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </button>
          <span>
            {isOpen ? `${activeIndex + 1} / ${items.length}` : ""}
          </span>
          <button
            ref={closeBtnRef}
            type="button"
            aria-label="Đóng bảng chi tiết"
            onClick={onClose}
          >
            <svg viewBox="0 0 11 11" aria-hidden="true">
              <path
                d="M2.5 2.5l6 6M8.5 2.5l-6 6"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
              />
            </svg>
          </button>
        </div>

        <div className="u273-bd" aria-live="polite">
          {item ? (
            <div
              key={item.id}
              className="u273-pg"
              style={
                {
                  "--dir-y": `${direction * 24}px`,
                } as React.CSSProperties
              }
            >
              <span
                className="u273-av"
                style={item.avatarColor ? { background: item.avatarColor } : undefined}
              >
                {item.avatarText}
              </span>
              <h4>{item.title}</h4>
              <small>{item.subtitle}</small>

              <div className="u273-kv">
                {item.metrics.map((metric) => (
                  <div key={metric.label}>
                    <small>{metric.label}</small>
                    <b>{metric.value}</b>
                  </div>
                ))}
              </div>

              {item.highlights && item.highlights.length > 0 ? (
                <>
                  <h5>{item.highlightsTitle ?? "Ghi chú & tín hiệu"}</h5>
                  {item.highlights.map((text, idx) => (
                    <div key={idx} className="u273-ac">
                      {text}
                    </div>
                  ))}
                </>
              ) : null}
            </div>
          ) : null}
        </div>

        {item && (item.fullPageHref || extraActions) ? (
          <div className="u273-ft">
            {extraActions}
            {item.fullPageHref ? (
              <Link href={item.fullPageHref} className="u273-link" onClick={onClose}>
                {item.fullPageLabel ?? "Mở trang đầy đủ"}
              </Link>
            ) : null}
          </div>
        ) : null}
      </aside>
    </div>
  )
}
