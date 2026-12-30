// Lucian UX/UI Prompt #439 · MIT License (c) 2026 Seokwoooo · https://lucianlabs.dev/uxui-prompt/#439
"use client"

import "./lucian-439.css"

export interface LucianSkeletonCardProps {
  count?: number
  variant?: "metric" | "profile"
  statusText?: string
  className?: string
}

export function LucianSkeletonCard({
  count = 1,
  variant = "metric",
  statusText = "Đang tải dữ liệu…",
  className = "",
}: LucianSkeletonCardProps) {
  const cards = Array.from({ length: count }, (_, idx) => idx)

  return (
    <div
      className={
        variant === "metric"
          ? `grid gap-4 sm:grid-cols-2 xl:grid-cols-3 ${className}`.trim()
          : `space-y-4 ${className}`.trim()
      }
      role="status"
      aria-live="polite"
    >
      {cards.map((index) => (
        <div key={index} className="ux u439 is-loading">
          <article className="u439-c" aria-busy="true">
            <div className="u439-sk" aria-hidden="true">
              {variant === "metric" ? (
                <>
                  <i
                    className="u439-im"
                    style={{ "--d": "0s" } as React.CSSProperties}
                  />
                  <div
                    className="u439-tx"
                    style={{ "--d": ".12s" } as React.CSSProperties}
                  >
                    <i className="a" />
                    <i className="b" />
                    <i className="c" />
                  </div>
                  <div
                    className="u439-mt"
                    style={{ "--d": ".22s" } as React.CSSProperties}
                  >
                    <i />
                    <i />
                  </div>
                </>
              ) : (
                <>
                  <div
                    className="u439-tx"
                    style={{ "--d": "0s" } as React.CSSProperties}
                  >
                    <i className="a" />
                    <i className="b" />
                    <i className="c" />
                  </div>
                  <div
                    className="u439-mt"
                    style={{ "--d": ".14s" } as React.CSSProperties}
                  >
                    <i />
                    <i />
                  </div>
                </>
              )}
            </div>
          </article>
        </div>
      ))}
      <span className="u439-live">{statusText}</span>
    </div>
  )
}
