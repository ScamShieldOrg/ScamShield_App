// Lucian UX/UI Prompt #299 · MIT License (c) 2026 Seokwoooo · https://lucianlabs.dev/uxui-prompt/#299
"use client"

import { useState } from "react"
import Link from "next/link"
import "./lucian-299.css"

export interface LucianUsageMeterRow {
  id: string
  label: string
  current: number
  limit: number
  unit?: string
  projected?: number
  overrunNote?: string
  warnThreshold?: number
}

interface LucianUsageMeterProps {
  title: string
  subtitle?: string
  rows: LucianUsageMeterRow[]
  warningText?: string
  actionHref?: string
  actionLabel?: string
  showForecastToggle?: boolean
  className?: string
}

const viNf = new Intl.NumberFormat("vi-VN")

function formatMetric(value: number, unit?: string) {
  const formatted = viNf.format(Math.round(value))
  return unit ? `${formatted} ${unit}` : formatted
}

export function LucianUsageMeter({
  title,
  subtitle,
  rows,
  warningText = "Bạn sắp chạm ngưỡng hạn mức · nâng hạng uy tín để tăng thêm lượt",
  actionHref,
  actionLabel,
  showForecastToggle = true,
  className = "",
}: LucianUsageMeterProps) {
  const [forecastOn, setForecastOn] = useState(false)

  const hasWarning = rows.some((row) => {
    const max = Math.max(1, row.limit)
    const ratio = row.current / max
    const threshold = row.warnThreshold ?? 0.8
    return ratio >= threshold
  })

  return (
    <div
      className={`ux u299${hasWarning ? " is-warn" : ""}${forecastOn ? " is-fc" : ""} ${className}`.trim()}
    >
      <div className="u299-wn" role="status">
        <i aria-hidden="true">!</i>
        <span>{warningText}</span>
      </div>

      <div className="u299-hd">
        <div>
          <b>{title}</b>
          {subtitle ? <small>{subtitle}</small> : null}
        </div>
        {showForecastToggle ? (
          <button
            type="button"
            className="u299-fc"
            role="switch"
            aria-checked={forecastOn}
            onClick={() => setForecastOn((prev) => !prev)}
          >
            Dự báo
            <i aria-hidden="true" />
          </button>
        ) : null}
      </div>

      <div className="u299-ls">
        {rows.map((row) => {
          const max = Math.max(1, row.limit)
          const pct = Math.max(0, Math.min(1, row.current / max))
          const threshold = row.warnThreshold ?? 0.8
          const isMax = pct >= 1
          const isHi = pct >= threshold && pct < 1
          const projected = row.projected ?? Math.min(max * 1.12, row.current * 1.18)
          const projPct = Math.max(pct, Math.min(1, projected / max))
          const willOver = projected > max

          return (
            <div key={row.id} className="u299-rw">
              <div className="u299-tp">
                <span className="u299-nm">{row.label}</span>
                <span>
                  <b>{formatMetric(row.current, row.unit)}</b> /{" "}
                  <i style={{ fontStyle: "normal" }}>
                    {formatMetric(row.limit, row.unit)}
                  </i>
                </span>
              </div>
              <div
                className="u299-tr"
                role="progressbar"
                aria-label={row.label}
                aria-valuemin={0}
                aria-valuemax={row.limit}
                aria-valuenow={Math.round(row.current)}
              >
                <span
                  className={`u299-fl${isMax ? " is-max" : isHi ? " is-hi" : ""}`}
                  style={{ width: `${(pct * 100).toFixed(2)}%` }}
                />
                <span
                  className="u299-fx"
                  style={
                    {
                      left: `${(pct * 100).toFixed(2)}%`,
                      width: `${Math.max(0, (projPct - pct) * 100).toFixed(2)}%`,
                      "--c": willOver ? "#E11D48" : "var(--ux-accent)",
                    } as React.CSSProperties
                  }
                />
                <span className="u299-lm" aria-hidden="true" />
                <span
                  className="u299-tt"
                  style={{
                    left: `${Math.max(12, Math.min(88, pct * 100)).toFixed(1)}%`,
                  }}
                >
                  {formatMetric(row.current, row.unit)} ({Math.round(pct * 100)}%)
                </span>
              </div>
              <em
                className={`u299-ov${willOver ? " is-on" : ""}`}
                style={{ fontStyle: "normal" }}
              >
                {willOver
                  ? row.overrunNote ?? "Dự kiến chạm ngưỡng sớm nếu duy trì tốc độ này"
                  : ""}
              </em>
            </div>
          )
        })}
      </div>

      {hasWarning && actionHref && actionLabel ? (
        <Link href={actionHref} className="u299-up">
          {actionLabel}
        </Link>
      ) : null}
    </div>
  )
}
