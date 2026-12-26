"use client"

import { useEffect, useRef, useState, type ReactNode } from "react"
import { AnimatePresence, MotionConfig, motion } from "motion/react"
import {
  ClockCounterClockwise,
  SidebarSimple,
} from "@phosphor-icons/react"
import { cn } from "@/lib/utils"
import { useUserScamCheck } from "@/features/check/hooks/use-user-scam-check"
import { isGuestQuickDemo } from "@/features/check/utils/guest-quick-demo"
import { useScamCheckTheme } from "./scam-check-theme"
import { ScamAmbientBackdrop } from "./scam-ambient-backdrop"
import { ScamHeroHeader } from "./scam-hero-header"
import { ScamErrorCallout } from "./scam-error-callout"
import { ScamTwoTierBar } from "./scam-two-tier-bar"
import { UserRecentChecksSidebar } from "./user-recent-checks-sidebar"
import {
  ScamCheckActiveStage,
  ScamCheckComposerBlock,
} from "./scam-check-workspace"

const RIGHT_SIDEBAR_STORAGE_KEY = "scamshield.check-recent-sidebar-collapsed"

export function UserScamCheck({ showRecentChecks = true, idleFooter }: {
  showRecentChecks?: boolean
  idleFooter?: ReactNode
}) {
  const {
    inputType,
    result,
    error,
    isLoading,
    lastSubmittedType,
    lastSubmittedContent,
    isResultStale,
    quota,
    quotaExhausted,
    quotaLoading,
    quotaError,
    refreshQuota,
    drafts,
    changeType,
    changeDraft,
    clearResult,
    analyze,
    retry,
  } = useUserScamCheck()

  const { theme } = useScamCheckTheme()
  const [focusSignal, setFocusSignal] = useState(0)
  const [rightSidebarOpen, setRightSidebarOpen] = useState(true)
  const [historyRefreshSignal, setHistoryRefreshSignal] = useState(0)
  const resultAnchorRef = useRef<HTMLDivElement>(null)
  const lastSeenScanIdRef = useRef<string | null>(null)

  useEffect(() => {
    const rafId = window.requestAnimationFrame(() => {
      try {
        if (
          window.localStorage.getItem(RIGHT_SIDEBAR_STORAGE_KEY) === "true"
        ) {
          setRightSidebarOpen(false)
        }
      } catch {
        // Ignore storage errors.
      }
    })
    return () => window.cancelAnimationFrame(rafId)
  }, [])

  const toggleRightSidebar = () => {
    setRightSidebarOpen((prev) => {
      const next = !prev
      try {
        window.localStorage.setItem(RIGHT_SIDEBAR_STORAGE_KEY, String(!next))
      } catch {
        // Ignore storage errors.
      }
      return next
    })
  }

  const resultType = lastSubmittedType ?? inputType
  const targetIdentifier =
    resultType === "TEXT" ? null : lastSubmittedContent || null

  const activeDraft = (drafts[inputType] ?? "").trim()
  const isDemoDraft = isGuestQuickDemo(
    inputType === "TEXT" ? "MESSAGE" : inputType,
    activeDraft
  )
  const activeError = error || quotaError
  const hasActiveView = Boolean(isLoading || result || error)

  useEffect(() => {
    if (!result && !isLoading) return
    resultAnchorRef.current?.scrollIntoView({
      behavior: "smooth",
      block: "start",
    })
  }, [result, isLoading])

  // Refresh the right sidebar whenever a fresh scan completes.
  useEffect(() => {
    if (!result?.scan_id || result.scan_id === lastSeenScanIdRef.current) return
    lastSeenScanIdRef.current = result.scan_id
    const rafId = window.requestAnimationFrame(() => {
      setHistoryRefreshSignal((prev) => prev + 1)
    })
    return () => window.cancelAnimationFrame(rafId)
  }, [result?.scan_id])

  const handleReset = () => {
    clearResult()
    changeDraft(inputType, "")
    setFocusSignal((prev) => prev + 1)
  }

  return (
    <MotionConfig reducedMotion="user">
      <div className="relative flex min-h-0 w-full flex-1 overflow-hidden font-sans antialiased">
        {/* Inset Rounded Canvas (Railway-style frame surrounded by seamless Left Sidebar, Header & Right Sidebar) */}
        <div
          className={cn(
            "relative flex min-h-0 min-w-0 flex-1 flex-col overflow-y-auto border-t transition-colors duration-200 md:rounded-2xl md:border",
            theme.shellBg,
            theme.canvasFrameBorder
          )}
        >
          <ScamAmbientBackdrop
            theme={theme}
            className="flex flex-1 flex-col"
          >

          {/* Top-Right Utility Row: Right Sidebar Toggle (only when collapsed) */}
          {showRecentChecks && !rightSidebarOpen && (
            <div className="relative z-20 flex items-center justify-end px-4 pt-3.5 sm:px-6">
              <button
                type="button"
                onClick={toggleRightSidebar}
                title="Mở bảng Kiểm tra gần đây"
                className="hidden h-9 cursor-pointer items-center gap-1.5 rounded-full border border-black/10 bg-white/85 px-3 text-xs font-semibold text-foreground shadow-2xs backdrop-blur-md transition-colors duration-150 hover:bg-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring xl:inline-flex dark:border-white/12 dark:bg-slate-900/80 dark:hover:bg-slate-900"
              >
                <ClockCounterClockwise
                  aria-hidden="true"
                  size={14}
                  weight="bold"
                  className={theme.heroPillIcon}
                />
                <span>Gần đây</span>
                <SidebarSimple
                  aria-hidden="true"
                  size={14}
                  weight="bold"
                  className="text-muted-foreground"
                />
              </button>
            </div>
          )}

          {/* Center Stage Container */}
          <div className="relative mx-auto flex w-full max-w-4xl flex-1 flex-col px-4 pb-5 sm:px-6 lg:px-8">
            {/* Active Result Stage ABOVE the Composer (Single Result Dock) */}
            <ScamCheckActiveStage
              mode="user"
              hasActiveView={hasActiveView}
              resultAnchorRef={resultAnchorRef}
              className="flex-1 space-y-4 pt-3 pb-8"
              resultInputType={resultType}
              lastSubmittedContent={lastSubmittedContent}
              busy={isLoading}
              activeError={activeError}
              error={error}
              quotaError={quotaError}
              showErrorCallout={Boolean(activeError)}
              result={result}
              isResultStale={isResultStale}
              targetIdentifier={targetIdentifier}
              quotaLoading={quotaLoading}
              onReset={handleReset}
              onRetry={retry}
              onRefreshQuota={() => void refreshQuota()}
            />

            {/* Centered Idle Block OR Bottom Sticky Dock (non-sticky when quota exhausted so notice never overlaps results) */}
            <div
              className={cn(
                "flex flex-col",
                hasActiveView
                  ? quotaExhausted
                    ? "mt-auto pt-2"
                    : "sticky bottom-4 z-30 mt-auto pt-2"
                  : "my-auto py-6"
              )}
            >
              {/* Idle Hero Header (vertically centered with Composer like Claude Web) */}
              <AnimatePresence initial={false}>
                {!hasActiveView && (
                  <motion.div
                    key="user-hero"
                    initial={{ opacity: 0, y: -8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -12 }}
                    transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
                  >
                    <ScamHeroHeader
                      theme={theme}
                      infoText="Tự nhận diện Tin nhắn / URL / SĐT / Tài khoản khi dán · Lịch sử kiểm tra được lưu tự động"
                    />
                  </motion.div>
                )}
              </AnimatePresence>

              {/* Quota-only error when idle */}
              {!hasActiveView && quotaError && !isLoading && (
                <div className="mb-4">
                  <ScamErrorCallout
                    title="Chưa thể tải hạn mức kiểm tra"
                    message={quotaError}
                    onRefreshQuota={() => void refreshQuota()}
                    isBusy={quotaLoading}
                  />
                </div>
              )}

              {/* Composer: slides smoothly into Sticky Dock when active */}
              <motion.div
                layout="position"
                transition={{ type: "spring", stiffness: 360, damping: 32 }}
                className="space-y-3"
              >
                <ScamCheckComposerBlock
                  mode="user"
                  activeTab={inputType}
                  onTabChange={changeType}
                  drafts={drafts}
                  onDraftChange={changeDraft}
                  onAnalyze={analyze}
                  isLoading={isLoading}
                  quotaExhausted={quotaExhausted && !isDemoDraft}
                  focusSignal={focusSignal}
                  quota={quota}
                  quotaLoading={quotaLoading}
                  quotaError={quotaError}
                  onRefreshQuota={() => void refreshQuota()}
                  hasActiveView={hasActiveView}
                  theme={theme}
                />
              </motion.div>
            </div>

            {/* Slim 2-Tier Protection Footer Bar (Idle Only, anchored at bottom) */}
            {!hasActiveView && (
              <div className="mt-auto pt-4">
                <ScamTwoTierBar theme={theme} />
              </div>
            )}
          </div>
          </ScamAmbientBackdrop>
        </div>

        {/* Right Foldable Sidebar (Seamless outer Railway chrome frame) */}
        {showRecentChecks && (
          <UserRecentChecksSidebar
            open={rightSidebarOpen}
            onToggle={toggleRightSidebar}
            refreshSignal={historyRefreshSignal}
            theme={theme}
          />
        )}
      </div>
      {!hasActiveView && idleFooter}
    </MotionConfig>
  )
}
