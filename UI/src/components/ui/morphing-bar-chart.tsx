// Lucian UX/UI Prompt #095 · MIT License (c) 2026 Seokwoooo · https://lucianlabs.dev/uxui-prompt/#095
"use client"

import { useEffect, useRef } from "react"
import "./morphing-bar-chart.css"

export interface MorphingBarDataset {
  key: string
  shortLabel: string
  title: string
  periodLabel: string
  changeRatio: number
  labels: string[]
  fullLabels: string[]
  values: number[]
}

interface MorphingBarChartProps {
  datasets: MorphingBarDataset[]
  unitSuffix?: string
  ariaLabel?: string
  className?: string
}

const viNf = new Intl.NumberFormat("vi-VN")

export function MorphingBarChart({
  datasets,
  unitSuffix = "",
  ariaLabel = "Biểu đồ cột xu hướng báo cáo",
  className = "",
}: MorphingBarChartProps) {
  const rootRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const root = rootRef.current
    if (!root || datasets.length === 0) return

    const lab = root.querySelector<HTMLElement>(".u095-lab")
    const big = root.querySelector<HTMLElement>(".u095-v b")
    const dl = root.querySelector<HTMLElement>(".u095-dl")
    const segWrap = root.querySelector<HTMLElement>(".u095-seg")
    const segs = Array.from(root.querySelectorAll<HTMLButtonElement>(".u095-seg button"))
    const grid = root.querySelector<HTMLElement>(".u095-grid")
    const bars = root.querySelector<HTMLElement>(".u095-bars")
    const avg = root.querySelector<HTMLElement>(".u095-avg")
    const tip = root.querySelector<HTMLElement>(".u095-tip")
    const ch = root.querySelector<HTMLElement>(".u095-ch")

    if (!lab || !big || !dl || !segWrap || !grid || !bars || !avg || !tip || !ch) return

    const rm = window.matchMedia("(prefers-reduced-motion: reduce)").matches
    const maxSlots = Math.max(12, ...datasets.map((d) => d.values.length))

    bars.innerHTML = ""
    grid.innerHTML = ""

    const B: HTMLButtonElement[] = []
    for (let i = 0; i < maxSlots; i++) {
      const b = document.createElement("button")
      b.type = "button"
      b.className = "u095-b off"
      b.tabIndex = -1
      b.innerHTML = "<i></i><em></em>"
      bars.appendChild(b)
      B.push(b)
    }

    const G = [0, 1, 2, 3].map((k) => {
      const g = document.createElement("div")
      g.className = "u095-gl"
      g.style.bottom = `${((k / 3) * 100).toFixed(3)}%`
      g.innerHTML = "<span></span>"
      grid.appendChild(g)
      return g
    })

    let set = 0
    let act = -1
    let pin = -1
    let shown = 0
    let tw = 0
    let raf1 = 0
    let raf2 = 0

    const fmt = (v: number) => `${viNf.format(Math.round(v))}${unitSuffix}`
    const axis = (v: number) => {
      if (!v) return "0"
      if (v >= 1000) return `${+(v / 1000).toFixed(1)}K`
      return String(Math.round(v))
    }
    const nice = (m: number) => {
      const safe = Math.max(3, m)
      const p = Math.pow(10, Math.floor(Math.log10(safe / 3)))
      const s =
        [1, 2, 2.5, 5, 10]
          .map((k) => k * p)
          .find((k) => k * 3 >= safe) ?? 10 * p
      return s * 3
    }

    const roll = (to: number) => {
      window.cancelAnimationFrame(tw)
      const from = shown
      const t0 = performance.now()
      const dur = rm ? 1 : 420
      const step = (n: number) => {
        if (!root.isConnected) return
        const k = Math.min(1, (n - t0) / dur)
        const e = 1 - Math.pow(1 - k, 3)
        shown = from + (to - from) * e
        big.textContent = fmt(shown)
        if (k < 1) tw = window.requestAnimationFrame(step)
      }
      step(t0)
    }

    const pct = (a: number, b: number) => {
      if (!b) return a > 0 ? "+100%" : "0%"
      const r = (a - b) / b
      return `${r >= 0 ? "+" : "−"}${Math.abs(Math.round(r * 100))}%`
    }

    const header = () => {
      const d = datasets[set]
      if (!d) return
      const idx = act >= 0 ? act : pin
      if (idx >= 0 && idx < d.values.length) {
        lab.textContent = d.fullLabels[idx] ?? d.labels[idx] ?? ""
        roll(d.values[idx])
        dl.textContent = idx ? `${pct(d.values[idx], d.values[idx - 1])} so với trước` : ""
        dl.classList.toggle("dn", idx > 0 && d.values[idx] < d.values[idx - 1])
      } else {
        const sum = d.values.reduce((a, b) => a + b, 0)
        lab.textContent = d.title
        roll(sum)
        dl.textContent = `${d.changeRatio >= 0 ? "+" : "−"}${Math.abs(Math.round(d.changeRatio * 100))}% ${d.periodLabel}`
        dl.classList.toggle("dn", d.changeRatio < 0)
      }
    }

    const draw = (k: number, first = false) => {
      set = k
      act = -1
      pin = -1
      const d = datasets[k]
      if (!d) return
      const n = d.values.length
      const maxVal = n > 0 ? Math.max(...d.values, 1) : 3
      const max = nice(maxVal)
      const mean = n > 0 ? d.values.reduce((a, b) => a + b, 0) / n : 0

      segs.forEach((s, j) => s.setAttribute("aria-pressed", String(j === k)))
      segWrap.style.setProperty("--k", String(k))

      B.forEach((b, j) => {
        const on = j < n
        b.classList.toggle("off", !on)
        b.classList.remove("on", "pin")
        b.classList.toggle("last", j === n - 1)
        b.style.setProperty("--d", String(j))
        b.style.setProperty("--pad", n > 8 ? "2.5px" : "5px")
        if (on) {
          const em = b.querySelector("em")
          if (em) em.textContent = d.labels[j] ?? ""
          b.setAttribute("aria-label", `${d.fullLabels[j] ?? d.labels[j]} ${fmt(d.values[j])}`)
          b.style.setProperty("--h", first ? "0" : (d.values[j] / max).toFixed(3))
        } else {
          b.style.setProperty("--h", "0")
        }
        b.tabIndex = on && j === n - 1 ? 0 : -1
      })

      if (first) {
        raf1 = window.requestAnimationFrame(() => {
          raf2 = window.requestAnimationFrame(() => {
            B.forEach((b, j) => {
              if (j < n) b.style.setProperty("--h", (d.values[j] / max).toFixed(3))
            })
          })
        })
      }

      G.forEach((g, j) => {
        const sp = g.firstChild as HTMLElement | null
        if (!sp) return
        sp.textContent = axis((max * j) / 3)
        sp.style.opacity = Math.abs(j / 3 - mean / max) < 0.07 ? "0" : "1"
      })

      avg.style.setProperty("--a", (mean / max).toFixed(3))
      const avgSpan = avg.firstChild as HTMLElement | null
      if (avgSpan) avgSpan.textContent = "TB"
      root.classList.remove("has")
      header()
    }

    const show = (j: number) => {
      act = j
      B.forEach((b, k) => b.classList.toggle("on", k === j || (j < 0 && k === pin)))
      const idx = j >= 0 ? j : pin
      root.classList.toggle("has", idx >= 0)
      if (idx >= 0) {
        const d = datasets[set]
        const b = B[idx]
        if (d && b && idx < d.values.length) {
          const tipSpan = tip.firstChild as HTMLElement | null
          if (tipSpan) tipSpan.textContent = fmt(d.values[idx])
          const sm = tip.querySelector("small")
          if (sm) {
            sm.textContent = idx ? pct(d.values[idx], d.values[idx - 1]) : ""
            sm.classList.toggle("dn", idx > 0 && d.values[idx] < d.values[idx - 1])
          }
          const cw = ch.clientWidth
          const tw2 = tip.offsetWidth
          const cx = b.offsetLeft + b.offsetWidth / 2
          const hh = parseFloat(b.style.getPropertyValue("--h") || "0") * (ch.clientHeight - 26)
          tip.style.setProperty("--tx", `${Math.max(0, Math.min(cw - tw2, cx - tw2 / 2)).toFixed(1)}px`)
          tip.style.setProperty("--ty", `${Math.max(-6, ch.clientHeight - 26 - hh - 36).toFixed(1)}px`)
        }
      }
      header()
    }

    const idxAt = (x: number) => {
      const n = datasets[set]?.values.length ?? 0
      let best = 0
      for (let j = 0; j < n; j++) {
        const r = B[j].getBoundingClientRect()
        if (x >= r.left) best = j
      }
      return best
    }

    const onPointerMove = (e: PointerEvent) => show(idxAt(e.clientX))
    const onPointerDown = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") {
        bars.setPointerCapture(e.pointerId)
        show(idxAt(e.clientX))
      }
    }
    const onPointerLeave = () => show(-1)
    const onClick = (e: MouseEvent) => {
      const b = (e.target as HTMLElement | null)?.closest<HTMLButtonElement>(".u095-b")
      if (!b) return
      const j = B.indexOf(b)
      if (j < 0) return
      pin = pin === j ? -1 : j
      B.forEach((x, k) => x.classList.toggle("pin", k === pin))
      show(j)
    }
    const onKeyDown = (e: KeyboardEvent) => {
      const n = datasets[set]?.values.length ?? 0
      if (!n) return
      const j = B.indexOf(document.activeElement as HTMLButtonElement)
      let to: number | null = null
      if (e.key === "ArrowRight") to = j + 1
      else if (e.key === "ArrowLeft") to = j - 1
      else if (e.key === "Home") to = 0
      else if (e.key === "End") to = n - 1
      if (to === null) return
      e.preventDefault()
      to = Math.max(0, Math.min(n - 1, to))
      B.forEach((b, k) => {
        b.tabIndex = k === to ? 0 : -1
      })
      B[to].focus()
      show(to)
    }
    const onFocusIn = (e: FocusEvent) => {
      const j = B.indexOf(e.target as HTMLButtonElement)
      if (j >= 0) show(j)
    }
    const onFocusOut = (e: FocusEvent) => {
      if (!bars.contains(e.relatedTarget as Node | null)) show(-1)
    }

    bars.addEventListener("pointermove", onPointerMove)
    bars.addEventListener("pointerdown", onPointerDown)
    bars.addEventListener("pointerleave", onPointerLeave)
    bars.addEventListener("click", onClick)
    bars.addEventListener("keydown", onKeyDown)
    bars.addEventListener("focusin", onFocusIn)
    bars.addEventListener("focusout", onFocusOut)

    const segHandlers = segs.map((s, k) => {
      const fn = () => {
        if (k !== set) draw(k)
      }
      s.addEventListener("click", fn)
      return { s, fn }
    })

    draw(0, !rm)

    return () => {
      window.cancelAnimationFrame(tw)
      window.cancelAnimationFrame(raf1)
      window.cancelAnimationFrame(raf2)
      bars.removeEventListener("pointermove", onPointerMove)
      bars.removeEventListener("pointerdown", onPointerDown)
      bars.removeEventListener("pointerleave", onPointerLeave)
      bars.removeEventListener("click", onClick)
      bars.removeEventListener("keydown", onKeyDown)
      bars.removeEventListener("focusin", onFocusIn)
      bars.removeEventListener("focusout", onFocusOut)
      segHandlers.forEach(({ s, fn }) => s.removeEventListener("click", fn))
    }
  }, [datasets, unitSuffix])

  return (
    <div ref={rootRef} className={`ux u095 ${className}`.trim()}>
      <div className="u095-h">
        <div>
          <div className="u095-top">
            <small className="u095-lab">{datasets[0]?.title ?? "Xu hướng"}</small>
            <span className="u095-dl" />
          </div>
          <div className="u095-v">
            <b>0</b>
          </div>
        </div>
        <div className="u095-seg" role="group" aria-label="Chu kỳ biểu đồ">
          {datasets.map((d, idx) => (
            <button key={d.key} type="button" aria-pressed={idx === 0}>
              {d.shortLabel}
            </button>
          ))}
        </div>
      </div>
      <div className="u095-ch">
        <div className="u095-grid" aria-hidden="true" />
        <div className="u095-bars" role="group" aria-label={ariaLabel} />
        <div className="u095-avg" aria-hidden="true">
          <span />
        </div>
        <div className="u095-tip" aria-hidden="true">
          <span />
          <small />
        </div>
      </div>
    </div>
  )
}
