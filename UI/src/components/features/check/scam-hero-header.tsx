"use client"

import { memo } from "react"
import { cn } from "@/lib/utils"
import { PageInfoTooltip } from "@/components/shared/page-info-tooltip"
import {
  SCAM_CHECK_THEMES,
  type ScamCheckThemeConfig,
} from "./scam-check-theme"

interface ScamHeroHeaderProps {
  theme?: ScamCheckThemeConfig
  infoText?: string
  className?: string
}

export const ScamHeroHeader = memo(function ScamHeroHeader({
  theme = SCAM_CHECK_THEMES["shield-emerald"],
  infoText,
  className,
}: ScamHeroHeaderProps) {
  return (
    <header className={cn("mb-6 text-center sm:mb-7", className)}>
      <div className="flex flex-wrap items-center justify-center gap-2.5">
        {/* Focused Heading with theme-synced solid accent */}
        <h1 className="font-heading text-3xl leading-tight font-bold tracking-[-0.03em] text-balance text-foreground sm:text-4xl">
          Kiểm tra{" "}
          <span
            className={cn("transition-colors duration-200", theme.heroAccent)}
          >
            trước khi tin tưởng
          </span>
        </h1>
        {infoText && (
          <PageInfoTooltip
            label="Thông tin tính năng kiểm tra"
            text={infoText}
          />
        )}
      </div>
    </header>
  )
})
