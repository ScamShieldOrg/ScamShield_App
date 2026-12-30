// Lucian UX/UI Prompt #061 · MIT License (c) 2026 Seokwoooo · https://lucianlabs.dev/uxui-prompt/#061
"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import { AnimatePresence, MotionConfig, motion } from "motion/react"
import {
  MagnifyingGlassMinus,
  MagnifyingGlassPlus,
  X,
} from "@phosphor-icons/react"
import { cn } from "@/lib/utils"

const EASE_OUT = [0.16, 1, 0.3, 1] as const

export interface LightboxZoomProps {
  src: string
  alt: string
  caption?: string
  imageRef?: React.Ref<HTMLImageElement>
  onLoad?: () => void
  onError?: () => void
  className?: string
}

export function LightboxZoom({
  src,
  alt,
  caption = "Nhấp đúp để phóng to 2× · Kéo xuống hoặc nhấn Esc để đóng",
  imageRef,
  onLoad,
  onError,
  className = "",
}: LightboxZoomProps) {
  const [open, setOpen] = useState(false)
  const [zoom, setZoom] = useState(1)
  const [offset, setOffset] = useState({ x: 0, y: 0 })
  const [dragDownY, setDragDownY] = useState(0)
  const [dragging, setDragging] = useState(false)
  const dialogRef = useRef<HTMLDialogElement>(null)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const closeBtnRef = useRef<HTMLButtonElement>(null)
  const gestureRef = useRef<{
    sx: number
    sy: number
    ox: number
    oy: number
    mode: "" | "wait" | "pan" | "down"
  } | null>(null)

  const handleClose = useCallback(() => {
    setOpen(false)
    setZoom(1)
    setOffset({ x: 0, y: 0 })
    setDragDownY(0)
    setDragging(false)
    triggerRef.current?.focus({ preventScroll: true })
  }, [])

  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog) return

    if (open) {
      if (!dialog.open) {
        dialog.showModal()
      }
      const raf = window.requestAnimationFrame(() => {
        closeBtnRef.current?.focus({ preventScroll: true })
      })
      return () => window.cancelAnimationFrame(raf)
    }

    if (dialog.open) {
      dialog.close()
    }
  }, [open])

  const adjustZoom = (nextZoom: number) => {
    const clamped = Math.max(1, Math.min(3, nextZoom))
    if (clamped <= 1.02) {
      setZoom(1)
      setOffset({ x: 0, y: 0 })
    } else {
      setZoom(clamped)
    }
  }

  const handleDoubleClick = () => {
    if (zoom > 1) {
      adjustZoom(1)
    } else {
      adjustZoom(2)
    }
  }

  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    e.preventDefault()
    adjustZoom(zoom * (e.deltaY < 0 ? 1.12 : 0.89))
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

  const scrimOpacity = Math.max(0.2, 0.88 - dragDownY / 320)

  return (
    <MotionConfig reducedMotion="user">
      <div className={cn("relative inline-block w-full", className)}>
        <button
          ref={triggerRef}
          type="button"
          aria-label={`Phóng to ảnh ${alt}`}
          onClick={() => setOpen(true)}
          className={cn(
            "group relative block w-full cursor-zoom-in overflow-hidden rounded-xl border border-black/10 bg-muted/30 transition-[opacity,transform] duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring dark:border-white/10",
            open && "opacity-30"
          )}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            ref={imageRef}
            src={src}
            alt={alt}
            onLoad={onLoad}
            onError={onError}
            className="block h-auto w-full object-contain transition-transform duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:scale-[1.01]"
          />
          <span className="pointer-events-none absolute right-2.5 bottom-2.5 inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-slate-950/75 px-3 py-1 text-xs font-medium text-white backdrop-blur-sm transition-opacity duration-150 group-hover:bg-slate-950/90">
            <MagnifyingGlassPlus size={14} weight="bold" aria-hidden="true" />
            <span>Nhấn để phóng to</span>
          </span>
        </button>

        <dialog
          ref={dialogRef}
          aria-label={`Xem phóng to ${alt}`}
          onCancel={(e) => {
            e.preventDefault()
            e.stopPropagation()
            handleClose()
          }}
          className="fixed inset-0 m-0 h-dvh max-h-none w-dvw max-w-none overflow-hidden border-0 bg-transparent p-0 text-white backdrop:bg-transparent"
        >
          <AnimatePresence>
            {open ? (
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.16, ease: EASE_OUT }}
                className="relative flex h-full w-full flex-col"
              >
                <div
                  aria-hidden="true"
                  onClick={handleClose}
                  style={{ opacity: scrimOpacity }}
                  className="fixed inset-0 bg-slate-950 backdrop-blur-sm transition-opacity duration-150"
                />

                <div className="pointer-events-none relative z-20 flex items-center justify-between gap-2 px-4 py-3 sm:px-6">
                  <div className="pointer-events-auto inline-flex items-center gap-1 rounded-full border border-white/15 bg-slate-900/80 p-1 text-xs font-medium text-white backdrop-blur-md">
                    <button
                      type="button"
                      aria-label="Thu nhỏ"
                      disabled={zoom <= 1}
                      onClick={() => adjustZoom(zoom - 0.5)}
                      className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-full text-white/90 transition-colors duration-120 hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-400 disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      <MagnifyingGlassMinus size={16} weight="bold" />
                    </button>
                    <span className="px-2 font-mono text-xs tabular-nums">
                      {zoom.toFixed(1)}× phóng to
                    </span>
                    <button
                      type="button"
                      aria-label="Phóng to thêm"
                      disabled={zoom >= 3}
                      onClick={() => adjustZoom(zoom + 0.5)}
                      className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-full text-white/90 transition-colors duration-120 hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-400 disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      <MagnifyingGlassPlus size={16} weight="bold" />
                    </button>
                  </div>

                  <button
                    ref={closeBtnRef}
                    type="button"
                    aria-label="Đóng xem phóng to"
                    onClick={handleClose}
                    className="pointer-events-auto inline-flex h-10 w-10 cursor-pointer items-center justify-center rounded-full border border-white/15 bg-slate-900/80 text-white backdrop-blur-md transition-[background-color,transform] duration-120 hover:bg-slate-800 active:scale-[0.97] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-400"
                  >
                    <X size={18} weight="bold" aria-hidden="true" />
                  </button>
                </div>

                <div
                  onDoubleClick={handleDoubleClick}
                  onWheel={handleWheel}
                  onPointerDown={handlePointerDown}
                  onPointerMove={handlePointerMove}
                  onPointerUp={handlePointerUp}
                  onPointerCancel={handlePointerUp}
                  onClick={(e) => {
                    if (e.target === e.currentTarget) handleClose()
                  }}
                  style={{
                    transform:
                      dragDownY > 0
                        ? `translateY(${dragDownY}px) scale(${1 - dragDownY / 1600})`
                        : undefined,
                  }}
                  className={cn(
                    "relative z-10 flex min-h-0 flex-1 select-none items-center justify-center overflow-hidden p-4 sm:p-8",
                    zoom > 1
                      ? dragging
                        ? "cursor-grabbing"
                        : "cursor-grab"
                      : "cursor-zoom-in"
                  )}
                >
                  <motion.div
                    initial={{ opacity: 0, scale: 0.96 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0, scale: 0.96 }}
                    transition={{ duration: 0.18, ease: EASE_OUT }}
                    style={{
                      transform: `translate(${offset.x}px, ${offset.y}px) scale(${zoom.toFixed(2)})`,
                    }}
                    className={cn(
                      "flex max-h-full max-w-full items-center justify-center",
                      !dragging &&
                        "transition-transform duration-180 ease-[cubic-bezier(0.16,1,0.3,1)]"
                    )}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={src}
                      alt={alt}
                      draggable={false}
                      className="max-h-[78dvh] max-w-[92vw] rounded-lg object-contain shadow-2xl"
                    />
                  </motion.div>
                </div>

                <div
                  aria-live="polite"
                  className="pointer-events-none relative z-20 flex items-center justify-center px-4 pb-4"
                >
                  <div className="pointer-events-auto flex w-full max-w-2xl items-center justify-between gap-4 rounded-xl border border-white/15 bg-slate-900/80 px-4 py-2.5 backdrop-blur-md">
                    <div className="min-w-0">
                      <p className="truncate text-xs text-slate-300">
                        {caption}
                      </p>
                      <p className="truncate text-sm font-semibold text-white">
                        {alt}
                      </p>
                    </div>
                    <span className="shrink-0 rounded-md border border-emerald-400/30 bg-emerald-500/15 px-2 py-0.5 font-mono text-xs font-semibold text-emerald-200 tabular-nums">
                      {Math.round(zoom * 100)}%
                    </span>
                  </div>
                </div>
              </motion.div>
            ) : null}
          </AnimatePresence>
        </dialog>
      </div>
    </MotionConfig>
  )
}
