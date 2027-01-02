"use client"

import { useState } from "react"
import {
  Play,
  ShieldCheck,
  ShieldWarning,
  WarningCircle,
} from "@phosphor-icons/react"
import { Button } from "@/components/ui/button"
import type {
  AiTier1PreviewDecision,
  AiTier1Routing,
} from "@/features/admin/services/admin-ai-thresholds"
import { cn } from "@/lib/utils"
import { controlClass, Panel, Status } from "./governance-primitives"
import {
  formatThresholdPercent,
  formatThresholdValue,
} from "./threshold-presets"
import type { AiThresholdsController } from "./use-ai-thresholds"

const SAMPLE_MESSAGES: readonly { label: string; text: string }[] = [
  {
    label: "OTP ngân hàng hợp lệ",
    text: "Ma OTP giao dich cua quy khach la 482910. Hieu luc trong 2 phut. Tuyet doi khong chia se ma nay cho bat ky ai.",
  },
  {
    label: "Mạo danh ngân hàng + link lạ",
    text: "Tai khoan Vietcombank cua ban sap bi khoa do chua xac thuc sinh trac hoc. Truy cap ngay http://vcb-xacthuc-nhanh.xyz de cap nhat trong 30 phut.",
  },
  {
    label: "Tin nhắn mập mờ (cần Tier-2)",
    text: "Chao ban, ben minh co don hang giao tu kho nhung sai dia chi, ban nhan lai link theo doi hoac chuyen khoan phi giao lai 25.000d nhe.",
  },
]

const ROUTING_META: Record<
  AiTier1Routing,
  { label: string; badgeClass: string }
> = {
  TIER1_LOW_RISK: {
    label: "LOW_RISK (Nhanh)",
    badgeClass:
      "border-emerald-600/30 bg-emerald-50 text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-200",
  },
  ESCALATE_TIER2: {
    label: "Chuyển lên Tier-2",
    badgeClass:
      "border-amber-600/30 bg-amber-50 text-amber-900 dark:bg-amber-950/70 dark:text-amber-200",
  },
  TIER1_SCAM_RISK: {
    label: "SCAM_RISK (Nhanh)",
    badgeClass:
      "border-rose-600/30 bg-rose-50 text-rose-800 dark:bg-rose-950/70 dark:text-rose-200",
  },
}

const UNKNOWN_ROUTING_META = {
  badgeClass: "border-border bg-muted text-foreground",
}

function resolveRoutingMeta(routing: string): {
  label: string
  badgeClass: string
} {
  if (Object.hasOwn(ROUTING_META, routing)) {
    return ROUTING_META[routing as AiTier1Routing]
  }
  return {
    label: routing.trim() || "Không xác định",
    badgeClass: UNKNOWN_ROUTING_META.badgeClass,
  }
}

const PREVIEW_MESSAGE_MAX_LENGTH = 4000

function DecisionCard({
  title,
  decision,
  highlighted = false,
}: {
  title: string
  decision: AiTier1PreviewDecision
  highlighted?: boolean
}) {
  const meta = resolveRoutingMeta(decision.routing)
  return (
    <div
      className={cn(
        "space-y-2.5 rounded-lg border p-3.5 text-xs",
        highlighted
          ? "border-emerald-600/50 bg-emerald-50/40 dark:bg-emerald-950/20"
          : "border-border bg-muted/20"
      )}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="font-semibold text-foreground">{title}</p>
        <span className="font-mono text-[11px] text-muted-foreground tabular-nums">
          τ {formatThresholdValue(decision.tauLow)} /{" "}
          {formatThresholdValue(decision.tauHigh)}
        </span>
      </div>

      <div>
        <span
          className={cn(
            "inline-flex items-center rounded-md border px-2 py-1 text-[11px] font-semibold",
            meta.badgeClass
          )}
        >
          {meta.label}
        </span>
      </div>

      <dl className="space-y-1 text-[11px] text-muted-foreground">
        <div className="flex justify-between gap-2">
          <dt>Kết luận nhanh Tier-1:</dt>
          <dd className="font-mono font-medium text-foreground">
            {decision.fastpathVerdict ?? "Chuyển Hội đồng AI"}
          </dd>
        </div>
        <div className="flex justify-between gap-2">
          <dt>Guardrail can thiệp:</dt>
          <dd className="font-medium text-foreground">
            {decision.guardrailTriggered ? "Có" : "Không"}
          </dd>
        </div>
      </dl>

      {decision.guardrailTriggered && decision.guardrailReason && (
        <p className="rounded-md border border-amber-500/30 bg-amber-50/80 px-2.5 py-1.5 text-[11px] leading-4 text-amber-950 dark:bg-amber-950/40 dark:text-amber-200">
          {decision.guardrailReason}
        </p>
      )}
    </div>
  )
}

export function ThresholdPreviewPanel({
  controller,
}: {
  controller: AiThresholdsController
}) {
  const {
    state,
    tier1Error,
    preview,
    previewMessage,
    previewLoading,
    previewError,
    invalidatePreview,
    runPreview,
  } = controller

  const [message, setMessage] = useState(SAMPLE_MESSAGES[1].text)

  if (!state) return null

  const activePreview =
    preview && previewMessage === message.trim() ? preview : null

  function handleMessageChange(nextMessage: string) {
    setMessage(nextMessage)
    invalidatePreview()
  }

  async function handleRun(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    await runPreview(message)
  }

  return (
    <Panel
      id="threshold-preview"
      title="Thử nghiệm nhanh (Dry-run Tier-1)"
      description="Chạy phân loại trực tiếp bằng ViSoBERT để so sánh hướng định tuyến giữa cấu hình hiện tại và ngưỡng đang chỉnh."
      action={<Status>Không ghi DB</Status>}
    >
      <div className="space-y-4">
        <div>
          <p className="text-xs font-medium text-muted-foreground">
            Tin nhắn mẫu nhanh:
          </p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {SAMPLE_MESSAGES.map((sample) => (
              <button
                key={sample.label}
                type="button"
                disabled={previewLoading}
                onClick={() => handleMessageChange(sample.text)}
                className="rounded-md border border-border bg-background px-2.5 py-1 text-[11px] font-medium text-foreground transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring disabled:opacity-50"
              >
                {sample.label}
              </button>
            ))}
          </div>
        </div>

        <form onSubmit={handleRun} className="space-y-3">
          <label
            htmlFor="threshold-preview-message"
            className="block text-xs font-semibold"
          >
            Nội dung tin nhắn thử nghiệm
            <textarea
              id="threshold-preview-message"
              rows={4}
              maxLength={PREVIEW_MESSAGE_MAX_LENGTH}
              value={message}
              onChange={(event) => handleMessageChange(event.target.value)}
              className={controlClass}
              placeholder="Nhập hoặc dán nội dung tin nhắn cần kiểm tra định tuyến Tier-1..."
            />
            <span className="mt-1 flex items-center justify-between text-[11px] font-normal text-muted-foreground">
              <span>Tối đa {PREVIEW_MESSAGE_MAX_LENGTH} ký tự.</span>
              <span className="font-mono tabular-nums">
                {message.length}/{PREVIEW_MESSAGE_MAX_LENGTH}
              </span>
            </span>
          </label>

          <Button
            type="submit"
            className="w-full"
            disabled={
              previewLoading || !message.trim() || Boolean(tier1Error)
            }
          >
            <Play aria-hidden="true" weight="fill" />
            {previewLoading
              ? "Đang chấm điểm ViSoBERT..."
              : "Chạy thử với ViSoBERT"}
          </Button>
        </form>

        {tier1Error && (
          <p className="text-xs leading-5 text-destructive">
            Cần sửa lỗi ngưỡng Tầng 1 trước khi chạy thử: {tier1Error}
          </p>
        )}

        {previewError && (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-lg border border-destructive/40 bg-destructive/10 p-3 text-xs leading-5 text-destructive"
          >
            <WarningCircle
              size={16}
              aria-hidden="true"
              className="mt-0.5 shrink-0"
            />
            <span>{previewError}</span>
          </div>
        )}

        {activePreview && (
          <div className="space-y-4 border-t border-border pt-4">
            <div className="grid grid-cols-2 gap-3 rounded-lg border border-border bg-muted/20 p-3">
              <div>
                <p className="text-[11px] text-muted-foreground">
                  Xác suất lừa đảo (ViSoBERT)
                </p>
                <p className="mt-1 font-heading text-lg font-bold tabular-nums">
                  {formatThresholdPercent(activePreview.scamProbability)}
                </p>
                <p className="font-mono text-[11px] text-muted-foreground tabular-nums">
                  p = {activePreview.scamProbability.toFixed(4)}
                </p>
              </div>
              <div>
                <p className="text-[11px] text-muted-foreground">
                  Độ trễ & URL Threat
                </p>
                <p className="mt-1 font-heading text-lg font-bold tabular-nums">
                  {Math.round(activePreview.latencyMs)} ms
                </p>
                <p className="mt-0.5 inline-flex items-center gap-1 text-[11px]">
                  {activePreview.urlThreatMatch ? (
                    <span className="inline-flex items-center gap-1 font-semibold text-rose-700 dark:text-rose-300">
                      <ShieldWarning size={13} aria-hidden="true" />
                      Khớp URL nguy hại
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-muted-foreground">
                      <ShieldCheck size={13} aria-hidden="true" />
                      Không khớp URL nguy hại
                    </span>
                  )}
                </p>
              </div>
            </div>

            {activePreview.matchedCues.length > 0 && (
              <div>
                <p className="text-[11px] font-semibold text-muted-foreground">
                  Dấu hiệu phát hiện ({activePreview.matchedCues.length})
                </p>
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {activePreview.matchedCues.map((cue) => (
                    <span
                      key={cue}
                      className="rounded-md border border-border bg-muted px-2 py-0.5 font-mono text-[11px] text-foreground"
                    >
                      {cue}
                    </span>
                  ))}
                </div>
              </div>
            )}

            <div
              className={cn(
                "rounded-lg border px-3 py-2 text-xs font-medium",
                activePreview.routingChanged
                  ? "border-amber-500/40 bg-amber-50 text-amber-950 dark:bg-amber-950/35 dark:text-amber-200"
                  : "border-emerald-600/30 bg-emerald-50/70 text-emerald-900 dark:bg-emerald-950/35 dark:text-emerald-200"
              )}
            >
              {activePreview.routingChanged
                ? "Ngưỡng đang chỉnh làm thay đổi hướng định tuyến so với cấu hình hiện tại."
                : "Hướng định tuyến giữ nguyên so với cấu hình hiện tại."}
            </div>

            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-1 2xl:grid-cols-2">
              <DecisionCard
                title="Cấu hình hiện tại"
                decision={activePreview.currentDecision}
              />
              <DecisionCard
                title="Ngưỡng đang chỉnh"
                decision={activePreview.candidateDecision}
                highlighted={activePreview.routingChanged}
              />
            </div>
          </div>
        )}
      </div>
    </Panel>
  )
}
