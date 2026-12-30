// Lucian UX/UI Prompt #061 · MIT License (c) 2026 Seokwoooo · https://lucianlabs.dev/uxui-prompt/#061
"use client"

import { useEffect, useRef, useState } from "react"
import { createPortal } from "react-dom"
import "./lucian-061.css"

interface LucianLightboxZoomProps {
  src: string
  alt: string
  caption?: string
  imageRef?: React.Ref<HTMLImageElement>
  onLoad?: () => void
  onError?: () => void
  className?: string
}

export function LucianLightboxZoom({
  src,
  alt,
  caption = "Nhấp đúp để phóng to 2× · Kéo xuống hoặc nhấn Esc để đóng",
  imageRef,
  onLoad,
  onError,
  className = "",
}: LucianLightboxZoomProps) {
  const [open, setOpen] = useState(false)
  const [ready, setReady] = useState(false)
  const [zoom, setZoom] = useState(1)
  const [offset, setOffset] = useState({ x: 0, y: 0 })
  const [dragDownY, setDragDownY] = useState(0)
  const [dragging, setDragging] = useState(false)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const closeBtnRef = useRef<HTMLButtonElement>(null)
  const viewRef = useRef<HTMLDivElement>(null)
  const gestureRef = useRef<{
    sx: number
    sy: number
    ox: number
    oy: number
    mode: "" | "wait" | "pan" | "down"
  } | null>(null)

  useEffect(() => {
    if (!open) return
    const raf = window.requestAnimationFrame(() => {
      setReady(true)
      closeBtnRef.current?.focus({ preventScroll: true })
    })
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault()
        e.stopPropagation()
        setOpen(false)
      }
    }
    window.addEventListener("keydown", onKeyDown, true)
    return () => {
      window.cancelAnimationFrame(raf)
      window.removeEventListener("keydown", onKeyDown, true)
    }
  }, [open])

  const handleClose = () => {
    setOpen(false)
    setReady(false)
    setZoom(1)
    setOffset({ x: 0, y: 0 })
    setDragDownY(0)
    triggerRef.current?.focus({ preventScroll: true })
  }

  const handleDoubleClick = () => {
    if (zoom > 1) {
      setZoom(1)
      setOffset({ x: 0, y: 0 })
    } else {
      setZoom(2)
    }
  }

  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    e.preventDefault()
    const next = Math.max(1, Math.min(3, zoom * (e.deltaY < 0 ? 1.12 : 0.89)))
    setZoom(next)
    if (next <= 1.02) {
      setZoom(1)
      setOffset({ x: 0, y: 0 })
    }
  }

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest("button")) return
    gestureRef.current = {
      sx: e.clientX,
      sy: e.clientY,
      ox: offset.x,
      oy: offset.y,
      mode: "wait",
    }
    e.currentTarget.setPointerCapture(e.pointerId)
    setDragging(true)
  }

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const g = gestureRef.current
    if (!g) return
    const dx = e.clientX - g.sx
    const dy = e.clientY - g.sy
    if (g.mode === "wait" && Math.hypot(dx, dy) > 6) {
      g.mode = zoom > 1 ? "pan" : "down"
    }
    if (g.mode === "pan") {
      setOffset({ x: g.ox + dx, y: g.oy + dy })
    } else if (g.mode === "down") {
      setDragDownY(Math.max(0, dy))
    }
  }

  const handlePointerUp = () => {
    const g = gestureRef.current
    gestureRef.current = null
    setDragging(false)
    if (!g) return
    if (g.mode === "down" && dragDownY > 110) {
      handleClose()
      return
    }
    setDragDownY(0)
  }

  const scrimOpacity = Math.max(0.2, 0.92 - dragDownY / 320)

  return (
    <div className={`ux u061 ${className}`.trim()}>
      <button
        ref={triggerRef}
        type="button"
        className={`u061-th${open ? " away" : ""}`}
        aria-label={`Phóng to ảnh ${alt}`}
        onClick={() => setOpen(true)}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img ref={imageRef} src={src} alt={alt} onLoad={onLoad} onError={onError} />
        <span className="u061-th-hint">Nhấn để phóng to</span>
      </button>

      {open && typeof document !== "undefined"
        ? createPortal(
            <div
              className={`ux u061-portal is-open${ready ? " is-ready" : ""}${zoom > 1 ? " is-zoom" : ""}`}
              style={{ "--so": scrimOpacity.toFixed(2) } as React.CSSProperties}
            >
              <div
                className="u061-scrim"
                aria-hidden="true"
                onClick={handleClose}
              />
              <div
                ref={viewRef}
                className="u061-view"
                role="dialog"
                aria-modal="true"
                aria-label={`Xem phóng to ${alt}`}
                onDoubleClick={handleDoubleClick}
                onWheel={handleWheel}
                onPointerDown={handlePointerDown}
                onPointerMove={handlePointerMove}
                onPointerUp={handlePointerUp}
                onPointerCancel={handlePointerUp}
                style={{
                  transform:
                    dragDownY > 0
                      ? `translateY(${dragDownY}px) scale(${1 - dragDownY / 1600})`
                      : undefined,
                }}
              >
                <div
                  className={`u061-img${dragging ? " now" : ""}`}
                  style={{
                    transform: `translate(${offset.x}px, ${offset.y}px) scale(${zoom.toFixed(2)})`,
                  }}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={src} alt={alt} />
                </div>
              </div>
              <div className="u061-ui">
                <span className="u061-zoom">{zoom.toFixed(1)}× phóng to</span>
                <button
                  ref={closeBtnRef}
                  className="u061-x"
                  type="button"
                  aria-label="Đóng xem phóng to"
                  onClick={handleClose}
                >
                  <svg viewBox="0 0 24 24" aria-hidden="true">
                    <path d="M6 6l12 12M18 6L6 18" />
                  </svg>
                </button>
                <div className="u061-cap" aria-live="polite">
                  <span>
                    <small>{caption}</small>
                    <b>{alt}</b>
                  </span>
                  <em>{Math.round(zoom * 100)}%</em>
                </div>
              </div>
            </div>,
            document.body
          )
        : null}
    </div>
  )
}
