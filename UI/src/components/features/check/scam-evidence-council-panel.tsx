"use client"

import { AnimatePresence, motion } from "motion/react"
import { Bank, CaretDown } from "@phosphor-icons/react"
import { cn } from "@/lib/utils"
import type { SpecialistVote } from "@/features/check/types/check.types"

export interface SpecialistEntry {
  id: string
  title: string
  subtitle: string
  icon: typeof Bank
  iconClass: string
  vote: SpecialistVote
  highlightLabel?: string
  highlightText?: string
}

function getStanceMeta(stance?: SpecialistVote["stance"]) {
  if (stance === "SCAM") {
    return {
      label: "Cảnh báo lừa đảo",
      badge: "border-rose-500/25 bg-rose-500/10 text-rose-800 dark:text-rose-200",
    }
  }
  if (stance === "SUSPICIOUS") {
    return {
      label: "Đáng ngờ",
      badge:
        "border-amber-500/25 bg-amber-500/10 text-amber-900 dark:text-amber-200",
    }
  }
  return {
    label: "Góc nhìn giảm nhẹ",
    badge:
      "border-emerald-500/25 bg-emerald-500/10 text-emerald-800 dark:text-emerald-200",
  }
}

interface ScamEvidenceCouncilPanelProps {
  entries: SpecialistEntry[]
  openSpecialistId: string | null
  onToggleSpecialist: (id: string) => void
}

export function ScamEvidenceCouncilPanel({
  entries,
  openSpecialistId,
  onToggleSpecialist,
}: ScamEvidenceCouncilPanelProps) {
  return (
    <motion.div
      key="panel-council"
      role="tabpanel"
      initial={{ opacity: 0, y: 4 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -4 }}
      transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
      className="divide-y divide-border/70"
    >
      {entries.map((spec) => {
        const Icon = spec.icon
        const isOpen = openSpecialistId === spec.id
        const stance = getStanceMeta(spec.vote.stance)

        return (
          <div key={spec.id} className="py-3 first:pt-0 last:pb-0">
            <button
              type="button"
              aria-expanded={isOpen}
              onClick={() => onToggleSpecialist(spec.id)}
              className="flex w-full cursor-pointer items-center justify-between gap-3 rounded-lg py-1 text-left transition-colors duration-120 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            >
              <div className="flex min-w-0 items-center gap-3">
                <div
                  className={cn(
                    "flex size-9 shrink-0 items-center justify-center rounded-lg border",
                    spec.iconClass
                  )}
                >
                  <Icon aria-hidden="true" size={17} weight="fill" />
                </div>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <p className="text-sm font-semibold text-foreground">
                      {spec.title}
                    </p>
                    {spec.vote.model_used && (
                      <span className="rounded border border-border bg-muted/50 px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">
                        {spec.vote.model_used}
                      </span>
                    )}
                  </div>
                  <p className="truncate text-xs text-muted-foreground">
                    {spec.subtitle}
                  </p>
                </div>
              </div>

              <div className="flex shrink-0 items-center gap-2">
                <span
                  className={cn(
                    "hidden rounded-md border px-2 py-0.5 text-xs font-medium whitespace-nowrap sm:inline-flex",
                    stance.badge
                  )}
                >
                  {stance.label}
                </span>
                <CaretDown
                  aria-hidden="true"
                  size={15}
                  weight="bold"
                  className={cn(
                    "text-muted-foreground transition-transform duration-150",
                    isOpen && "rotate-180"
                  )}
                />
              </div>
            </button>

            <AnimatePresence initial={false}>
              {isOpen && (
                <motion.div
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: "auto" }}
                  exit={{ opacity: 0, height: 0 }}
                  transition={{
                    duration: 0.18,
                    ease: [0.16, 1, 0.3, 1],
                  }}
                  className="overflow-hidden"
                >
                  <div className="space-y-2 pt-3 pl-12">
                    {spec.highlightText && (
                      <p className="text-xs font-semibold text-foreground">
                        {spec.highlightLabel}:{" "}
                        <span className="font-normal text-muted-foreground">
                          {spec.highlightText}
                        </span>
                      </p>
                    )}
                    <p className="max-w-[65ch] text-sm leading-relaxed text-muted-foreground">
                      {spec.vote.rationale}
                    </p>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        )
      })}
    </motion.div>
  )
}
