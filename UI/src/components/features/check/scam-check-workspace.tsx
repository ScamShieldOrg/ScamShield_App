"use client"

import type { RefObject } from "react"
import { AnimatePresence, motion } from "motion/react"
import { LockSimple } from "@phosphor-icons/react"
import type {
  CheckScanResponse,
  CheckType,
} from "@/features/check/types/check.types"
import type { ScamCheckThemeConfig } from "./scam-check-theme"
import { ScamSubmittedBubble } from "./scam-submitted-bubble"
import { Tier2LoadingIndicator } from "./tier2-loading-indicator"
import { ScamErrorCallout } from "./scam-error-callout"
import { ScamVerdictBanner } from "./scam-verdict-banner"
import { ScamEvidenceCard } from "./scam-evidence-card"
import { ScamActionBar } from "./scam-action-bar"
import { ScamQuotaStrip, type QuotaSnapshot } from "./scam-quota-strip"
import { ScamCheckInput } from "./scam-check-input"

export interface ScamCheckActiveStageProps {
  mode: "guest" | "user"
  hasActiveView: boolean
  resultAnchorRef: RefObject<HTMLDivElement | null>
  className?: string
  resultInputType: CheckType | "MESSAGE"
  lastSubmittedContent: string
  busy: boolean
  activeError: string | null
  error: string | null
  quotaError: string | null
  showErrorCallout: boolean
  result: CheckScanResponse | null
  isResultStale?: boolean
  targetIdentifier: string | null
  quotaLoading: boolean
  onReset: () => void
  onRetry?: () => void
  onRefreshQuota: () => void
}

export function ScamCheckActiveStage({
  mode,
  hasActiveView,
  resultAnchorRef,
  className = "flex-1 space-y-4 pb-8",
  resultInputType,
  lastSubmittedContent,
  busy,
  activeError,
  error,
  quotaError,
  showErrorCallout,
  result,
  isResultStale = false,
  targetIdentifier,
  quotaLoading,
  onReset,
  onRetry,
  onRefreshQuota,
}: ScamCheckActiveStageProps) {
  return (
    <AnimatePresence mode="wait">
      {hasActiveView && (
        <motion.div
          key={`${mode}-active-stage`}
          ref={resultAnchorRef}
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -8 }}
          transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
          className={className}
        >
          <ScamSubmittedBubble
            inputType={resultInputType}
            content={lastSubmittedContent}
            onBackToHome={onReset}
            isLoading={busy}
          />

          <AnimatePresence mode="wait">
            {busy && (
              <Tier2LoadingIndicator
                key={`${mode}-loading`}
                inputType={resultInputType}
              />
            )}

            {!busy && showErrorCallout && activeError && (
              <ScamErrorCallout
                key={`${mode}-error`}
                title={
                  error
                    ? "Chưa thể hoàn tất kiểm tra"
                    : "Chưa thể tải hạn mức kiểm tra"
                }
                message={activeError}
                preserveDraftHint={Boolean(error)}
                onRetry={error ? onRetry : undefined}
                onRefreshQuota={quotaError ? onRefreshQuota : undefined}
                isBusy={busy || quotaLoading}
              />
            )}

            {result && !busy && (
              <div
                key={result.scan_id}
                aria-live="polite"
                className="space-y-4"
              >
                <ScamVerdictBanner
                  verdict={result.verdict}
                  provenance={result.execution_provenance}
                  executionTimeMs={result.execution_time_ms}
                  modelName={result.engine_details?.model_name}
                  features={result.deterministic_features}
                  targetBank={result.target_bank}
                  inputType={result.input_type}
                  matchedIndicator={result.matched_indicator}
                  decidedByStage={result.decided_by_stage}
                  mode={mode}
                  checkedContent={lastSubmittedContent}
                  actionableSteps={
                    result.actionable_steps || result.recommendations || []
                  }
                  scanId={result.scan_id}
                  isStale={isResultStale}
                />

                <ScamEvidenceCard data={result} />

                <ScamActionBar
                  scanId={result.scan_id}
                  checkId={result.check_id}
                  mode={mode}
                  inputType={result.input_type}
                  targetIdentifier={targetIdentifier}
                  reportedMessage={lastSubmittedContent || null}
                  description={result.verdict.summary}
                  riskLevel={result.verdict.risk_level}
                  onReset={onReset}
                />
              </div>
            )}
          </AnimatePresence>
        </motion.div>
      )}
    </AnimatePresence>
  )
}

export interface ScamCheckComposerBlockProps {
  mode: "guest" | "user"
  activeTab: CheckType
  onTabChange: (type: CheckType) => void
  drafts: Record<CheckType, string>
  onDraftChange: (type: CheckType, value: string) => void
  onAnalyze: (content: string, type: CheckType) => void
  isLoading: boolean
  quotaExhausted: boolean
  focusSignal: number
  quota: QuotaSnapshot | null
  quotaLoading: boolean
  quotaError: string | null
  onRefreshQuota: () => void
  hasActiveView: boolean
  hintText: string
  theme: ScamCheckThemeConfig
}

export function ScamCheckComposerBlock({
  mode,
  activeTab,
  onTabChange,
  drafts,
  onDraftChange,
  onAnalyze,
  isLoading,
  quotaExhausted,
  focusSignal,
  quota,
  quotaLoading,
  quotaError,
  onRefreshQuota,
  hasActiveView,
  hintText,
  theme,
}: ScamCheckComposerBlockProps) {
  return (
    <>
      <ScamQuotaStrip mode={mode} quota={quota} error={quotaError} />

      <ScamCheckInput
        activeTab={activeTab}
        onTabChange={onTabChange}
        drafts={drafts}
        onDraftChange={onDraftChange}
        onAnalyze={onAnalyze}
        isLoading={isLoading}
        quotaExhausted={quotaExhausted}
        focusSignal={focusSignal}
        quota={quota}
        quotaLoading={quotaLoading}
        quotaError={quotaError}
        onRefreshQuota={onRefreshQuota}
        showStarterChips={!hasActiveView}
        compact={hasActiveView}
        theme={theme}
      />

      {!hasActiveView && !quotaError && (
        <p className="flex items-center justify-center gap-2 pt-0.5 text-center text-xs text-muted-foreground">
          <LockSimple
            aria-hidden="true"
            size={13}
            weight="bold"
            className="shrink-0"
          />
          <span>{hintText}</span>
        </p>
      )}
    </>
  )
}
