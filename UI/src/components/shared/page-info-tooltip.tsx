"use client"

import { useEffect, useId, useRef, useState } from "react"
import { Info } from "@phosphor-icons/react"
import { cn } from "@/lib/utils"

interface PageInfoTooltipProps {
  text: string
  label?: string
  className?: string
}

export function PageInfoTooltip({
  text,
  label = "Thông tin trang",
  className,
}: PageInfoTooltipProps) {
  const [open, setOpen] = useState(false)
  const [pinned, setPinned] = useState(false)
  const containerRef = useRef<HTMLDivElement>(null)
  const tooltipId = useId()

  useEffect(() => {
    if (!pinned) return
    function handlePointerDown(event: MouseEvent) {
      if (!containerRef.current?.contains(event.target as Node)) {
        setPinned(false)
        setOpen(false)
      }
    }
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setPinned(false)
        setOpen(false)
      }
    }
    document.addEventListener("mousedown", handlePointerDown)
    document.addEventListener("keydown", handleKeyDown)
    return () => {
      document.removeEventListener("mousedown", handlePointerDown)
      document.removeEventListener("keydown", handleKeyDown)
    }
  }, [pinned])

  return (
    <div
      ref={containerRef}
      className={cn("relative inline-flex shrink-0 items-center", className)}
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => {
        if (!pinned) setOpen(false)
      }}
    >
      <button
        type="button"
        aria-label={label}
        aria-expanded={open}
        aria-describedby={open ? tooltipId : undefined}
        onClick={() => {
          setPinned((prev) => {
            const next = !prev
            setOpen(next)
            return next
          })
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => {
          if (!pinned) setOpen(false)
        }}
        className="inline-flex size-7 cursor-pointer items-center justify-center rounded-full border border-border/80 bg-muted/60 text-muted-foreground transition-colors hover:border-primary/40 hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
      >
        <Info aria-hidden="true" size={15} weight="bold" />
      </button>

      {open && (
        <div
          id={tooltipId}
          role="tooltip"
          className="absolute top-full left-1/2 z-50 mt-2 w-72 -translate-x-1/2 rounded-xl border border-black/10 bg-popover px-3.5 py-2.5 text-xs leading-relaxed font-normal text-popover-foreground shadow-lg sm:left-0 sm:w-80 sm:translate-x-0 dark:border-white/12"
        >
          {text}
        </div>
      )}
    </div>
  )
}
