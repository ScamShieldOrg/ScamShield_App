"use client"

import type { ReactNode, RefObject } from "react"
import {
  CheckCircle,
  CircleNotch,
  Medal,
  PaperPlaneTilt,
  ShieldCheck,
  WarningCircle,
} from "@phosphor-icons/react"
import { useScamCheckTheme } from "@/components/features/check/scam-check-theme"
import { cn } from "@/lib/utils"
import { ReportSubmissionError } from "./report-submission-error"

export function ReportSectionHeading({
  number,
  id,
  children,
}: {
  number: number
  id: string
  children: ReactNode
}) {
  const { theme } = useScamCheckTheme()
  return (
    <h2
      id={id}
      className="flex items-center gap-3 font-heading text-lg font-bold text-foreground sm:text-xl"
    >
      <span
        aria-hidden="true"
        className={cn(
          "grid size-8 shrink-0 place-items-center rounded-full border text-sm font-bold tabular-nums",
          theme.tier1Icon
        )}
      >
        {number}
      </span>
      {children}
    </h2>
  )
}

interface ReportConfirmationSectionProps {
  sectionClassName: string
  confirmationRef: RefObject<HTMLInputElement | null>
  confirmationMissing: boolean
  isConfirmed: boolean
  onConfirmChange: (checked: boolean) => void
  submitError: string | null
  isBusy: boolean
  isSuccess: boolean
  hasAttachments: boolean
  uploadProgress: number
}

export function ReportConfirmationSection({
  sectionClassName,
  confirmationRef,
  confirmationMissing,
  isConfirmed,
  onConfirmChange,
  submitError,
  isBusy,
  isSuccess,
  hasAttachments,
  uploadProgress,
}: ReportConfirmationSectionProps) {
  const { theme } = useScamCheckTheme()

  return (
    <section
      id="report-confirmation"
      tabIndex={-1}
      aria-labelledby="report-confirmation-heading"
      className={sectionClassName}
    >
      <ReportSectionHeading number={3} id="report-confirmation-heading">
        Xác nhận và gửi
      </ReportSectionHeading>

      <div className="space-y-2 rounded-lg bg-muted/35 p-3.5 text-xs">
        <div className="flex items-start gap-2 text-emerald-800 dark:text-emerald-300">
          <ShieldCheck
            aria-hidden="true"
            size={16}
            weight="fill"
            className="mt-0.5 shrink-0"
          />
          <span>
            Báo cáo sẽ được kiểm duyệt độc lập trước khi cảnh báo cộng đồng.
          </span>
        </div>
        <div className="flex items-start gap-2 text-muted-foreground">
          <Medal
            aria-hidden="true"
            size={16}
            weight="fill"
            className="mt-0.5 shrink-0 text-amber-600 dark:text-amber-400"
          />
          <span>
            Báo cáo được xác thực giúp bạn nhận{" "}
            <strong className="font-semibold text-foreground">
              50 điểm uy tín
            </strong>{" "}
            và nâng thứ hạng.
          </span>
        </div>
      </div>

      <label className="flex min-h-11 cursor-pointer items-center gap-3 rounded-lg border border-border bg-muted/30 px-3 py-2 text-sm font-semibold text-foreground has-[:checked]:border-primary/50">
        <input
          ref={confirmationRef}
          type="checkbox"
          required
          aria-invalid={confirmationMissing}
          aria-describedby={
            confirmationMissing ? "report-confirmation-error" : undefined
          }
          checked={isConfirmed}
          onChange={(e) => onConfirmChange(e.target.checked)}
          className="size-5 shrink-0 accent-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
        />
        <span>Tôi xác nhận thông tin cung cấp là trung thực.</span>
      </label>
      {confirmationMissing && (
        <p
          id="report-confirmation-error"
          className="text-xs font-medium text-rose-700 dark:text-rose-300"
        >
          Vui lòng xác nhận thông tin cung cấp là trung thực.
        </p>
      )}

      {submitError && (
        <div
          role="alert"
          className="flex items-start gap-3 rounded-xl border border-red-200 border-l-4 border-l-red-600 bg-red-50 px-3 py-3.5 text-red-950 sm:px-4 dark:border-red-900 dark:border-l-red-400 dark:bg-red-950/40 dark:text-red-100"
        >
          <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-red-100 text-red-700 dark:bg-red-900/70 dark:text-red-200">
            <WarningCircle size={21} weight="fill" aria-hidden="true" />
          </span>
          <div className="min-w-0 text-sm leading-relaxed">
            <p className="font-bold">Không thể gửi báo cáo</p>
            <p className="mt-0.5 [overflow-wrap:anywhere]">
              <ReportSubmissionError message={submitError} />
            </p>
          </div>
        </div>
      )}
      <div className="flex flex-wrap items-center gap-3 border-t border-border pt-4 sm:justify-end">
        <button
          type="submit"
          disabled={isBusy}
          className={cn(
            "inline-flex min-h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-full px-6 py-2.5 text-sm font-bold transition-[background-color,color,opacity,transform] duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50 motion-reduce:transition-none sm:w-auto",
            theme.ctaButton
          )}
        >
          {isBusy ? (
            <>
              <CircleNotch
                size={16}
                aria-hidden="true"
                className="motion-safe:animate-spin"
              />
              <span>Đang gửi báo cáo...</span>
            </>
          ) : (
            <>
              <PaperPlaneTilt aria-hidden="true" size={16} weight="fill" />
              <span>Gửi báo cáo</span>
            </>
          )}
        </button>

        {isSuccess && (
          <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-emerald-700 dark:text-emerald-400">
            <CheckCircle aria-hidden="true" size={18} weight="fill" />
            <span>Gửi báo cáo thành công!</span>
          </span>
        )}
      </div>

      {isBusy && hasAttachments && (
        <div
          role="status"
          className="space-y-1.5 text-xs text-muted-foreground tabular-nums"
        >
          <span>
            {uploadProgress < 100
              ? `Đang tải tệp đính kèm: ${uploadProgress}%`
              : "Đã tải tệp. Đang lưu báo cáo, vui lòng chờ..."}
          </span>
          <div
            role="progressbar"
            aria-label="Tiến độ tải tệp đính kèm"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={uploadProgress}
            className="h-1.5 overflow-hidden rounded-full bg-muted"
          >
            <div
              className="h-full origin-left rounded-full bg-primary transition-transform duration-150"
              style={{
                transform: `scaleX(${Math.min(100, Math.max(0, uploadProgress)) / 100})`,
              }}
            />
          </div>
        </div>
      )}
    </section>
  )
}
