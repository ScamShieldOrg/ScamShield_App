"use client"

import { useCallback, useEffect, useRef, type RefObject } from "react"
import { cn } from "@/lib/utils"
import type { ScamCheckThemeConfig } from "@/components/features/check/scam-check-theme"

const CHROME_ORB_HALF = 180

export function useChromePointerGlow() {
  const glowLayerRef = useRef<HTMLDivElement>(null)
  const rectRef = useRef<DOMRect | null>(null)
  const rafRef = useRef<number | null>(null)
  const pendingCoordsRef = useRef<{ x: number; y: number } | null>(null)

  useEffect(() => {
    const invalidate = () => {
      rectRef.current = null
    }
    window.addEventListener("scroll", invalidate, { passive: true })
    window.addEventListener("resize", invalidate, { passive: true })
    return () => {
      window.removeEventListener("scroll", invalidate)
      window.removeEventListener("resize", invalidate)
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current)
      }
    }
  }, [])

  const handlePointerMove = useCallback(
    (event: React.PointerEvent<HTMLElement>) => {
      if (event.pointerType !== "mouse") return
      const rect = rectRef.current ?? event.currentTarget.getBoundingClientRect()
      rectRef.current = rect
      pendingCoordsRef.current = {
        x: event.clientX - rect.left,
        y: event.clientY - rect.top,
      }
      if (rafRef.current === null) {
        rafRef.current = window.requestAnimationFrame(() => {
          rafRef.current = null
          const layer = glowLayerRef.current
          const coords = pendingCoordsRef.current
          if (!layer || !coords) return
          const orb = layer.firstElementChild as HTMLElement | null
          if (orb) {
            orb.style.transform = `translate3d(${coords.x - CHROME_ORB_HALF}px, ${coords.y - CHROME_ORB_HALF}px, 0)`
          }
          const edgeEl = layer.children[1] as HTMLElement | undefined
          if (edgeEl) {
            const axis = edgeEl.dataset.edgeAxis
            edgeEl.style.transform =
              axis === "y"
                ? `translate3d(0, ${coords.y - CHROME_ORB_HALF}px, 0)`
                : `translate3d(${coords.x - CHROME_ORB_HALF}px, 0, 0)`
          }
          if (layer.style.opacity !== "1") {
            layer.style.opacity = "1"
          }
        })
      }
    },
    []
  )

  const handlePointerLeave = useCallback(() => {
    rectRef.current = null
    const layer = glowLayerRef.current
    if (layer) {
      layer.style.opacity = "0"
    }
  }, [])

  return {
    glowLayerRef,
    handlePointerMove,
    handlePointerLeave,
  }
}

interface ChromeAmbientOverlayProps {
  glowLayerRef: RefObject<HTMLDivElement | null>
  theme: ScamCheckThemeConfig
  /** Which border receives the interactive specular hairline accent. */
  edge?: "top" | "bottom" | "right" | "left" | "none"
}

export function ChromeAmbientOverlay({
  glowLayerRef,
  theme,
  edge = "none",
}: ChromeAmbientOverlayProps) {
  const isVerticalEdge = edge === "left" || edge === "right"

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 overflow-hidden [contain:layout_style_paint]"
    >
      {/* Subtle static micro dot-grid texture */}
      <div className="absolute inset-0 opacity-[0.35] [background-image:radial-gradient(rgba(15,23,42,0.14)_1px,transparent_1px)] [background-size:18px_18px] dark:opacity-[0.18] dark:[background-image:radial-gradient(rgba(255,255,255,0.18)_1px,transparent_1px)]" />

      {/* GPU-only pointer-tracking ambient orb + optional specular hairline (translate3d, zero repaint) */}
      <div
        ref={glowLayerRef}
        style={{ opacity: 0 }}
        className="absolute inset-0 transition-opacity duration-300 motion-reduce:hidden"
      >
        <div
          style={{
            transform: "translate3d(-9999px, -9999px, 0)",
            willChange: "transform",
          }}
          className={cn(
            "absolute top-0 left-0 size-[360px] rounded-full",
            theme.chromeGlow
          )}
        />
        {edge !== "none" && (
          <div
            data-edge-axis={isVerticalEdge ? "y" : "x"}
            style={{
              transform: "translate3d(-9999px, -9999px, 0)",
              willChange: "transform",
            }}
            className={cn(
              "absolute",
              edge === "top" && "top-0 left-0 h-[1.5px] w-[360px]",
              edge === "bottom" && "bottom-0 left-0 h-[1.5px] w-[360px]",
              edge === "right" && "top-0 right-0 h-[360px] w-[1.5px]",
              edge === "left" && "top-0 left-0 h-[360px] w-[1.5px]",
              theme.chromeEdgeGlow
            )}
          />
        )}
      </div>
    </div>
  )
}
