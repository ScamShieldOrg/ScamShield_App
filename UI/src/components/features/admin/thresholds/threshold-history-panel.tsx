"use client"

import { useState } from "react"
import {
  ArrowCounterClockwise,
  CheckCircle,
  ClockCounterClockwise,
} from "@phosphor-icons/react"
import { Button } from "@/components/ui/button"
import {
  actionLabel,
  formatAuditTime,
  formatAuditValue,
  UNKNOWN_ACTOR,
} from "@/components/features/admin/audit-logs/audit-log-data"
import type {
  AiThresholdActionType,
  AiThresholdVersionItem,
} from "@/features/admin/services/admin-ai-thresholds"
import { controlClass, Panel, Status } from "./governance-primitives"
import {
  formatThresholdValue,
  REASON_MAX_LENGTH,
  validateReason,
} from "./threshold-presets"
import type { AiThresholdsController } from "./use-ai-thresholds"

function actionTypeLabel(item: AiThresholdVersionItem): string {
  const map: Record<AiThresholdActionType, string> = {
    DEFAULT_SEED: "Khởi tạo mặc định",
    UPDATE: "Cập nhật ngưỡng",
    RESET_DEFAULT: "Khôi phục mặc định",
    ROLLBACK:
      item.sourceVersion !== null
        ? `Hoàn tác từ v${item.sourceVersion}`
        : "Hoàn tác phiên bản",
  }
  return map[item.actionType] ?? item.actionType
}

export function ThresholdHistoryPanel({
  controller,
}: {
  controller: AiThresholdsController
}) {
  const {
    state,
    auditLogs,
    auditError,
    submittingAction,
    rollbackToVersion,
    refreshAuditLogs,
  } = controller

  const [rollbackTarget, setRollbackTarget] = useState<number | null>(null)
  const [rollbackReason, setRollbackReason] = useState("")

  if (!state) return null

  const isBusy = submittingAction !== null
  const rollbackReasonError = validateReason(rollbackReason)

  function openRollback(version: number) {
    setRollbackTarget(version)
    setRollbackReason(`Hoàn tác về cấu hình phiên bản v${version}`)
  }

  async function confirmRollback(version: number) {
    const ok = await rollbackToVersion(version, rollbackReason)
    if (ok) {
      setRollbackTarget(null)
      setRollbackReason("")
    }
  }

  return (
    <div className="space-y-5">
      <Panel
        id="versions"
        title="Lịch sử phiên bản"
        description="Mỗi thay đổi tạo một phiên bản mới bất biến để truy vết và hoàn tác nhanh khi cần."
      >
        {state.versions.length === 0 ? (
          <p className="text-xs text-muted-foreground">
            Chưa có lịch sử phiên bản nào được ghi nhận.
          </p>
        ) : (
          <ol className="divide-y divide-border">
            {state.versions.map((item) => {
              const isRollingBackThis = rollbackTarget === item.version
              return (
                <li
                  key={item.version}
                  className="space-y-3 py-4 first:pt-0 last:pb-0"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-sm font-bold">
                          v{item.version}
                        </span>
                        <Status success={item.isActive}>
                          {item.isActive ? (
                            <>
                              <CheckCircle size={13} aria-hidden="true" />
                              Đang áp dụng
                            </>
                          ) : (
                            "Lưu trữ"
                          )}
                        </Status>
                        <Status>{actionTypeLabel(item)}</Status>
                      </div>
                      <p className="text-xs text-muted-foreground">
                        <time dateTime={item.createdAt}>
                          {formatAuditTime(item.createdAt)}
                        </time>{" "}
                        ·{" "}
                        <span className="font-medium text-foreground">
                          {item.changedByName ?? "Hệ thống"}
                        </span>
                      </p>
                    </div>

                    {!item.isActive && (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={isBusy}
                        onClick={() =>
                          isRollingBackThis
                            ? setRollbackTarget(null)
                            : openRollback(item.version)
                        }
                      >
                        <ArrowCounterClockwise aria-hidden="true" />
                        {isRollingBackThis
                          ? "Hủy hoàn tác"
                          : `Hoàn tác về v${item.version}`}
                      </Button>
                    )}
                  </div>

                  <dl className="grid gap-3 rounded-lg border border-border/80 bg-muted/25 p-3 text-xs sm:grid-cols-2">
                    <div>
                      <dt className="text-muted-foreground">
                        Tầng 1 (ViSoBERT)
                      </dt>
                      <dd className="mt-1 font-mono font-semibold tabular-nums">
                        τ_low = {formatThresholdValue(item.tier1TauLow)} ·
                        τ_high = {formatThresholdValue(item.tier1TauHigh)}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-muted-foreground">
                        Tầng 2 (Hội đồng AI)
                      </dt>
                      <dd className="mt-1 font-mono font-semibold tabular-nums">
                        LOW_RISK &lt;{" "}
                        {formatThresholdValue(item.tier2LowRiskThreshold)} ·
                        SCAM_RISK ≥{" "}
                        {formatThresholdValue(item.tier2ScamRiskThreshold)}
                      </dd>
                    </div>
                  </dl>

                  {item.reason && (
                    <p className="text-xs leading-5 break-words text-muted-foreground">
                      <span className="font-medium text-foreground">
                        Lý do:{" "}
                      </span>
                      {item.reason}
                    </p>
                  )}

                  {isRollingBackThis && !item.isActive && (
                    <div className="space-y-3 rounded-lg border border-amber-500/40 bg-amber-50/70 p-3.5 dark:bg-amber-950/30">
                      <p className="text-xs font-semibold text-foreground">
                        Xác nhận hoàn tác về cấu hình của phiên bản v
                        {item.version}
                      </p>
                      <label
                        htmlFor={`rollback-reason-${item.version}`}
                        className="block text-xs font-medium"
                      >
                        Lý do hoàn tác
                        <input
                          id={`rollback-reason-${item.version}`}
                          type="text"
                          maxLength={REASON_MAX_LENGTH}
                          value={rollbackReason}
                          onChange={(event) =>
                            setRollbackReason(event.target.value)
                          }
                          className={controlClass}
                        />
                      </label>
                      {rollbackReasonError && (
                        <p className="text-xs text-destructive">
                          {rollbackReasonError}
                        </p>
                      )}
                      <div className="flex flex-wrap items-center gap-2">
                        <Button
                          type="button"
                          size="sm"
                          disabled={isBusy || Boolean(rollbackReasonError)}
                          onClick={() => confirmRollback(item.version)}
                        >
                          {submittingAction === "rollback"
                            ? "Đang hoàn tác..."
                            : `Áp dụng hoàn tác v${item.version}`}
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          disabled={isBusy}
                          onClick={() => setRollbackTarget(null)}
                        >
                          Hủy
                        </Button>
                      </div>
                    </div>
                  )}
                </li>
              )
            })}
          </ol>
        )}
      </Panel>

      <Panel
        id="config-audit"
        title="Audit log cấu hình AI"
        description="Nhật ký thao tác trực tiếp từ hệ thống (AI_THRESHOLD_CONFIG), sắp xếp mới nhất trước."
        action={
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => void refreshAuditLogs()}
          >
            <ClockCounterClockwise aria-hidden="true" />
            Tải lại nhật ký
          </Button>
        }
      >
        {auditError ? (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-xs text-destructive">
            <span>{auditError}</span>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => void refreshAuditLogs()}
            >
              Thử lại
            </Button>
          </div>
        ) : auditLogs.length === 0 ? (
          <p className="text-xs text-muted-foreground">
            Chưa có bản ghi nhật ký thay đổi ngưỡng AI Pipeline nào.
          </p>
        ) : (
          <ol className="divide-y divide-border">
            {auditLogs.map((entry) => (
              <li
                key={entry.id}
                className="grid gap-2 py-4 first:pt-0 last:pb-0 md:grid-cols-[12rem_1fr]"
              >
                <div className="text-xs leading-5 text-muted-foreground">
                  <time dateTime={entry.createdAt} className="tabular-nums">
                    {formatAuditTime(entry.createdAt)}
                  </time>
                  <span className="block font-mono text-[11px]">
                    Log #{entry.id}
                    {entry.entityId !== null ? ` · v${entry.entityId}` : ""}
                  </span>
                </div>

                <div className="min-w-0 space-y-1.5">
                  <p className="text-sm font-semibold text-foreground">
                    {actionLabel(entry.action, entry.actionGroup)}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {entry.actorName ?? UNKNOWN_ACTOR}
                    {entry.actorUserId !== null
                      ? ` · ID ${entry.actorUserId}`
                      : ""}
                  </p>
                  {entry.reason && (
                    <p className="text-xs leading-5 break-words text-foreground">
                      {entry.reason}
                    </p>
                  )}

                  {(entry.previousValue !== null ||
                    entry.newValue !== null) && (
                    <details className="rounded-md border border-border bg-muted/25 p-2.5 text-xs">
                      <summary className="cursor-pointer font-medium text-muted-foreground hover:text-foreground">
                        Xem chi tiết giá trị trước / sau
                      </summary>
                      <div className="mt-2 grid gap-2 lg:grid-cols-2">
                        <div>
                          <p className="mb-1 text-[11px] font-semibold text-muted-foreground">
                            Giá trị trước
                          </p>
                          <pre className="overflow-x-auto rounded bg-background p-2 font-mono text-[11px] leading-4 text-foreground">
                            {formatAuditValue(entry.previousValue)}
                          </pre>
                        </div>
                        <div>
                          <p className="mb-1 text-[11px] font-semibold text-muted-foreground">
                            Giá trị sau
                          </p>
                          <pre className="overflow-x-auto rounded bg-background p-2 font-mono text-[11px] leading-4 text-foreground">
                            {formatAuditValue(entry.newValue)}
                          </pre>
                        </div>
                      </div>
                    </details>
                  )}
                </div>
              </li>
            ))}
          </ol>
        )}
      </Panel>
    </div>
  )
}
