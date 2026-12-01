"use client"

import type { ReactNode } from "react"
import { cn } from "@/lib/utils"
import { useScamCheckTheme } from "./scam-check-theme"

interface ScamTactileSurfaceProps {
  children: ReactNode
  className?: string
  innerClassName?: string
  /** Applies the active theme focus ring when any nested input is focused. */
  focusable?: boolean
}

/**
 * Shared sidebar-tinted glass surface matching UserSidebar's chrome and border tokens.
 * Automatically tracks the active Anti-Scam theme (Emerald, Crimson, Cobalt).
 */
export function ScamTactileSurface({
  children,
  className,
  innerClassName,
  focusable = false,
}: ScamTactileSurfaceProps) {
  const { theme } = useScamCheckTheme()

  return (
    <div
      className={cn(
        "overflow-hidden rounded-2xl border text-card-foreground transition-[background-color,border-color,box-shadow] duration-200 ease-[cubic-bezier(0.16,1,0.3,1)]",
        theme.surfaceCard,
        focusable && theme.composerFocus,
        className,
        innerClassName
      )}
    >
      {children}
    </div>
  )
}
