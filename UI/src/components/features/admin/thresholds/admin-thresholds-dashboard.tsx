"use client"

import {
  ArrowsClockwise,
  CheckCircle,
  WarningCircle,
} from "@phosphor-icons/react"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"
import { CouncilRagSettings } from "./council-rag-settings"
import { Status } from "./governance-primitives"
import {
  ActiveThresholdSummary,
  ThresholdEditorPanel,
} from "./threshold-editor-panel"
import { ThresholdHistoryPanel } from "./threshold-history-panel"
import { ThresholdPreviewPanel } from "./threshold-preview-panel"
import { useAiThresholds } from "./use-ai-thresholds"

const NAV_ITEMS = [
  ["active-config", "Cấu hình hiện hành"],
  ["threshold-editor", "Chỉnh sửa ngưỡng"],
  ["threshold-preview", "Thử nghiệm nhanh"],
  ["versions", "Lịch sử phiên bản"],
  ["config-audit", "Audit log"],
] as const

export function AdminThresholdsDashboard() {
  const controller = useAiThresholds()
  const { state, loading, refreshing, error, notice, reload, retryLoad } =
    controller

  return (
    <div className="mx-auto max-w-[1800px] space-y-5">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="mb-1 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
            Quản trị mô hình AI
          </p>
          <h1 className="font-heading text-xl font-bold tracking-tight sm:text-2xl">
            Mô hình AI & ngưỡng quyết định
          </h1>
          <p className="mt-1 text-xs leading-5 text-muted-foreground">
            Quản trị trực tiếp ngưỡng định tuyến Tier-1 (ViSoBERT) và ngưỡng
            phán quyết Tier-2 (Hội đồng AI), kèm thử nghiệm nhanh và hoàn tác
            theo phiên bản.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {loading ? (
            <Status>Đang tải cấu hình AI...</Status>
          ) : error && !state ? (
            <Status>
              <WarningCircle
                size={15}
                aria-hidden="true"
                className="text-destructive"
              />
              Lỗi kết nối AI Pipeline
            </Status>
          ) : (
            <Status success>
              <CheckCircle size={15} aria-hidden="true" />
              Đang đồng bộ AI Pipeline
            </Status>
          )}

          {state && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={refreshing}
              onClick={reload}
            >
              <ArrowsClockwise
                aria-hidden="true"
                className={cn(refreshing && "animate-spin")}
              />
              {refreshing ? "Đang đồng bộ..." : "Làm mới"}
            </Button>
          )}
        </div>
      </header>

      {state && (
        <nav
          aria-label="Các phần quản trị ngưỡng AI"
          className="flex flex-wrap gap-2"
        >
          {NAV_ITEMS.map(([id, label]) => (
            <a
              href={`#${id}`}
              key={id}
              className="rounded-md border border-border bg-card px-3 py-2 text-xs font-medium hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring"
            >
              {label}
            </a>
          ))}
        </nav>
      )}

      {notice && (
        <div
          role="status"
          aria-live="polite"
          className={cn(
            "flex items-center gap-2 rounded-lg border px-4 py-3 text-xs font-medium",
            notice.tone === "success"
              ? "border-emerald-600/30 bg-emerald-50 text-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-200"
              : "border-destructive/40 bg-destructive/10 text-destructive"
          )}
        >
          {notice.tone === "success" ? (
            <CheckCircle size={16} aria-hidden="true" className="shrink-0" />
          ) : (
            <WarningCircle size={16} aria-hidden="true" className="shrink-0" />
          )}
          <span>{notice.text}</span>
        </div>
      )}

      {loading && !state ? (
        <div className="space-y-4">
          <div className="h-44 animate-pulse rounded-xl border border-border bg-card/70" />
          <div className="grid gap-5 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
            <div className="h-96 animate-pulse rounded-xl border border-border bg-card/70" />
            <div className="h-96 animate-pulse rounded-xl border border-border bg-card/70" />
          </div>
        </div>
      ) : error && !state ? (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-destructive/40 bg-destructive/10 p-5"
        >
          <div className="space-y-1">
            <p className="text-sm font-semibold text-destructive">
              Không thể tải cấu hình ngưỡng AI Pipeline
            </p>
            <p className="text-xs leading-5 text-destructive/90">{error}</p>
          </div>
          <Button type="button" variant="outline" onClick={retryLoad}>
            Thử lại
          </Button>
        </div>
      ) : state ? (
        <>
          {error && (
            <div
              role="alert"
              className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-destructive/40 bg-destructive/10 px-4 py-3 text-xs text-destructive"
            >
              <span>{error}</span>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={reload}
              >
                Thử lại
              </Button>
            </div>
          )}

          <ActiveThresholdSummary controller={controller} />

          <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
            <ThresholdEditorPanel controller={controller} />
            <ThresholdPreviewPanel controller={controller} />
          </div>

          <ThresholdHistoryPanel controller={controller} />

          <details className="rounded-xl border border-border bg-card p-4 sm:p-5">
            <summary className="cursor-pointer rounded-md text-sm font-semibold focus-visible:outline-2 focus-visible:outline-ring">
              Tham khảo kiến trúc · Hội đồng AI & RAG
            </summary>
            <p className="my-4 text-xs leading-5 text-muted-foreground">
              Thông số phân loại Tầng 2 được cập nhật theo cấu hình đang áp dụng
              và các tham số hiệu chuẩn đang khóa trên AI Pipeline.
            </p>
            <CouncilRagSettings
              activeThresholds={state.active}
              lockedCalibration={state.lockedCalibration}
            />
          </details>
        </>
      ) : null}
    </div>
  )
}
