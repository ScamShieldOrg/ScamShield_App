"use client"

import { AnimatePresence, motion } from "motion/react"
import { Check, ChatText, Sparkle } from "@phosphor-icons/react"
import { cn } from "@/lib/utils"
import type { CheckType } from "@/features/check/types/check.types"
import {
  CHECK_TAB_META,
  CHECK_TAB_ORDER,
  QUICK_SCENARIOS,
  type QuickScenario,
} from "./scam-input-helpers"
import type { ScamCheckThemeConfig } from "./scam-check-theme"

const MODE_DESCRIPTIONS: Record<CheckType, string> = {
  TEXT: "Phân tích ngữ cảnh SMS, Zalo, email bằng AI",
  URL: "Kiểm tra tên miền giả mạo & liên kết độc hại",
  PHONE: "Tra cứu số di động & tổng đài trong danh bạ",
  BANK_ACCOUNT: "Đối chiếu số tài khoản trong danh sách cảnh báo",
}

interface ScamCheckModePopoverProps {
  menuId: string
  open: boolean
  compact: boolean
  manualModePinned: boolean
  activeTab: CheckType
  tabIcons: Record<CheckType, typeof ChatText>
  onSelectMode: (mode: CheckType | "AUTO") => void
}

export function ScamCheckModePopover({
  menuId,
  open,
  compact,
  manualModePinned,
  activeTab,
  tabIcons,
  onSelectMode,
}: ScamCheckModePopoverProps) {
  return (
    <AnimatePresence>
      {open && (
        <motion.div
          id={menuId}
          role="listbox"
          aria-label="Chọn loại nội dung kiểm tra"
          initial={{ opacity: 0, y: compact ? 6 : -6, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: compact ? 4 : -4, scale: 0.98 }}
          transition={{ duration: 0.14, ease: [0.16, 1, 0.3, 1] }}
          className={cn(
            "absolute left-0 z-40 w-[min(18rem,calc(100vw-2.5rem))] overflow-hidden rounded-xl border border-border bg-popover p-1.5 text-popover-foreground shadow-lg dark:border-white/12",
            compact ? "bottom-full mb-2" : "top-full mt-2"
          )}
        >
          <button
            type="button"
            role="option"
            aria-selected={!manualModePinned}
            onClick={() => onSelectMode("AUTO")}
            className={cn(
              "flex w-full cursor-pointer items-center justify-between gap-2 rounded-lg px-3 py-2 text-left text-xs transition-colors duration-120 hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring",
              !manualModePinned && "bg-muted/70"
            )}
          >
            <div className="flex items-center gap-2">
              <Sparkle
                aria-hidden="true"
                size={15}
                weight="fill"
                className="text-sky-600 dark:text-sky-400"
              />
              <div>
                <p className="font-semibold text-foreground">
                  Tự động nhận diện
                </p>
                <p className="text-xs text-muted-foreground">
                  Tự phân loại khi bạn dán nội dung
                </p>
              </div>
            </div>
            {!manualModePinned && (
              <Check
                aria-hidden="true"
                size={14}
                weight="bold"
                className="shrink-0 text-primary"
              />
            )}
          </button>

          <div className="my-1 h-px bg-border/80 dark:bg-white/10" />

          {CHECK_TAB_ORDER.map((type) => {
            const Icon = tabIcons[type]
            const meta = CHECK_TAB_META[type]
            const selected = manualModePinned && activeTab === type
            return (
              <button
                key={type}
                type="button"
                role="option"
                aria-selected={selected}
                onClick={() => onSelectMode(type)}
                className={cn(
                  "flex w-full cursor-pointer items-center justify-between gap-2 rounded-lg px-3 py-2 text-left text-xs transition-colors duration-120 hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring",
                  selected && "bg-muted/70"
                )}
              >
                <div className="flex items-center gap-2">
                  <Icon
                    aria-hidden="true"
                    size={15}
                    weight={selected ? "fill" : "regular"}
                    className="shrink-0 text-muted-foreground"
                  />
                  <div>
                    <p className="font-semibold text-foreground">
                      {meta.label}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {MODE_DESCRIPTIONS[type]}
                    </p>
                  </div>
                </div>
                {selected && (
                  <Check
                    aria-hidden="true"
                    size={14}
                    weight="bold"
                    className="shrink-0 text-primary"
                  />
                )}
              </button>
            )
          })}
        </motion.div>
      )}
    </AnimatePresence>
  )
}

interface ScamCheckStarterPillsProps {
  visible: boolean
  tabIcons: Record<CheckType, typeof ChatText>
  theme: ScamCheckThemeConfig
  onSelectScenario: (scenario: QuickScenario) => void
}

export function ScamCheckStarterPills({
  visible,
  tabIcons,
  theme,
  onSelectScenario,
}: ScamCheckStarterPillsProps) {
  return (
    <AnimatePresence initial={false}>
      {visible && (
        <motion.div
          key="starter-chips"
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -4 }}
          transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
          className="flex flex-wrap items-center justify-center gap-1.5 sm:gap-2"
        >
          <span className="text-xs font-medium text-muted-foreground">
            Thử nhanh:
          </span>
          {QUICK_SCENARIOS.map((scenario, idx) => {
            const Icon = tabIcons[scenario.type]
            return (
              <motion.button
                key={scenario.id}
                type="button"
                initial={{ opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{
                  duration: 0.16,
                  delay: idx * 0.03,
                  ease: [0.16, 1, 0.3, 1],
                }}
                whileHover={{ y: -1 }}
                whileTap={{ scale: 0.97 }}
                onClick={() => onSelectScenario(scenario)}
                className={cn(
                  "inline-flex min-h-8 cursor-pointer items-center gap-1.5 rounded-full border border-black/10 bg-white/85 px-3 py-1 text-xs font-medium text-foreground/80 shadow-2xs transition-[border-color,color,background-color] duration-120 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring sm:min-h-9 sm:px-3.5 sm:py-1.5 dark:border-white/12 dark:bg-card/85 dark:text-foreground/85",
                  theme.pillHover
                )}
              >
                <Icon
                  aria-hidden="true"
                  size={14}
                  weight="bold"
                  className={cn("shrink-0", theme.pillIcon)}
                />
                <span className="whitespace-nowrap">{scenario.label}</span>
              </motion.button>
            )
          })}
        </motion.div>
      )}
    </AnimatePresence>
  )
}
