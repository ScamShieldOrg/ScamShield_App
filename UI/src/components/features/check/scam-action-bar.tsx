"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { AnimatePresence, motion } from "motion/react"
import {
  ArrowCounterClockwise,
  Check,
  FilePdf,
  Info,
  Megaphone,
  Scales,
  ShareNetwork,
  SignIn,
  UserPlus,
  WarningCircle,
} from "@phosphor-icons/react"
import { cn } from "@/lib/utils"
import type {
  MatchedIndicatorInfo,
  RiskLevel,
} from "@/features/check/types/check.types"
import {
  ExpandableIconButton,
  ExpandableIconLink,
} from "@/components/shared/expandable-icon-action"

/**
 * Hand-off key between the check result action bar (writer) and the report
 * form (reader). Keep the two sides in sync.
 */
export const REPORT_PREFILL_KEY = "scamshield.report-prefill"

/** Payload stored in `sessionStorage` right before navigating to the report. */
export interface ReportPrefillDraft {
  scanId: string
  checkId: number
  inputType?: string | null
  targetIdentifier?: string | null
  reportedMessage?: string | null
  description?: string | null
  savedAt: string
}

/**
 * Hand-off key between the check result action bar (writer) and the dispute
 * form (reader). Keep the two sides in sync.
 */
export const DISPUTE_PREFILL_KEY = "scamshield.dispute-prefill"

/** Payload stored in `sessionStorage` right before navigating to the dispute. */
export interface DisputePrefillDraft {
  scanId: string
  checkId: number
  inputType?: string | null
  indicatorValue?: string | null
  savedAt: string
}

interface ScamActionBarProps {
  /** Backend AI scan id (`SCAN-...`), used in the deep-link query string. */
  scanId: string
  /** Numeric backend check id, needed to hydrate the report prefill. */
  checkId: number
  /** `guest` hides every `/user/...` action and offers sign-up instead. */
  mode: "guest" | "user"
  /** Optional context used to prefill the report form. */
  inputType?: string | null
  /** Optional checked target (phone number, link, bank account). */
  targetIdentifier?: string | null
  /** Optional raw content the user submitted to the checker. */
  reportedMessage?: string | null
  /** Optional short description derived from the real verdict. */
  description?: string | null
  /** Drives single-primary CTA weighting (e.g. elevate Report on high-risk scans). */
  riskLevel?: RiskLevel
  decidedByStage?: string
  matchedIndicator?: MatchedIndicatorInfo | null
  /** Optional callback for quick loop back to a fresh check. */
  onReset?: () => void
}

type ShareFeedback = { tone: "success" | "error"; message: string } | null

async function copyToClipboard(value: string) {
  try {
    if (typeof navigator.clipboard?.writeText !== "function") return false
    await navigator.clipboard.writeText(value)
    return true
  } catch {
    return false
  }
}

function isAbortError(error: unknown) {
  return error instanceof Error && error.name === "AbortError"
}

const primaryActionClass =
  "inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-full bg-primary px-5 text-xs font-semibold text-primary-foreground shadow-xs transition-[opacity,transform] duration-120 ease-[cubic-bezier(0.16,1,0.3,1)] hover:opacity-90 active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:cursor-progress disabled:opacity-60"

export function ScamActionBar({
  scanId,
  checkId,
  mode,
  inputType = null,
  targetIdentifier = null,
  reportedMessage = null,
  description = null,
  riskLevel,
  decidedByStage,
  matchedIndicator,
  onReset,
}: ScamActionBarProps) {
  const [sharing, setSharing] = useState(false)
  const [feedback, setFeedback] = useState<ShareFeedback>(null)

  useEffect(() => {
    if (!feedback) return
    const timer = window.setTimeout(() => setFeedback(null), 4000)
    return () => window.clearTimeout(timer)
  }, [feedback])

  const handleShare = async () => {
    if (sharing) return
    setSharing(true)
    setFeedback(null)
    const url = window.location.href
    const shareData = {
      title: "Kết quả kiểm tra ScamShield",
      text: "Kết quả kiểm tra dấu hiệu lừa đảo trên ScamShield",
      url,
    }
    try {
      if (typeof navigator.share === "function") {
        await navigator.share(shareData)
        setFeedback({ tone: "success", message: "Đã mở bảng chia sẻ." })
        return
      }
      const copied = await copyToClipboard(url)
      setFeedback(
        copied
          ? { tone: "success", message: "Đã sao chép liên kết kết quả." }
          : {
              tone: "error",
              message:
                "Trình duyệt không cho phép sao chép tự động. Vui lòng sao chép liên kết trên thanh địa chỉ.",
            }
      )
    } catch (error) {
      if (isAbortError(error)) return
      const copied = await copyToClipboard(url)
      setFeedback(
        copied
          ? { tone: "success", message: "Đã sao chép liên kết kết quả." }
          : {
              tone: "error",
              message:
                "Không thể chia sẻ hoặc sao chép liên kết. Vui lòng thử lại.",
            }
      )
    } finally {
      setSharing(false)
    }
  }

  const handleReportClick = () => {
    if (mode !== "user") return
    const draft: ReportPrefillDraft = {
      scanId,
      checkId,
      inputType,
      targetIdentifier,
      reportedMessage,
      description,
      savedAt: new Date().toISOString(),
    }
    try {
      window.sessionStorage.setItem(REPORT_PREFILL_KEY, JSON.stringify(draft))
    } catch {
      // Private mode / quota errors: the report form still reads scanId from URL.
    }
  }

  const handleDisputeClick = () => {
    const draft: DisputePrefillDraft = {
      scanId,
      checkId,
      inputType: disputeInputType,
      indicatorValue: disputeValue,
      savedAt: new Date().toISOString(),
    }
    try {
      window.sessionStorage.setItem(DISPUTE_PREFILL_KEY, JSON.stringify(draft))
    } catch {
      // Private mode / quota errors: the dispute page still reads scanId from URL.
    }
  }

  const handleExportPdf = () => {
    window.print()
  }

  const hasRiskWarning = riskLevel === "DANGEROUS" || riskLevel === "SUSPICIOUS"
  const isBlacklistResult = decidedByStage === "BLACKLIST"
  const matchedInputType = isBlacklistResult
    ? (matchedIndicator?.type ?? inputType)
    : inputType
  const disputeInputType =
    matchedInputType === "DOMAIN" ? "URL" : matchedInputType
  const disputeValue = isBlacklistResult
    ? (matchedIndicator?.value ?? targetIdentifier)
    : targetIdentifier
  const showDispute =
    isBlacklistResult &&
    riskLevel === "DANGEROUS" &&
    Boolean(disputeValue) &&
    ["PHONE", "URL", "BANK_ACCOUNT"].includes(disputeInputType ?? "")
  const reportIsPrimary = mode === "user" && (hasRiskWarning || riskLevel === "UNKNOWN")

  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.18, delay: 0.08, ease: [0.16, 1, 0.3, 1] }}
      className="space-y-3"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          {mode === "user" ? (
            <>
              {(!isBlacklistResult || riskLevel !== "DANGEROUS") && (reportIsPrimary ? (
                <Link
                  href={`/user/reports/new?scanId=${encodeURIComponent(scanId)}`}
                  onClick={handleReportClick}
                  className={primaryActionClass}
                >
                  <Megaphone aria-hidden="true" size={15} weight="bold" />
                  <span>Gửi báo cáo</span>
                </Link>
              ) : (
                <ExpandableIconLink
                  href={`/user/reports/new?scanId=${encodeURIComponent(scanId)}`}
                  onClick={handleReportClick}
                  icon={
                    <Megaphone aria-hidden="true" size={16} weight="bold" />
                  }
                  label="Gửi báo cáo"
                  expanded
                  variant="outline"
                />
              ))}

              {showDispute && (
                <ExpandableIconLink
                  href={`/user/disputes?scanId=${encodeURIComponent(scanId)}`}
                  onClick={handleDisputeClick}
                  icon={<Scales aria-hidden="true" size={16} weight="bold" />}
                  label="Khiếu nại"
                  expanded
                  variant="primary"
                  className="min-h-11 bg-slate-950 px-5 text-sm text-white hover:bg-slate-800 dark:ring-1 dark:ring-white/30"
                />
              )}

              <ExpandableIconButton
                onClick={() => void handleShare()}
                disabled={sharing}
                aria-busy={sharing}
                expanded
                icon={
                  <ShareNetwork aria-hidden="true" size={16} weight="bold" />
                }
                label={sharing ? "Đang chia sẻ..." : "Chia sẻ"}
                variant="outline"
              />
            </>
          ) : (
            <>
              <Link href="/register" className={primaryActionClass}>
                <UserPlus aria-hidden="true" size={15} weight="bold" />
                <span>Đăng ký lưu kết quả</span>
              </Link>

              <ExpandableIconButton
                onClick={() => void handleShare()}
                disabled={sharing}
                aria-busy={sharing}
                expanded
                icon={
                  <ShareNetwork aria-hidden="true" size={16} weight="bold" />
                }
                label={sharing ? "Đang chia sẻ..." : "Chia sẻ"}
                variant="outline"
              />

              {showDispute && (
                <ExpandableIconLink
                  href={`/guest/dispute?scanId=${encodeURIComponent(scanId)}`}
                  onClick={handleDisputeClick}
                  icon={<Scales aria-hidden="true" size={16} weight="bold" />}
                  label="Khiếu nại"
                  expanded
                  variant="primary"
                  className="min-h-11 bg-slate-950 px-5 text-sm text-white hover:bg-slate-800 dark:ring-1 dark:ring-white/30"
                />
              )}

              <ExpandableIconLink
                href="/login"
                icon={<SignIn aria-hidden="true" size={16} weight="bold" />}
                label="Đăng nhập"
                expanded
                variant="outline"
              />
            </>
          )}

          <ExpandableIconButton
            onClick={handleExportPdf}
            icon={<FilePdf aria-hidden="true" size={16} weight="bold" />}
            label="Xuất PDF"
            expanded
            variant="outline"
          />
        </div>

        {onReset && (
          <ExpandableIconButton
            onClick={onReset}
            icon={
              <ArrowCounterClockwise
                aria-hidden="true"
                size={16}
                weight="bold"
              />
            }
            label="Kiểm tra mới"
            expanded
            variant="ghost"
          />
        )}
      </div>

      <AnimatePresence initial={false}>
        {feedback && (
          <motion.p
            role="status"
            aria-live="polite"
            initial={{ opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.14 }}
            className={cn(
              "flex items-center gap-1.5 text-xs font-medium",
              feedback.tone === "success"
                ? "text-emerald-700 dark:text-emerald-400"
                : "text-rose-700 dark:text-rose-400"
            )}
          >
            {feedback.tone === "success" ? (
              <Check aria-hidden="true" size={14} weight="bold" />
            ) : (
              <WarningCircle aria-hidden="true" size={14} weight="fill" />
            )}
            <span>{feedback.message}</span>
          </motion.p>
        )}
      </AnimatePresence>

      {(showDispute || riskLevel === "UNKNOWN") && (
        <div className="flex items-start gap-3 rounded-lg border border-border/80 bg-muted/35 px-4 py-3 text-xs leading-relaxed text-muted-foreground dark:border-white/10">
          <Info
            aria-hidden="true"
            size={15}
            weight="bold"
            className="mt-0.5 shrink-0"
          />
          <p className="min-w-0 flex-1">
            {showDispute ? (
              <>
                <strong className="font-bold text-foreground">Bạn là chủ sở hữu hợp pháp?</strong>{" "}
                Chọn <strong className="font-bold text-foreground">Khiếu nại</strong> và gửi bằng chứng để được xem xét gỡ khỏi danh sách cảnh báo.
              </>
            ) : (
              <>
                <strong className="font-semibold text-foreground">Bạn có muốn gửi báo cáo?</strong>{" "}
                {mode === "user"
                  ? "Nếu có dấu hiệu đáng ngờ, hãy chọn Gửi báo cáo và đính kèm bằng chứng để được kiểm duyệt."
                  : "Nếu có dấu hiệu đáng ngờ, hãy đăng nhập để gửi báo cáo kèm bằng chứng."}
              </>
            )}
          </p>
        </div>
      )}
    </motion.div>
  )
}
