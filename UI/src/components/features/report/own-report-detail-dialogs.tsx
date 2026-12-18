"use client"

import type { RefObject } from "react"
import { Check, CircleNotch } from "@phosphor-icons/react"
import { cn } from "@/lib/utils"
import type {
  OwnReportDetail,
  OwnReportEvidence,
} from "@/features/report/types/report.types"
import {
  buttonClass,
  secondaryButton,
  sectionIconClass,
} from "./own-report-detail-primitives"

interface OwnReportDetailDialogsProps {
  saveConfirmDialog: RefObject<HTMLDialogElement | null>
  discardEditDialog: RefObject<HTMLDialogElement | null>
  confirmDialog: RefObject<HTMLDialogElement | null>
  busy: boolean
  report: OwnReportDetail | null
  description: string
  categoryId: string
  region: string
  evidence: OwnReportEvidence[]
  redactions: Map<OwnReportEvidence, { file: File; url: string }>
  restores: Set<OwnReportEvidence>
  filesCount: number
  audioAttachmentChange?: "show" | "hide"
  themedPrimaryButton: string
  themedSecondaryButton: string
  onConfirmSave: () => void
  onConfirmDiscard: () => void
  onConfirmWithdraw: () => void
}

export function OwnReportDetailDialogs({
  saveConfirmDialog,
  discardEditDialog,
  confirmDialog,
  busy,
  report,
  description,
  categoryId,
  region,
  evidence,
  redactions,
  restores,
  filesCount,
  audioAttachmentChange,
  themedPrimaryButton,
  themedSecondaryButton,
  onConfirmSave,
  onConfirmDiscard,
  onConfirmWithdraw,
}: OwnReportDetailDialogsProps) {
  const changes: string[] = []
  if (report) {
    if (description.trim() !== (report.description ?? "").trim()) {
      changes.push("Cập nhật mô tả hành vi")
    }
    if (categoryId !== (report.categoryId?.toString() ?? "")) {
      changes.push("Thay đổi danh mục thủ đoạn")
    }
    if (region !== (report.regionCode ?? "")) {
      changes.push("Thay đổi tỉnh/thành xảy ra sự việc")
    }
    const removedCount = Math.max(0, report.evidences.length - evidence.length)
    if (removedCount > 0) {
      changes.push(`Bỏ ${removedCount} tệp minh chứng`)
    }
    if (audioAttachmentChange) {
      changes.push(audioAttachmentChange === "hide"
        ? "Xác nhận không đính kèm bản ghi âm"
        : "Đính kèm lại bản ghi âm vào báo cáo")
    }
    const editedCount = [...redactions.keys()].filter(
      (item) => !restores.has(item)
    ).length
    if (editedCount > 0) {
      changes.push(`Thay thế ${editedCount} ảnh đã chỉnh sửa`)
    }
    if (restores.size > 0) {
      changes.push(`Khôi phục ảnh gốc cho ${restores.size} minh chứng`)
    }
    if (filesCount > 0) {
      changes.push(`Thêm ${filesCount} tệp minh chứng mới`)
    }
  }

  return (
    <>
      <dialog
        ref={saveConfirmDialog}
        aria-labelledby="save-report-confirm-title"
        aria-describedby="save-report-confirm-description"
        onCancel={(event) => {
          if (busy) event.preventDefault()
        }}
        onClick={(event) => {
          if (event.target === saveConfirmDialog.current && !busy) {
            saveConfirmDialog.current.close()
          }
        }}
        className="fixed inset-0 m-auto w-[calc(100%-2rem)] max-w-md rounded-2xl border border-border bg-card p-6 text-foreground shadow-xl backdrop:bg-black/50"
      >
        <div className="space-y-4">
          <div className="flex items-start gap-3">
            <span className={sectionIconClass}>
              <Check size={19} weight="bold" aria-hidden="true" />
            </span>
            <div className="min-w-0 space-y-1">
              <h2
                id="save-report-confirm-title"
                className="font-heading text-lg leading-snug font-bold"
              >
                Xác nhận lưu thay đổi?
              </h2>
              <p
                id="save-report-confirm-description"
                className="text-sm leading-relaxed text-muted-foreground"
              >
                Nội dung và tệp minh chứng mới sẽ được cập nhật cho báo cáo này.
              </p>
            </div>
          </div>
          <div className="rounded-xl border border-border bg-muted/35 px-3.5 py-3">
            {changes.length > 0 ? (
              <ul className="space-y-1.5 text-sm text-foreground">
                {changes.map((label) => (
                  <li key={label} className="flex items-center gap-2">
                    <span
                      className="size-1.5 shrink-0 rounded-full bg-sky-600 dark:bg-sky-300"
                      aria-hidden="true"
                    />
                    <span>{label}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-muted-foreground">
                Chưa có thay đổi nào so với bản hiện tại.
              </p>
            )}
          </div>
          <div className="flex flex-wrap justify-end gap-2.5 pt-1">
            <button
              type="button"
              disabled={busy}
              onClick={() => saveConfirmDialog.current?.close()}
              className={secondaryButton}
            >
              Kiểm tra lại
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={onConfirmSave}
              className={themedPrimaryButton}
            >
              {busy ? (
                <CircleNotch
                  size={17}
                  className="animate-spin"
                  aria-hidden="true"
                />
              ) : (
                <Check size={17} aria-hidden="true" />
              )}
              {busy ? "Đang lưu…" : "Xác nhận lưu"}
            </button>
          </div>
        </div>
      </dialog>
      <dialog
        ref={discardEditDialog}
        role="alertdialog"
        aria-labelledby="discard-report-edit-title"
        aria-describedby="discard-report-edit-description"
        className="fixed inset-0 m-auto w-[calc(100%-2rem)] max-w-md rounded-2xl border border-border bg-card p-6 text-foreground shadow-xl backdrop:bg-black/50"
      >
        <h2 id="discard-report-edit-title" className="text-lg font-bold">
          Hủy chỉnh sửa báo cáo?
        </h2>
        <p
          id="discard-report-edit-description"
          className="my-4 text-sm text-muted-foreground"
        >
          Toàn bộ thay đổi chưa lưu của báo cáo này sẽ mất nếu bạn hủy chỉnh
          sửa.
        </p>
        <div className="flex flex-wrap justify-end gap-3">
          <button
            type="button"
            onClick={() => discardEditDialog.current?.close()}
            className={themedSecondaryButton}
          >
            Tiếp tục chỉnh sửa
          </button>
          <button
            type="button"
            onClick={onConfirmDiscard}
            className={cn(
              buttonClass,
              "bg-destructive text-white hover:bg-destructive/90"
            )}
          >
            Hủy chỉnh sửa
          </button>
        </div>
      </dialog>
      <dialog
        ref={confirmDialog}
        aria-labelledby="withdraw-title"
        onCancel={(event) => {
          if (busy) event.preventDefault()
        }}
        className="fixed inset-0 m-auto w-[calc(100%-2rem)] max-w-md rounded-2xl border border-border bg-card p-6 text-foreground shadow-xl backdrop:bg-black/50"
      >
        <h2 id="withdraw-title" className="text-lg font-bold">
          Thu hồi báo cáo?
        </h2>
        <p className="my-4 text-sm text-muted-foreground">
          Báo cáo sẽ ngừng chờ kiểm duyệt. Bạn vẫn có thể xem lại lịch sử, nhưng
          không thể chỉnh sửa hoặc khôi phục báo cáo đã thu hồi.
        </p>
        <div className="flex flex-wrap justify-end gap-3">
          <button
            type="button"
            disabled={busy}
            onClick={() => confirmDialog.current?.close()}
            className={themedSecondaryButton}
          >
            Giữ báo cáo
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={onConfirmWithdraw}
            className={cn(
              buttonClass,
              "bg-destructive text-white hover:bg-destructive/90"
            )}
          >
            {busy ? "Đang thu hồi…" : "Xác nhận thu hồi"}
          </button>
        </div>
      </dialog>
    </>
  )
}
