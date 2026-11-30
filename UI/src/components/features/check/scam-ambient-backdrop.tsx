"use client"

import { useCallback, useEffect, useRef, type ReactNode } from "react"
import { cn } from "@/lib/utils"
import type { ScamCheckThemeConfig } from "./scam-check-theme"

interface ScamAmbientBackdropProps {
  theme: ScamCheckThemeConfig
  className?: string
  children: ReactNode
}

const SPOTLIGHT_HALF_SIZE = 240

export function ScamAmbientBackdrop({
  theme,
  className,
  children,
}: ScamAmbientBackdropProps) {
  const containerRef = useRef<HTMLElement>(null)
  const spotlightRef = useRef<HTMLDivElement>(null)
  const rectRef = useRef<DOMRect | null>(null)
  const rafRef = useRef<number | null>(null)
  const pendingCoordsRef = useRef<{ x: number; y: number } | null>(null)

  useEffect(() => {
    const invalidateRect = () => {
      rectRef.current = null
    }
    window.addEventListener("scroll", invalidateRect, { passive: true })
    window.addEventListener("resize", invalidateRect, { passive: true })
    return () => {
      window.removeEventListener("scroll", invalidateRect)
      window.removeEventListener("resize", invalidateRect)
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current)
      }
    }
  }, [])

  const handlePointerEnter = useCallback(() => {
    const el = containerRef.current
    if (el) {
      rectRef.current = el.getBoundingClientRect()
    }
  }, [])

  const handlePointerMove = useCallback(
    (event: React.PointerEvent<HTMLElement>) => {
      if (event.pointerType !== "mouse") return
      const el = containerRef.current
      if (!el) return
      const rect = rectRef.current ?? el.getBoundingClientRect()
      rectRef.current = rect
      pendingCoordsRef.current = {
        x: event.clientX - rect.left - SPOTLIGHT_HALF_SIZE,
        y: event.clientY - rect.top - SPOTLIGHT_HALF_SIZE,
      }
      if (rafRef.current === null) {
        rafRef.current = window.requestAnimationFrame(() => {
          rafRef.current = null
          const spot = spotlightRef.current
          const coords = pendingCoordsRef.current
          if (!spot || !coords) return
          spot.style.transform = `translate3d(${coords.x}px, ${coords.y}px, 0)`
          if (spot.style.opacity !== "1") {
            spot.style.opacity = "1"
          }
        })
      }
    },
    []
  )

  const handlePointerLeave = useCallback(() => {
    rectRef.current = null
    const spot = spotlightRef.current
    if (spot) {
      spot.style.opacity = "0"
    }
  }, [])

  return (
    <section
      ref={containerRef}
      onPointerEnter={handlePointerEnter}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      className={cn("relative", className)}
    >
      {/* Isolated paint layer so ambient textures never trigger repaints on interactive children */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 isolate overflow-hidden [contain:layout_style_paint]"
      >
        {/* 1. Atmospheric Radial Wash */}
        <div
          className={cn(
            "absolute inset-x-0 top-0 h-[560px] transition-colors duration-300",
            theme.radialTop
          )}
        />

        {/* 2. Base Prominent Dot-Grid (static GPU texture, zero repaints) */}
        <div
          className={cn(
            "absolute inset-0 [background-size:22px_22px] [mask-image:radial-gradient(ellipse_92%_85%_at_50%_32%,#000_48%,transparent_100%)]",
            theme.dotGrid
          )}
        />

        {/* 3. GPU-only Pointer-Tracking Spotlight Orb (translate3d, zero repaint/reflow) */}
        <div
          ref={spotlightRef}
          style={{
            opacity: 0,
            transform: "translate3d(-9999px, -9999px, 0)",
            willChange: "transform, opacity",
          }}
          className={cn(
            "absolute top-0 left-0 size-[480px] rounded-full transition-opacity duration-300 motion-reduce:hidden",
            theme.chromeGlow
          )}
        />
      </div>

      {children}
    </section>
  )
}
