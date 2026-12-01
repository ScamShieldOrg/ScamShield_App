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
  const triggerRef = useRef<HTMLButtonElement>(null)
  const tooltipId = useId()

  useEffect(() => {
    if (!open) return
    function handlePointerDown(event: MouseEvent) {
      if (pinned && !containerRef.current?.contains(event.target as Node)) {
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
    if (pinned) {
      document.addEventListener("mousedown", handlePointerDown)
    }
    document.addEventListener("keydown", handleKeyDown)
    return () => {
      document.removeEventListener("mousedown", handlePointerDown)
      document.removeEventListener("keydown", handleKeyDown)
    }
  }, [open, pinned])

  return (
    <div
      ref={containerRef}
      className={cn("relative inline-flex shrink-0 items-center", className)}
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => {
        if (!pinned && document.activeElement !== triggerRef.current) {
          setOpen(false)
        }
      }}
    >
      <button
        ref={triggerRef}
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
        <div className="absolute top-full left-0 z-50 pt-2">
          <div
            id={tooltipId}
            role="tooltip"
            className="w-[min(18rem,calc(100vw-2rem))] rounded-xl border border-black/10 bg-popover px-3.5 py-2.5 text-xs leading-relaxed font-normal text-popover-foreground shadow-lg sm:w-80 dark:border-white/12"
          >
            {text}
          </div>
        </div>
      )}
    </div>
  )
}
