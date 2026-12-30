// Lucian UX/UI Prompt #098 · MIT License (c) 2026 Seokwoooo · https://lucianlabs.dev/uxui-prompt/#098
"use client"

import { useEffect, useId, useRef } from "react"
import "./lucian-098.css"

export interface LucianRollingMetricItem {
  name: string
  title: string
  value: number
  base: number
  vol?: number
  tail?: string
  head?: string
  decimals?: number
}

interface LucianRollingMetricProps {
  metrics: LucianRollingMetricItem[]
  comparisonLabel?: string
  livePulse?: boolean
  className?: string
}

const viNf = new Intl.NumberFormat("vi-VN")

function buildSeededSeries(seed: number, target: number, vol: number, n: number): number[] {
  let s = seed
  const out: number[] = []
  let v = Math.max(0, target - vol * 2.5)
  for (let i = 0; i < n - 1; i++) {
    s = (s * 9301 + 49297) % 233280
    const delta = (s / 233280 - 0.45) * vol
    v = Math.max(0, v + delta + (target - v) * 0.14)
    out.push(v)
  }
  out.push(target)
  return out
}

export function LucianRollingMetric({
  metrics,
  comparisonLabel = "so với kỳ trước",
  livePulse = true,
  className = "",
}: LucianRollingMetricProps) {
  const rootRef = useRef<HTMLDivElement>(null)
  const rawId = useId()
  const gradId = `u098-gd-${rawId.replace(/:/g, "")}`

  useEffect(() => {
    const root = rootRef.current
    if (!root || metrics.length === 0) return

    const num = root.querySelector<HTMLElement>(".u098-num")
    const tt = root.querySelector<HTMLElement>(".u098-tt")
    const pp = root.querySelector<HTMLButtonElement>(".u098-pp")
    const bd = root.querySelector<HTMLElement>(".u098-bd")
    const bdv = bd?.querySelector("b")
    const g = root.querySelector<SVGGElement>(".u098-g")
    const ln = root.querySelector<SVGPathElement>(".u098-ln")
    const ar = root.querySelector<SVGPathElement>(".u098-ar")
    const hd = root.querySelector<SVGCircleElement>(".u098-hd")
    const tabs = root.querySelector<HTMLElement>(".u098-tabs")

    if (!num || !tt || !pp || !bd || !bdv || !g || !ln || !ar || !hd || !tabs) return

    const rm = window.matchMedia("(prefers-reduced-motion: reduce)").matches
    const PLAY = '<path d="M3.5 2.2v9.6L11.6 7z"/>'
    const PAUSE =
      '<rect x="3" y="2.5" width="3" height="9" rx="1"/><rect x="8" y="2.5" width="3" height="9" rx="1"/>'

    const N = 24
    const W = 340
    const H = 112
    const STEP = (W - 16) / (N - 1)

    const M = metrics.slice(0, 3).map((m, idx) => {
      const vol = m.vol ?? Math.max(1, Math.round(m.value * 0.02))
      return {
        ...m,
        vol,
        v: buildSeededSeries(idx * 7 + 3, m.value, vol, N),
        fmt: (v: number) =>
          m.decimals && m.decimals > 0
            ? v.toFixed(m.decimals)
            : viNf.format(Math.max(0, Math.round(v))),
      }
    })

    let k = 0
    let ys: number[] = []
    let paused = !livePulse
    let seen = true
    let timer = 0
    let busy = false
    let tw = 0
    let shiftRaf = 0
    let shown = ""

    tabs.innerHTML = ""
    const tb = M.map((m, i) => {
      const b = document.createElement("button")
      b.type = "button"
      b.className = "u098-tb"
      b.setAttribute("aria-pressed", String(i === 0))
      b.innerHTML = "<small></small><b></b><em></em>"
      const sm = b.querySelector("small")
      if (sm) sm.textContent = m.name
      b.addEventListener("click", () => {
        if (i !== k) pick(i)
      })
      tabs.appendChild(b)
      return b
    })

    const last = (m: (typeof M)[number]) => m.v[m.v.length - 1]
    const text = (m: (typeof M)[number]) => `${m.head ?? ""}${m.fmt(last(m))}${m.tail ?? ""}`

    const digits = (str: string, fresh = false) => {
      let cols = num.querySelectorAll<HTMLElement>(".u098-col")
      const same = !fresh && shown.replace(/\d/g, "0") === str.replace(/\d/g, "0")
      if (!same) {
        num.innerHTML = ""
        str.split("").forEach((ch, i) => {
          const s = document.createElement("span")
          if (/\d/.test(ch)) {
            s.className = "u098-col"
            s.style.setProperty("--d", "0")
            s.style.setProperty("--i", String(i))
            s.innerHTML =
              "<span>0</span><span>1</span><span>2</span><span>3</span><span>4</span><span>5</span><span>6</span><span>7</span><span>8</span><span>9</span>"
          } else {
            s.className = `u098-sym${ch === "M" || ch === "%" || ch === "/" ? " sm" : ""}`
            s.textContent = ch
          }
          num.appendChild(s)
        })
        void num.offsetWidth
        cols = num.querySelectorAll<HTMLElement>(".u098-col")
      }
      let j = 0
      str.split("").forEach((ch) => {
        if (/\d/.test(ch) && cols[j]) {
          cols[j++].style.setProperty("--d", ch)
        }
      })
      shown = str
      num.setAttribute("aria-label", `${M[k].title} ${str}`)
    }

    const domain = (v: number[]): [number, number] => {
      const mn = Math.min(...v)
      const mx = Math.max(...v)
      const p = (mx - mn) * 0.35 || 1
      return [mn - p, mx + p]
    }

    let dom = domain(M[0].v)
    const Y = (v: number) => 8 + (1 - (v - dom[0]) / (dom[1] - dom[0])) * (H - 16)
    const path = (y: number[]) =>
      y.map((v, i) => `${i ? "L" : "M"}${(i * STEP).toFixed(1)} ${v.toFixed(1)}`).join("")

    const paint = (y: number[]) => {
      const p = path(y)
      const n = y.length - 1
      ln.setAttribute("d", p)
      ar.setAttribute("d", `${p}L${(n * STEP).toFixed(1)} ${H + 4}L0 ${H + 4}Z`)
      hd.setAttribute("cx", (n * STEP).toFixed(1))
      hd.setAttribute("cy", y[n].toFixed(1))
    }

    const badge = (m: (typeof M)[number]) => {
      const denom = m.base || 1
      const r = (last(m) - m.base) / denom
      const up = r >= 0
      bd.classList.toggle("dn", !up)
      bd.style.setProperty("--c", up ? "var(--ux-mint)" : "var(--ux-danger)")
      bdv.textContent = `${Math.abs(r * 100).toFixed(1)}%`
      tb.forEach((b, i) => {
        const mm = M[i]
        const rr = (last(mm) - mm.base) / (mm.base || 1)
        const bEl = b.querySelector("b")
        const em = b.querySelector("em")
        if (bEl) bEl.textContent = text(mm)
        if (em) {
          em.textContent = `${rr >= 0 ? "+" : "−"}${Math.abs(rr * 100).toFixed(1)}%`
          em.classList.toggle("dn", rr < 0)
        }
      })
    }

    const schedule = () => {
      window.clearTimeout(timer)
      if (!livePulse) return
      timer = window.setTimeout(tick, 3200)
    }

    const tick = () => {
      timer = 0
      if (!root.isConnected) return
      if (paused || !seen || busy) {
        schedule()
        return
      }
      const m = M[k]
      const prev = last(m)
      const mid = (dom[0] + dom[1]) / 2
      const nv = Math.max(
        dom[0] + (dom[1] - dom[0]) * 0.12,
        Math.min(
          dom[1] - (dom[1] - dom[0]) * 0.12,
          prev + (Math.random() - 0.5) * m.vol * 0.8 + (mid - prev) * 0.15
        )
      )
      m.v.push(nv)
      ys = ys.concat([Y(nv)])
      paint(ys)
      digits(text(m))
      badge(m)
      if (rm) {
        m.v.shift()
        ys.shift()
        paint(ys)
        schedule()
        return
      }
      busy = true
      const t0 = performance.now()
      const shift = (n: number) => {
        if (!root.isConnected) return
        const t = Math.min(1, (n - t0) / 700)
        const e = 1 - Math.pow(1 - t, 3)
        g.setAttribute("transform", `translate(${(-STEP * e).toFixed(2)} 0)`)
        if (t < 1) {
          shiftRaf = window.requestAnimationFrame(shift)
          return
        }
        m.v.shift()
        ys.shift()
        g.removeAttribute("transform")
        paint(ys)
        busy = false
      }
      shift(t0)
      schedule()
    }

    const pick = (i: number) => {
      k = i
      tb.forEach((b, j) => b.setAttribute("aria-pressed", String(j === i)))
      tt.textContent = M[i].title
      dom = domain(M[i].v)
      const to = M[i].v.map(Y)
      const from = ys.slice(0, to.length)
      const t0 = performance.now()
      window.cancelAnimationFrame(tw)
      const morph = (n: number) => {
        if (!root.isConnected) return
        const t = rm ? 1 : Math.min(1, (n - t0) / 600)
        const e = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2
        ys = from.map((y, j) => y + (to[j] - y) * e)
        paint(ys)
        if (t < 1) tw = window.requestAnimationFrame(morph)
      }
      morph(t0)
      digits(text(M[i]), true)
      badge(M[i])
      schedule()
    }

    const onPauseToggle = () => {
      paused = !paused
      root.classList.toggle("paused", paused)
      pp.setAttribute("aria-pressed", String(paused))
      pp.setAttribute(
        "aria-label",
        paused ? "Tiếp tục cập nhật trực tiếp" : "Tạm dừng cập nhật trực tiếp"
      )
      pp.innerHTML = `<svg viewBox="0 0 14 14" aria-hidden="true">${paused ? PLAY : PAUSE}</svg>`
    }

    pp.addEventListener("click", onPauseToggle)
    root.classList.toggle("paused", paused)
    pp.setAttribute("aria-pressed", String(paused))
    pp.innerHTML = `<svg viewBox="0 0 14 14" aria-hidden="true">${paused ? PLAY : PAUSE}</svg>`

    let io: IntersectionObserver | null = null
    if ("IntersectionObserver" in window) {
      io = new IntersectionObserver((es) => {
        if (!root.isConnected) {
          io?.disconnect()
          return
        }
        seen = es[0]?.isIntersecting ?? true
      })
      io.observe(root)
    }

    tt.textContent = M[0].title
    ys = M[0].v.map(Y)
    paint(ys)
    digits(text(M[0]), !rm)
    badge(M[0])
    schedule()

    return () => {
      window.clearTimeout(timer)
      window.cancelAnimationFrame(tw)
      window.cancelAnimationFrame(shiftRaf)
      pp.removeEventListener("click", onPauseToggle)
      io?.disconnect()
    }
  }, [metrics, livePulse])

  return (
    <div ref={rootRef} className={`ux u098 ${className}`.trim()}>
      <div className="u098-h">
        <span className="u098-live" aria-hidden="true" />
        <span className="u098-tt">{metrics[0]?.title ?? "Chỉ số trực tiếp"}</span>
        <button
          className="u098-pp"
          type="button"
          aria-pressed={!livePulse}
          aria-label="Tạm dừng cập nhật trực tiếp"
        />
      </div>
      <div className="u098-num" role="img" />
      <div className="u098-dl">
        <span className="u098-bd">
          <svg viewBox="0 0 10 10" aria-hidden="true">
            <path d="M5 1.5L9 7.5H1z" />
          </svg>
          <b />
        </span>
        <span>{comparisonLabel}</span>
      </div>
      <div className="u098-sp" aria-hidden="true">
        <svg viewBox="0 0 340 112" preserveAspectRatio="none">
          <defs>
            <linearGradient id={gradId} className="u098-gd" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopOpacity=".26" />
              <stop offset="1" stopOpacity="0" />
            </linearGradient>
          </defs>
          <g className="u098-g">
            <path className="u098-ar" fill={`url(#${gradId})`} />
            <path className="u098-ln" />
            <circle className="u098-hd" r="5" />
          </g>
        </svg>
      </div>
      <div className="u098-tabs" role="group" aria-label="Chọn chỉ số" />
    </div>
  )
}
