"use client"

import { Tooltip } from "@base-ui/react/tooltip"
import { Info } from "@phosphor-icons/react"
import { cn } from "@/lib/utils"

export function InfoTooltip({
  content,
  label,
  className,
}: {
  content: string
  label: string
  className?: string
}) {
  return (
    <Tooltip.Provider delay={150}>
      <Tooltip.Root>
        <Tooltip.Trigger
          type="button"
          aria-label={label}
          className={cn(
            "inline-flex size-4 shrink-0 items-center justify-center rounded-full text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring",
            className
          )}
        >
          <Info size={14} weight="bold" aria-hidden="true" />
        </Tooltip.Trigger>
        <Tooltip.Portal>
          <Tooltip.Positioner side="top" sideOffset={6} className="z-[60]">
            <Tooltip.Popup className="max-w-64 rounded-lg border border-border bg-popover px-3 py-2 text-xs leading-relaxed font-normal text-popover-foreground shadow-md">
              {content}
            </Tooltip.Popup>
          </Tooltip.Positioner>
        </Tooltip.Portal>
      </Tooltip.Root>
    </Tooltip.Provider>
  )
}
