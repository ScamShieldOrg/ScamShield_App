// Lucian UX/UI Prompt #097 · MIT License (c) 2026 Seokwoooo · https://lucianlabs.dev/uxui-prompt/#097
"use client"

import { useEffect, useRef } from "react"
import "./resplitting-donut-chart.css"

export interface ResplittingDonutItem {
  label: string
  value: number
  color: string
}

interface ResplittingDonutChartProps {
  eyebrow: string
  title: string
  items: ResplittingDonutItem[]
  totalLabel?: string
  subLabel?: string
  unitLabel?: string
  className?: string
}

const viNf = new Intl.NumberFormat("vi-VN")

export function ResplittingDonutChart({
  eyebrow,
  title,
  items,
  totalLabel = "Tổng báo cáo",
  subLabel = "Nhấn danh mục để lọc",
  unitLabel = "",
  className = "",
}: ResplittingDonutChartProps) {
  const rootRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const root = rootRef.current
    if (!root || items.length === 0) return

    const svg = root.querySelector("svg")
    const center = root.querySelector<HTMLElement>(".u097-c")
    const cs = center?.querySelector("small")
    const cb = center?.querySelector("b")
    const cp = center?.querySelector("span")
    const lg = root.querySelector<HTMLElement>(".u097-lg")

    if (!svg || !center || !cs || !cb || !cp || !lg) return

    const rm = window.matchMedia("(prefers-reduced-motion: reduce)").matches

    // Clean any previously appended slices/legend items (StrictMode safety)
    svg.querySelectorAll(".u097-sg").forEach((n) => n.remove())
    lg.innerHTML = ""

    const R = 80
    const C = 2 * Math.PI * R
    const GAP = 3

    const on = items.map(() => true)
    let fr = items.map(() => 0)
    let act = -1
    let tw = 0
    let rollRaf = 0
    let shownTotal = 0
    let cnt = 0

    const formatVal = (v: number) => `${viNf.format(Math.round(v))}${unitLabel}`
    const total = () => items.reduce((s, d, i) => s + (on[i] ? d.value : 0), 0)
    const grandTotal = items.reduce((s, d) => s + d.value, 0)

    const segs = items.map((d, i) => {
      const c = document.createElementNS("http://www.w3.org/2000/svg", "circle")
      c.setAttribute("class", "u097-sg")
      c.setAttribute("cx", "108")
      c.setAttribute("cy", "108")
      c.setAttribute("r", String(R))
      c.style.stroke = d.color
      c.addEventListener("pointerenter", () => focus(i))
      c.addEventListener("click", () => toggle(i))
      svg.appendChild(c)
      return c
    })

    const legendBtns = items.map((d, i) => {
      const b = document.createElement("button")
      b.type = "button"
      b.className = "u097-it"
      b.style.setProperty("--c", d.color)
      b.setAttribute("aria-pressed", "true")
      b.innerHTML = '<i aria-hidden="true"></i><span></span><small></small>'
      const sp = b.querySelector("span")
      const sm = b.querySelector("small")
      if (sp) sp.textContent = d.label
      if (sm) sm.textContent = viNf.format(Math.round(d.value))
      b.setAttribute("aria-label", `${d.label} ${formatVal(d.value)}, đang bật`)
      b.addEventListener("pointerenter", () => focus(i))
      b.addEventListener("focus", () => focus(i))
      b.addEventListener("click", () => toggle(i))
      lg.appendChild(b)
      return b
    })

    const onSvgLeave = () => focus(-1)
    const onLgLeave = () => {
      if (!lg.contains(document.activeElement)) focus(-1)
    }
    const onLgFocusOut = (e: FocusEvent) => {
      if (!lg.contains(e.relatedTarget as Node | null)) focus(-1)
    }

    svg.addEventListener("pointerleave", onSvgLeave)
    lg.addEventListener("pointerleave", onLgLeave)
    lg.addEventListener("focusout", onLgFocusOut)

    const paint = () => {
      let acc = 0
      segs.forEach((c, i) => {
        const len = fr[i] * C
        const vis = Math.max(0, len - GAP)
        c.setAttribute("stroke-dasharray", `${vis.toFixed(2)} ${C.toFixed(2)}`)
        c.setAttribute("stroke-dashoffset", (-acc - GAP / 2).toFixed(2))
        const mid = ((acc + len / 2) / C) * Math.PI * 2
        c.style.transform =
          i === act && on[i]
            ? `translate(${(Math.cos(mid) * 7).toFixed(2)}px,${(Math.sin(mid) * 7).toFixed(2)}px)`
            : ""
        acc += len
      })
    }

    const morph = (stagger: boolean) => {
      window.cancelAnimationFrame(tw)
      const t = total() || 1
      const to = items.map((d, i) => (on[i] ? d.value / t : 0))
      const from = fr.slice()
      const t0 = performance.now()
      const dur = rm ? 1 : stagger ? 1100 : 600
      const step = (n: number) => {
        if (!root.isConnected) return
        const k = Math.min(1, (n - t0) / dur)
        fr = from.map((v, i) => {
          const kk = stagger ? Math.max(0, Math.min(1, (k - i * 0.1) / 0.6)) : k
          const e = kk < 0.5 ? 4 * kk * kk * kk : 1 - Math.pow(-2 * kk + 2, 3) / 2
          return v + (to[i] - v) * e
        })
        paint()
        if (k < 1) tw = window.requestAnimationFrame(step)
      }
      step(t0)
    }

    const rollTotal = (to: number) => {
      window.cancelAnimationFrame(rollRaf)
      const from = shownTotal
      const t0 = performance.now()
      const dur = rm ? 1 : 600
      const my = ++cnt
      const step = (n: number) => {
        if (!root.isConnected || my !== cnt || act >= 0) return
        const k = Math.min(1, (n - t0) / dur)
        const e = 1 - Math.pow(1 - k, 3)
        shownTotal = from + (to - from) * e
        cb.textContent = formatVal(shownTotal)
        if (k < 1) rollRaf = window.requestAnimationFrame(step)
      }
      step(t0)
    }

    const label = () => {
      center.classList.remove("sw")
      void center.offsetWidth
      center.classList.add("sw")
      const curTotal = total()
      if (act >= 0 && on[act]) {
        cs.textContent = items[act].label
        cb.textContent = formatVal(items[act].value)
        cp.textContent = curTotal
          ? `${Math.round((items[act].value / curTotal) * 100)}% tổng số`
          : "0%"
      } else {
        const n = on.filter(Boolean).length
        cs.textContent = n === items.length ? totalLabel : `Đang chọn ${n}`
        cb.textContent = formatVal(shownTotal)
        cp.textContent =
          n === items.length ? subLabel : `trên tổng ${formatVal(grandTotal)}`
        rollTotal(curTotal)
      }
    }

    const focus = (i: number) => {
      if (i === act) return
      act = i
      root.classList.toggle("has", i >= 0 && on[i])
      segs.forEach((c, k) => c.classList.toggle("on", k === i && on[k]))
      legendBtns.forEach((b, k) => b.classList.toggle("on", k === i))
      paint()
      label()
    }

    const toggle = (i: number) => {
      if (on[i] && on.filter(Boolean).length === 1) {
        legendBtns[i].animate(
          [
            { transform: "translateX(0)" },
            { transform: "translateX(-5px)" },
            { transform: "translateX(4px)" },
            { transform: "none" },
          ],
          { duration: 300 }
        )
        return
      }
      on[i] = !on[i]
      legendBtns[i].setAttribute("aria-pressed", String(on[i]))
      legendBtns[i].setAttribute(
        "aria-label",
        `${items[i].label} ${formatVal(items[i].value)}, ${on[i] ? "đang bật" : "đã ẩn"}`
      )
      morph(false)
      act = -2
      focus(on[i] ? i : -1)
    }

    shownTotal = 0
    label()
    morph(!rm)

    return () => {
      window.cancelAnimationFrame(tw)
      window.cancelAnimationFrame(rollRaf)
      svg.removeEventListener("pointerleave", onSvgLeave)
      lg.removeEventListener("pointerleave", onLgLeave)
      lg.removeEventListener("focusout", onLgFocusOut)
    }
  }, [items, totalLabel, subLabel, unitLabel])

  return (
    <div ref={rootRef} className={`ux u097 ${className}`.trim()}>
      <div className="u097-h">
        <small>{eyebrow}</small>
        <b>{title}</b>
      </div>
      <div className="u097-dn">
        <svg viewBox="0 0 216 216" aria-hidden="true">
          <circle className="u097-trk" cx="108" cy="108" r="80" />
        </svg>
        <div className="u097-c" aria-live="polite">
          <small />
          <b />
          <span />
        </div>
      </div>
      <div className="u097-lg" role="group" aria-label="Danh mục phân bố" />
    </div>
  )
}
