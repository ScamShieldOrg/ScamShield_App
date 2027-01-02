"use client"

import { useState } from "react"
import {
  ArrowCounterClockwise,
  CheckCircle,
  LockSimple,
  SlidersHorizontal,
  Warning,
  WarningCircle,
} from "@phosphor-icons/react"
import { Button } from "@/components/ui/button"
import { formatAuditTime } from "@/components/features/admin/audit-logs/audit-log-data"
import { cn } from "@/lib/utils"
import { controlClass, Facts, Panel, Status } from "./governance-primitives"
import {
  formatThresholdValue,
  REASON_MAX_LENGTH,
  REASON_MIN_LENGTH,
  THRESHOLD_PRESETS,
  validateReason,
} from "./threshold-presets"
import { ThresholdRangeBar } from "./threshold-range-bar"
import type { AiThresholdsController } from "./use-ai-thresholds"

const DEFAULT_RESET_REASON = "Khôi phục về ngưỡng mặc định đã hiệu chuẩn"

export function ActiveThresholdSummary({
  controller,
}: {
  controller: AiThresholdsController
}) {
  const { state } = controller
  if (!state) return null

  const { active, lockedCalibration, policyVersion, isDefault } = state

  return (
    <Panel
      id="active-config"
      title="Cấu hình đang áp dụng"
      description="Thông số ngưỡng đang đồng bộ trực tiếp với AI Pipeline trong môi trường vận hành."
      action={
        <div className="flex flex-wrap items-center gap-2">
          <Status success={isDefault}>
            {isDefault ? (
              <>
                <CheckCircle size={14} aria-hidden="true" />
                Mặc định hiệu chuẩn
              </>
            ) : (
              <>
                <SlidersHorizontal size={14} aria-hidden="true" />
                Đã tùy chỉnh
              </>
            )}
          </Status>
        </div>
      }
    >
      <Facts
        items={[
          ["Phiên bản cấu hình", `v${active.version}`],
          ["Chính sách (Policy)", policyVersion],
          ["Mô hình Tier-1", lockedCalibration.tier1ModelVersion],
          [
            "Temperature (Khóa)",
            `T = ${formatThresholdValue(lockedCalibration.tier1Temperature)}`,
          ],
        ]}
      />

      <div className="mt-5 grid gap-4 lg:grid-cols-2">
        <div className="rounded-lg border border-border bg-muted/20 p-3.5">
          <ThresholdRangeBar
            variant="tier1"
            title="Tầng 1 · Định tuyến ViSoBERT hiện hành"
            low={active.tier1TauLow}
            high={active.tier1TauHigh}
            compact
          />
        </div>
        <div className="rounded-lg border border-border bg-muted/20 p-3.5">
          <ThresholdRangeBar
            variant="tier2"
            title="Tầng 2 · Ngưỡng Hội đồng AI hiện hành"
            low={active.tier2LowRiskThreshold}
            high={active.tier2ScamRiskThreshold}
            compact
          />
        </div>
      </div>

      <p className="mt-4 text-xs leading-5 text-muted-foreground">
        Cập nhật lúc{" "}
        <time dateTime={active.createdAt} className="font-medium text-foreground">
          {formatAuditTime(active.createdAt)}
        </time>{" "}
        bởi{" "}
        <span className="font-medium text-foreground">
          {active.changedByName ?? "Hệ thống"}
        </span>
        {active.reason ? ` · Lý do: ${active.reason}` : ""}
      </p>
    </Panel>
  )
}

export function ThresholdEditorPanel({
  controller,
}: {
  controller: AiThresholdsController
}) {
  const {
    state,
    draft,
    parsedDraft,
    isDirty,
    numericError,
    validationError,
    deviationWarnings,
    activePresetId,
    confirmed,
    submittingAction,
    setConfirmed,
    updateField,
    setReason,
    applyPreset,
    resetDraftToActive,
    applyChanges,
    resetToDefault,
  } = controller

  const [showResetConfirm, setShowResetConfirm] = useState(false)
  const [resetReason, setResetReason] = useState(DEFAULT_RESET_REASON)

  if (!state) return null

  const { bounds, lockedCalibration, isDefault } = state
  const isBusy = submittingAction !== null
  const resetReasonError = validateReason(resetReason)
  const canSubmit =
    isDirty && !validationError && confirmed && !isBusy && parsedDraft !== null

  const previewTier1Low =
    parsedDraft?.tier1TauLow ?? state.active.tier1TauLow
  const previewTier1High =
    parsedDraft?.tier1TauHigh ?? state.active.tier1TauHigh
  const previewTier2Low =
    parsedDraft?.tier2LowRiskThreshold ?? state.active.tier2LowRiskThreshold
  const previewTier2High =
    parsedDraft?.tier2ScamRiskThreshold ?? state.active.tier2ScamRiskThreshold

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    await applyChanges()
  }

  async function handleConfirmReset() {
    const ok = await resetToDefault(resetReason)
    if (ok) {
      setShowResetConfirm(false)
      setResetReason(DEFAULT_RESET_REASON)
    }
  }

  return (
    <Panel
      id="threshold-editor"
      title="Chỉnh sửa ngưỡng quyết định"
      description="Điều chỉnh ngưỡng định tuyến Tầng 1 và ngưỡng phán quyết Tầng 2 trong biên độ an toàn."
      action={
        isDirty ? (
          <Status>Chưa lưu thay đổi</Status>
        ) : (
          <Status success>Khớp cấu hình hiện hành</Status>
        )
      }
    >
      <div className="space-y-5">
        <div>
          <p className="text-xs font-semibold text-foreground">
            Bộ cấu hình gợi ý nhanh
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            Chọn nhanh mức ngưỡng theo mục tiêu vận hành, sau đó kiểm tra trên
            mẫu thử trước khi áp dụng.
          </p>
          <div className="mt-2.5 flex flex-wrap gap-2">
            {THRESHOLD_PRESETS.map((preset) => {
              const selected = activePresetId === preset.id
              return (
                <button
                  key={preset.id}
                  type="button"
                  disabled={isBusy}
                  aria-pressed={selected}
                  title={preset.description}
                  onClick={() => applyPreset(preset.id)}
                  className={cn(
                    "rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-ring disabled:opacity-50",
                    selected
                      ? "border-emerald-600 bg-emerald-50 text-emerald-900 dark:border-emerald-500/70 dark:bg-emerald-950/70 dark:text-emerald-200"
                      : "border-border bg-background text-foreground hover:bg-muted"
                  )}
                >
                  {preset.label}
                </button>
              )
            })}
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-5" noValidate>
          <fieldset disabled={isBusy} className="space-y-5">
            <legend className="sr-only">
              Thông số ngưỡng Tầng 1 và Tầng 2
            </legend>

            <div className="space-y-4 rounded-lg border border-border p-4">
              <div>
                <h3 className="font-heading text-sm font-semibold">
                  Tầng 1 · Định tuyến Tier-1 lên Tier-2 (ViSoBERT)
                </h3>
                <p className="mt-1 text-xs leading-5 text-muted-foreground">
                  Xác suất dưới τ_low kết luận nhanh LOW_RISK; trên τ_high kết
                  luận nhanh SCAM_RISK; ở giữa chuyển lên Hội đồng AI Tầng 2.
                  Khoảng cách tối thiểu:{" "}
                  <span className="font-mono font-medium">
                    {formatThresholdValue(bounds.tier1MinGap)}
                  </span>
                  .
                </p>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <label
                  htmlFor="tier1-tau-low"
                  className="min-w-0 text-xs font-semibold"
                >
                  Ngưỡng thấp Tầng 1 (τ_low)
                  <input
                    id="tier1-tau-low"
                    type="number"
                    inputMode="decimal"
                    step="0.01"
                    min={bounds.tier1TauLowMin}
                    max={bounds.tier1TauLowMax}
                    value={draft.tier1TauLow}
                    onChange={(event) =>
                      updateField("tier1TauLow", event.target.value)
                    }
                    className={controlClass}
                    aria-invalid={Boolean(numericError)}
                  />
                  <span className="mt-1 block text-[11px] font-normal text-muted-foreground">
                    Biên cho phép: {formatThresholdValue(bounds.tier1TauLowMin)}{" "}
                    – {formatThresholdValue(bounds.tier1TauLowMax)} (mặc định{" "}
                    {formatThresholdValue(state.defaults.tier1TauLow)})
                  </span>
                </label>

                <label
                  htmlFor="tier1-tau-high"
                  className="min-w-0 text-xs font-semibold"
                >
                  Ngưỡng cao Tầng 1 (τ_high)
                  <input
                    id="tier1-tau-high"
                    type="number"
                    inputMode="decimal"
                    step="0.01"
                    min={bounds.tier1TauHighMin}
                    max={bounds.tier1TauHighMax}
                    value={draft.tier1TauHigh}
                    onChange={(event) =>
                      updateField("tier1TauHigh", event.target.value)
                    }
                    className={controlClass}
                    aria-invalid={Boolean(numericError)}
                  />
                  <span className="mt-1 block text-[11px] font-normal text-muted-foreground">
                    Biên cho phép:{" "}
                    {formatThresholdValue(bounds.tier1TauHighMin)} –{" "}
                    {formatThresholdValue(bounds.tier1TauHighMax)} (mặc định{" "}
                    {formatThresholdValue(state.defaults.tier1TauHigh)})
                  </span>
                </label>
              </div>

              <ThresholdRangeBar
                variant="tier1"
                title="Phân vùng dự kiến Tầng 1"
                low={previewTier1Low}
                high={previewTier1High}
                compact
              />
            </div>

            <div className="space-y-4 rounded-lg border border-border p-4">
              <div>
                <h3 className="font-heading text-sm font-semibold">
                  Tầng 2 · Ngưỡng phân loại 3 nhãn (Hội đồng AI)
                </h3>
                <p className="mt-1 text-xs leading-5 text-muted-foreground">
                  Điểm dưới ngưỡng LOW_RISK phân loại an toàn; từ ngưỡng
                  SCAM_RISK trở lên phân loại lừa đảo; vùng giữa trả UNKNOWN.
                  Khoảng cách tối thiểu:{" "}
                  <span className="font-mono font-medium">
                    {formatThresholdValue(bounds.tier2MinGap)}
                  </span>
                  .
                </p>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <label
                  htmlFor="tier2-low-risk"
                  className="min-w-0 text-xs font-semibold"
                >
                  Ngưỡng LOW_RISK Tầng 2
                  <input
                    id="tier2-low-risk"
                    type="number"
                    inputMode="decimal"
                    step="0.01"
                    min={bounds.tier2LowRiskMin}
                    max={bounds.tier2LowRiskMax}
                    value={draft.tier2LowRiskThreshold}
                    onChange={(event) =>
                      updateField("tier2LowRiskThreshold", event.target.value)
                    }
                    className={controlClass}
                    aria-invalid={Boolean(numericError)}
                  />
                  <span className="mt-1 block text-[11px] font-normal text-muted-foreground">
                    Biên cho phép: {formatThresholdValue(bounds.tier2LowRiskMin)}{" "}
                    – {formatThresholdValue(bounds.tier2LowRiskMax)} (mặc định{" "}
                    {formatThresholdValue(state.defaults.tier2LowRiskThreshold)}
                    )
                  </span>
                </label>

                <label
                  htmlFor="tier2-scam-risk"
                  className="min-w-0 text-xs font-semibold"
                >
                  Ngưỡng SCAM_RISK Tầng 2
                  <input
                    id="tier2-scam-risk"
                    type="number"
                    inputMode="decimal"
                    step="0.01"
                    min={bounds.tier2ScamRiskMin}
                    max={bounds.tier2ScamRiskMax}
                    value={draft.tier2ScamRiskThreshold}
                    onChange={(event) =>
                      updateField("tier2ScamRiskThreshold", event.target.value)
                    }
                    className={controlClass}
                    aria-invalid={Boolean(numericError)}
                  />
                  <span className="mt-1 block text-[11px] font-normal text-muted-foreground">
                    Biên cho phép:{" "}
                    {formatThresholdValue(bounds.tier2ScamRiskMin)} –{" "}
                    {formatThresholdValue(bounds.tier2ScamRiskMax)} (mặc định{" "}
                    {formatThresholdValue(
                      state.defaults.tier2ScamRiskThreshold
                    )}
                    )
                  </span>
                </label>
              </div>

              <ThresholdRangeBar
                variant="tier2"
                title="Phân vùng dự kiến Tầng 2"
                low={previewTier2Low}
                high={previewTier2High}
                compact
              />
            </div>

            <div className="rounded-lg border border-border bg-muted/30 p-3.5 text-xs">
              <p className="flex items-center gap-1.5 font-semibold text-foreground">
                <LockSimple size={15} aria-hidden="true" />
                Tham số hiệu chuẩn được khóa bảo vệ
              </p>
              <p className="mt-1 leading-5 text-muted-foreground">
                Temperature scaling (
                <span className="font-mono text-foreground">
                  T = {formatThresholdValue(lockedCalibration.tier1Temperature)}
                </span>
                ), cơ chế phủ quyết của Public Defender (giảm tối đa{" "}
                <span className="font-mono text-foreground">
                  {formatThresholdValue(lockedCalibration.tier2DefenderMaxVeto)}
                </span>
                , độ tin cậy tối thiểu{" "}
                <span className="font-mono text-foreground">
                  {formatThresholdValue(
                    lockedCalibration.tier2DefenderMinConfidence
                  )}
                </span>
                ), ngưỡng đồng thuận SCAM_RISK (
                <span className="font-mono text-foreground">
                  {formatThresholdValue(
                    lockedCalibration.tier2UnanimousScamThreshold
                  )}
                </span>
                ) và bộ luật bảo vệ URL/an toàn luôn được khóa cố định để bảo
                toàn độ hiệu chuẩn của mô hình.
              </p>
            </div>

            {numericError && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-lg border border-destructive/40 bg-destructive/10 p-3 text-xs leading-5 text-destructive"
              >
                <WarningCircle
                  size={16}
                  aria-hidden="true"
                  className="mt-0.5 shrink-0"
                />
                <span>{numericError}</span>
              </div>
            )}

            {!numericError && deviationWarnings.length > 0 && (
              <div
                role="status"
                className="rounded-lg border border-amber-500/40 bg-amber-50 p-3.5 text-xs text-amber-950 dark:bg-amber-950/35 dark:text-amber-200"
              >
                <p className="flex items-center gap-1.5 font-semibold">
                  <Warning size={15} aria-hidden="true" className="shrink-0" />
                  Cảnh báo độ lệch so với ngưỡng hiệu chuẩn
                </p>
                <ul className="mt-1.5 list-disc space-y-1 pl-5 leading-5">
                  {deviationWarnings.map((warning) => (
                    <li key={warning}>{warning}</li>
                  ))}
                </ul>
              </div>
            )}

            <div className="space-y-3">
              <label
                htmlFor="threshold-change-reason"
                className="block text-xs font-semibold"
              >
                Lý do thay đổi <span className="text-destructive">*</span>
                <textarea
                  id="threshold-change-reason"
                  rows={3}
                  minLength={REASON_MIN_LENGTH}
                  maxLength={REASON_MAX_LENGTH}
                  value={draft.reason}
                  onChange={(event) => setReason(event.target.value)}
                  className={controlClass}
                  placeholder="Ví dụ: Hạ τ_low để giảm lọt tin nhắn giả mạo ngân hàng mới xuất hiện."
                />
                <span className="mt-1 flex items-center justify-between text-[11px] font-normal text-muted-foreground">
                  <span>
                    Bắt buộc {REASON_MIN_LENGTH}–{REASON_MAX_LENGTH} ký tự, lưu
                    vào lịch sử phiên bản và audit log.
                  </span>
                  <span className="font-mono tabular-nums">
                    {draft.reason.trim().length}/{REASON_MAX_LENGTH}
                  </span>
                </span>
              </label>

              {!numericError && validationError && isDirty && (
                <p className="text-xs text-destructive" aria-live="polite">
                  {validationError}
                </p>
              )}

              <label className="flex cursor-pointer items-start gap-2.5 rounded-lg border border-border bg-muted/20 p-3 text-xs leading-5">
                <input
                  type="checkbox"
                  checked={confirmed}
                  onChange={(event) => setConfirmed(event.target.checked)}
                  disabled={!isDirty || Boolean(validationError)}
                  className="mt-0.5 size-4 shrink-0 rounded border-input accent-emerald-600"
                />
                <span>
                  Tôi xác nhận đã kiểm tra tác động định tuyến và đồng ý áp dụng
                  ngay cấu hình ngưỡng này cho AI Pipeline.
                </span>
              </label>
            </div>
          </fieldset>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
            <div className="flex flex-wrap items-center gap-2">
              <Button type="submit" disabled={!canSubmit}>
                {submittingAction === "update"
                  ? "Đang áp dụng..."
                  : "Áp dụng cấu hình"}
              </Button>
              {isDirty && (
                <Button
                  type="button"
                  variant="ghost"
                  disabled={isBusy}
                  onClick={resetDraftToActive}
                >
                  Hủy thay đổi chưa lưu
                </Button>
              )}
            </div>

            <Button
              type="button"
              variant="outline"
              disabled={isDefault || isBusy}
              onClick={() => setShowResetConfirm((open) => !open)}
            >
              <ArrowCounterClockwise aria-hidden="true" />
              Khôi phục mặc định đã hiệu chuẩn
            </Button>
          </div>
        </form>

        {showResetConfirm && !isDefault && (
          <div className="space-y-3 rounded-lg border border-amber-500/40 bg-amber-50/70 p-4 dark:bg-amber-950/30">
            <p className="text-xs font-semibold text-foreground">
              Xác nhận khôi phục ngưỡng mặc định (Tầng 1:{" "}
              {formatThresholdValue(state.defaults.tier1TauLow)} /{" "}
              {formatThresholdValue(state.defaults.tier1TauHigh)} · Tầng 2:{" "}
              {formatThresholdValue(state.defaults.tier2LowRiskThreshold)} /{" "}
              {formatThresholdValue(state.defaults.tier2ScamRiskThreshold)})
            </p>
            <label
              htmlFor="threshold-reset-reason"
              className="block text-xs font-medium"
            >
              Lý do khôi phục
              <input
                id="threshold-reset-reason"
                type="text"
                maxLength={REASON_MAX_LENGTH}
                value={resetReason}
                onChange={(event) => setResetReason(event.target.value)}
                className={controlClass}
              />
            </label>
            {resetReasonError && (
              <p className="text-xs text-destructive">{resetReasonError}</p>
            )}
            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                size="sm"
                disabled={isBusy || Boolean(resetReasonError)}
                onClick={handleConfirmReset}
              >
                {submittingAction === "reset"
                  ? "Đang khôi phục..."
                  : "Xác nhận khôi phục"}
              </Button>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                disabled={isBusy}
                onClick={() => setShowResetConfirm(false)}
              >
                Đóng
              </Button>
            </div>
          </div>
        )}
      </div>
    </Panel>
  )
}
