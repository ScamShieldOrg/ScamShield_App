"use client"

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react"
import { AnimatePresence, LayoutGroup, MotionConfig, motion } from "motion/react"
import { cn } from "@/lib/utils"
import { useScamCheckTheme } from "./scam-check-theme"
import { ScamHeroHeader } from "./scam-hero-header"
import { ScamErrorCallout } from "./scam-error-callout"
import { ScamTwoTierBar } from "./scam-two-tier-bar"
import {
  ScamCheckActiveStage,
  ScamCheckComposerBlock,
} from "./scam-check-workspace"
import { useGuestScamCheck } from "@/features/check/hooks/use-guest-scam-check"
import { useAuthSession } from "@/providers/auth-provider"
import { UserScamCheck } from "./user-scam-check"
import { mapBackendDtoToScanResponse } from "@/features/check/services/check.service"
import { isGuestQuickDemo } from "@/features/check/utils/guest-quick-demo"
import type {
  CheckScanResponse,
  CheckType,
} from "@/features/check/types/check.types"
import type { GuestInputType } from "@/features/check/types/guest-check.types"

interface GuestScamCheckProps {
  /** Content displayed beneath the hero only while idle (hidden during active scan/verdict). */
  idleFooter?: ReactNode
}

// BANK_ACCOUNT is a real backend input type, so never fold it into MESSAGE.
function toGuestInputType(type: CheckType): GuestInputType {
  if (type === "URL" || type === "PHONE" || type === "BANK_ACCOUNT") return type
  return "MESSAGE"
}

const EMPTY_DRAFTS: Record<CheckType, string> = {
  TEXT: "",
  URL: "",
  PHONE: "",
  BANK_ACCOUNT: "",
}

export function GuestScamCheck(props: GuestScamCheckProps) {
  const { isInitialized, token, role } = useAuthSession()
  if (!isInitialized) {
    return <p role="status" className="py-12 text-center text-muted-foreground">Đang tải phiên tra cứu…</p>
  }
  if (token && role === "REGISTERED_USER") {
    return <UserScamCheck showRecentChecks={false} idleFooter={props.idleFooter} />
  }
  return <AnonymousScamCheck {...props} />
}

function AnonymousScamCheck({ idleFooter }: GuestScamCheckProps) {
  const [activeTab, setActiveTab] = useState<CheckType>("TEXT")
  const [drafts, setDrafts] = useState<Partial<Record<CheckType, string>>>({})
  const [focusSignal, setFocusSignal] = useState(0)
  const resultAnchorRef = useRef<HTMLDivElement>(null)
  const { theme } = useScamCheckTheme()

  const inputType = toGuestInputType(activeTab)

  const {
    phase,
    quota,
    quotaLoading,
    result,
    error,
    quotaError,
    lastSubmittedType,
    lastSubmittedContent,
    executionTimeMs,
    submit,
    refreshQuota,
    clearResult,
  } = useGuestScamCheck(inputType)

  const busy = phase === "scanning" || phase === "updating"
  const exhausted = quota?.remaining === 0 && !quotaError

  const handleDraftChange = useCallback((type: CheckType, value: string) => {
    setDrafts((previous) => ({ ...previous, [type]: value }))
  }, [])

  const draftMap = useMemo<Record<CheckType, string>>(
    () => ({ ...EMPTY_DRAFTS, ...drafts }),
    [drafts]
  )

  const handleAnalyze = async (content: string, type: CheckType) => {
    setActiveTab(type)
    await submit({
      inputType: toGuestInputType(type),
      content: content.trim(),
    })
  }

  const resultInputType = lastSubmittedType ?? inputType
  const mappedResult: CheckScanResponse | null = useMemo(() => {
    if (!result) return null
    return mapBackendDtoToScanResponse(
      result,
      executionTimeMs,
      resultInputType,
      lastSubmittedContent || undefined
    )
  }, [result, executionTimeMs, resultInputType, lastSubmittedContent])

  const activeError = error || quotaError
  const hasActiveView = Boolean(busy || mappedResult || (error && !exhausted))

  useEffect(() => {
    if (!mappedResult && !busy) return
    resultAnchorRef.current?.scrollIntoView({
      behavior: "smooth",
      block: "start",
    })
  }, [mappedResult, busy])

  const targetIdentifier =
    resultInputType === "MESSAGE" ? null : lastSubmittedContent || null

  const activeDraft = (draftMap[activeTab] ?? "").trim()
  const isDemoDraft = isGuestQuickDemo(inputType, activeDraft)
  const isResultStale = Boolean(
    mappedResult &&
      toGuestInputType(activeTab) === resultInputType &&
      activeDraft !== lastSubmittedContent.trim()
  )

  const handleRetry = () => {
    const contentToRetry = activeDraft || lastSubmittedContent.trim()
    if (!contentToRetry) return
    void submit({
      inputType: lastSubmittedType ?? inputType,
      content: contentToRetry,
    })
  }

  const handleReset = () => {
    clearResult()
    handleDraftChange(activeTab, "")
    setFocusSignal((prev) => prev + 1)
  }

  return (
    <MotionConfig reducedMotion="user">
      <div className="w-full">
        <section className="relative w-full overflow-x-clip">

          <div
            className={cn(
              "relative mx-auto flex w-full max-w-4xl flex-col px-4 pb-8 sm:px-6 lg:px-8",
              hasActiveView
                ? "min-h-[calc(100vh-5.5rem)] pt-5"
                : "pt-10 sm:pt-14"
            )}
          >
            {/* Active Result Stage ABOVE the Composer (Single Result Dock) */}
            <ScamCheckActiveStage
              mode="guest"
              hasActiveView={hasActiveView}
              resultAnchorRef={resultAnchorRef}
              resultInputType={resultInputType}
              lastSubmittedContent={lastSubmittedContent}
              busy={busy}
              activeError={activeError}
              error={error}
              quotaError={quotaError}
              showErrorCallout={Boolean(activeError && !exhausted)}
              result={mappedResult}
              isResultStale={isResultStale}
              targetIdentifier={targetIdentifier}
              quotaLoading={quotaLoading}
              onReset={handleReset}
              onRetry={handleRetry}
              onRefreshQuota={() => void refreshQuota()}
            />

            {/* Idle Hero Header */}
            <AnimatePresence initial={false}>
              {!hasActiveView && (
                <motion.div
                  key="guest-hero"
                  initial={{ opacity: 0, y: -8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -12 }}
                  transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
                >
                  <ScamHeroHeader
                    theme={theme}
                    infoText="Không cần đăng nhập · Tự nhận diện loại nội dung khi dán"
                  />
                </motion.div>
              )}
            </AnimatePresence>

            {/* Quota-only error when idle */}
            {!hasActiveView && quotaError && !busy && !exhausted && (
              <div className="mb-4">
                <ScamErrorCallout
                  title="Chưa thể tải hạn mức kiểm tra"
                  message={quotaError}
                  onRefreshQuota={() => void refreshQuota()}
                  isBusy={quotaLoading}
                />
              </div>
            )}

            {/* Composer: Centered when idle, smoothly slides down into Sticky Dock when active (non-sticky when quota exhausted so notice never overlaps results) */}
            <LayoutGroup id="guest-composer-dock">
              <motion.div
                layout="position"
                transition={{ type: "spring", stiffness: 360, damping: 32 }}
                className={cn(
                  "space-y-3",
                  hasActiveView && !exhausted && "sticky bottom-4 z-30 mt-auto pt-2",
                  hasActiveView && exhausted && "mt-auto pt-2"
                )}
              >
                <ScamCheckComposerBlock
                  mode="guest"
                  activeTab={activeTab}
                  onTabChange={setActiveTab}
                  drafts={draftMap}
                  onDraftChange={handleDraftChange}
                  onAnalyze={handleAnalyze}
                  isLoading={busy}
                  quotaExhausted={exhausted && !isDemoDraft}
                  focusSignal={focusSignal}
                  quota={quota}
                  quotaLoading={quotaLoading}
                  quotaError={quotaError}
                  onRefreshQuota={() => void refreshQuota()}
                  hasActiveView={hasActiveView}
                  theme={theme}
                />
              </motion.div>
            </LayoutGroup>

            {/* Slim 2-Tier Protection Bar (Idle Only) */}
            {!hasActiveView && (
              <div className="pt-7">
                <ScamTwoTierBar theme={theme} />
              </div>
            )}
          </div>
        </section>

        {/* Idle-only Footer Sections (hidden cleanly during active check/result) */}
        <AnimatePresence initial={false}>
          {!hasActiveView && idleFooter && (
            <motion.div
              key="guest-idle-footer"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 6 }}
              transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
              className="w-full"
            >
              {idleFooter}
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </MotionConfig>
  )
}
