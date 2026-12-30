// Lucian UX/UI Prompt #092 · MIT License (c) 2026 Seokwoooo · https://lucianlabs.dev/uxui-prompt/#092
"use client"

import "./lucian-092.css"

export interface LucianFilterLoosenOption {
  id: string
  filterLabel: string
  resultHint: string
  onLoosen: () => void
}

export interface LucianEmptySearchProps {
  title: string
  subtitle: string
  suggestions?: LucianFilterLoosenOption[]
  quickActions?: Array<{ label: string; onClick: () => void }>
  className?: string
}

export function LucianEmptySearch({
  title,
  subtitle,
  suggestions = [],
  quickActions = [],
  className = "",
}: LucianEmptySearchProps) {
  return (
    <div className={`ux u092 ${className}`.trim()} role="status">
      <div className="u092-none">
        <div className="u092-art" aria-hidden="true">
          <svg viewBox="0 0 150 92">
            <path className="u092-shelf" d="M8 30h134M8 56h134M8 82h134" />
            <g className="u092-lens">
              <circle cx="34" cy="38" r="20" />
              <path className="gl" d="M24 30a12 12 0 0 1 8-5" />
              <path d="M48 52l14 14" />
            </g>
          </svg>
        </div>
        <p className="u092-nt">{title}</p>
        <p className="u092-ns">{subtitle}</p>

        {suggestions.length > 0 ? (
          <div className="u092-sgs">
            {suggestions.map((opt, index) => (
              <button
                key={opt.id}
                type="button"
                className="u092-sg"
                style={{ "--i": index } as React.CSSProperties}
                aria-label={`Bỏ bộ lọc ${opt.filterLabel} để ${opt.resultHint}`}
                onClick={opt.onLoosen}
              >
                <s>{opt.filterLabel}</s>
                <span>
                  <b>{opt.resultHint}</b>
                </span>
                <svg viewBox="0 0 15 15" aria-hidden="true">
                  <path d="M3 7.5h9M8.5 4l3.5 3.5L8.5 11" />
                </svg>
              </button>
            ))}
          </div>
        ) : quickActions.length > 0 ? (
          <div className="u092-sgs pop">
            {quickActions.map((act, index) => (
              <button
                key={act.label}
                type="button"
                className="u092-sg"
                style={{ "--i": index } as React.CSSProperties}
                onClick={act.onClick}
              >
                {act.label}
              </button>
            ))}
          </div>
        ) : null}
      </div>
    </div>
  )
}
