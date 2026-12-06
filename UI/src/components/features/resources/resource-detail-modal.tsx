"use client"

import { useEffect, useState } from "react"
import { AnimatePresence, motion } from "motion/react"
import {
  CaretDown,
  Check,
  FileText,
  ListChecks,
  LockKey,
  MagnifyingGlassPlus,
  Shapes,
  Copy,
  Globe,
  PhoneCall,
  ShieldCheck,
  ShieldWarning,
  X,
} from "@phosphor-icons/react"
import type { BlackItem } from "@/types/resource"
import { formatReportPhoneInput } from "@/features/report/utils/report-phone"
import { resourceService } from "@/features/resources/services/resource.service"
import { cn } from "@/lib/utils"
import { EvidenceViewerButton } from "@/components/features/report/evidence-viewer"
import {
  formatResourceDate,
  getResourceTypeMeta,
  type WhitelistViewItem,
} from "./resource-helpers"

interface ResourceDetailModalProps {
  blacklistItem: BlackItem | null
  whitelistItem: WhitelistViewItem | null
  copiedKey: string | null
  onCopy: (text: string, key: string) => void
  onClose: () => void
}

function RelatedReport({ item }: { item: BlackItem }) {
  const [open, setOpen] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const [images, setImages] = useState<string[] | "error" | null>(null)
  const description = item.sourceReport?.description?.trim()

  useEffect(() => {
    if (!open || !item.hasPublicImage) return
    const controller = new AbortController()
    resourceService.getBlacklistImages(item.id, controller.signal).then(
      (urls) => {
        if (!controller.signal.aborted) setImages(urls)
      },
      () => {
        if (!controller.signal.aborted) setImages("error")
      }
    )
    return () => controller.abort()
  }, [open, item.hasPublicImage, item.id, attempt])

  return (
    <details
      className="group rounded-xl border border-border"
      onToggle={(event) => {
        setOpen(event.currentTarget.open)
        if (!event.currentTarget.open) setImages(null)
      }}
    >
      <summary className="flex min-h-14 cursor-pointer list-none items-center gap-3 rounded-xl px-4 py-3 font-semibold text-foreground hover:bg-muted/60 focus-visible:outline-2 focus-visible:outline-ring sm:px-5 [&::-webkit-details-marker]:hidden">
        <ListChecks aria-hidden="true" size={20} />
        Báo cáo liên quan
        <CaretDown
          aria-hidden="true"
          size={16}
          className="ml-auto group-open:rotate-180"
        />
      </summary>
      <div className="space-y-4 border-t border-border px-4 py-4 text-sm sm:px-5">
        {description && (
          <div>
            <h3 className="font-semibold text-foreground">
              Mô tả ngắn gọn hành vi
            </h3>
            <p className="mt-1 leading-relaxed [overflow-wrap:anywhere] whitespace-pre-wrap text-foreground">
              {description}
            </p>
          </div>
        )}
        {item.hasPublicImage ? (
          <div className="space-y-2">
            <h3 className="font-semibold text-foreground">
              Ảnh minh chứng công khai
            </h3>
            <div className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 p-3 text-amber-950 dark:border-amber-400/25 dark:bg-amber-400/10 dark:text-amber-100">
              <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-amber-100 text-amber-900 dark:bg-amber-400/15 dark:text-amber-200">
                <LockKey aria-hidden="true" size={18} />
              </span>
              <div className="min-w-0 space-y-0.5">
                <p className="font-semibold">
                  Bảo vệ quyền riêng tư
                </p>
                <p className="text-sm leading-relaxed">
                  Một số thông tin nhạy cảm trong ảnh có thể được che để bảo vệ
                  người báo cáo.
                </p>
              </div>
            </div>
            {images === null && <p role="status">Đang tải ảnh minh chứng…</p>}
            {images === "error" && (
              <div role="status" className="flex flex-wrap items-center gap-2">
                <p>Chưa tải được ảnh minh chứng.</p>
                <button
                  type="button"
                  className="cursor-pointer font-semibold underline"
                  onClick={() => {
                    setImages(null)
                    setAttempt(attempt + 1)
                  }}
                >
                  Tải lại
                </button>
              </div>
            )}
            {Array.isArray(images) &&
              (images.length ? (
                <div
                  className={cn(
                    "grid gap-3",
                    images.length > 1 && "sm:grid-cols-2"
                  )}
                >
                  {images.map((url, index) => (
                    <EvidenceViewerButton
                      key={url}
                      name={`Ảnh minh chứng công khai ${index + 1}`}
                      getUrl={async (signal) =>
                        (await resourceService.getBlacklistImages(item.id, signal))[index]
                      }
                      className="flex cursor-zoom-in flex-col items-center gap-2 rounded-lg border border-border bg-muted/30 p-3 hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring"
                    >
                      {/* Public evidence uses short-lived URLs issued by the API. */}
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={url}
                        alt=""
                        className="max-h-56 max-w-full object-contain"
                      />
                      <span className="flex items-center gap-1.5 text-xs font-medium">
                        <MagnifyingGlassPlus aria-hidden="true" size={14} />
                        {images.length > 1 ? `Phóng to ảnh ${index + 1}` : "Phóng to ảnh"}
                      </span>
                    </EvidenceViewerButton>
                  ))}
                </div>
              ) : (
                <p className="text-muted-foreground">
                  Chưa có ảnh minh chứng công khai.
                </p>
              ))}
          </div>
        ) : (
          !description && (
            <p className="text-muted-foreground">
              Chưa có nội dung báo cáo công khai.
            </p>
          )
        )}
      </div>
    </details>
  )
}

export function ResourceDetailModal({
  blacklistItem,
  whitelistItem,
  copiedKey,
  onCopy,
  onClose,
}: ResourceDetailModalProps) {
  const isOpen = Boolean(blacklistItem || whitelistItem)

  useEffect(() => {
    if (!isOpen) return
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !document.querySelector("dialog:modal")) {
        event.preventDefault()
        onClose()
      }
    }
    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [isOpen, onClose])

  return (
    <AnimatePresence>
      {blacklistItem && (
        <motion.div
          key="blacklist-modal-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16 }}
          onClick={onClose}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-[2px]"
        >
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-labelledby="blacklist-modal-title"
            initial={{ opacity: 0, y: 8, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 6, scale: 0.98 }}
            transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
            onClick={(e) => e.stopPropagation()}
            className="flex max-h-[calc(100dvh-2rem)] w-full max-w-xl flex-col overflow-hidden rounded-xl border border-black/10 bg-card shadow-[0_16px_44px_rgb(15,23,42,0.18)] dark:border-white/12 dark:shadow-[0_24px_60px_rgb(0,0,0,0.6),inset_0_1px_0_rgb(255,255,255,0.08)]"
          >
            {/* Header */}
            <div className="flex items-start justify-between gap-3 border-b border-border/70 p-5">
              <div className="flex items-center gap-3">
                <div className="flex size-10 shrink-0 items-center justify-center rounded-lg border border-rose-500/25 bg-rose-500/10 text-rose-800 dark:bg-rose-500/15 dark:text-rose-200">
                  <ShieldWarning aria-hidden="true" size={20} weight="fill" />
                </div>
                <div>
                  <h2
                    id="blacklist-modal-title"
                    className="font-heading text-lg font-bold tracking-[-0.02em] text-foreground"
                  >
                    Chi tiết cảnh báo
                  </h2>
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Đóng hộp thoại"
                className="flex size-9 cursor-pointer items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
              >
                <X aria-hidden="true" size={18} weight="bold" />
              </button>
            </div>

            <div className="min-h-0 space-y-4 overflow-y-auto overscroll-contain p-4 sm:p-6">
              <div className="rounded-xl bg-rose-500/8 p-4 sm:p-5 dark:bg-rose-500/12">
                <p className="text-sm font-semibold text-rose-900 dark:text-rose-200">
                  {getResourceTypeMeta(blacklistItem.resourceType).label}
                </p>
                <p className="mt-1 font-heading text-2xl font-bold [overflow-wrap:anywhere] text-foreground tabular-nums sm:text-3xl">
                  {blacklistItem.resourceType?.toUpperCase() === "PHONE"
                    ? formatReportPhoneInput(blacklistItem.title)
                    : blacklistItem.title}
                </p>
                <span className="mt-3 inline-block rounded-full bg-rose-700 px-3 py-1 text-sm font-semibold text-white">
                  {(blacklistItem.warningCount ?? 0).toLocaleString("vi-VN")}{" "}
                  báo cáo đã được phê duyệt
                </span>
                <p className="mt-2 text-sm text-rose-900 dark:text-rose-200">
                  {blacklistItem.updatedAt
                    ? `Cập nhật vào ${formatResourceDate(blacklistItem.updatedAt)}`
                    : "Chưa cập nhật"}
                </p>
              </div>
              <dl className="grid gap-3 rounded-xl border border-border p-4 sm:grid-cols-2 sm:gap-5 sm:p-5">
                <div>
                  <dt className="flex items-center gap-2 text-sm font-semibold text-muted-foreground">
                    <Shapes aria-hidden="true" size={18} /> Loại lừa đảo
                  </dt>
                  <dd className="mt-1 text-sm break-words text-foreground">
                    {blacklistItem.categoryName?.trim() ||
                      blacklistItem.sourceReport?.categoryName?.trim() ||
                      "Chưa phân loại"}
                  </dd>
                </div>
                <div className="border-t border-border pt-3 sm:border-t-0 sm:border-l sm:pt-0 sm:pl-5">
                  <dt className="flex items-center gap-2 text-sm font-semibold text-muted-foreground">
                    <FileText aria-hidden="true" size={18} /> Hành vi biểu hiện
                  </dt>
                  <dd className="mt-1 text-sm break-words text-foreground">
                    {blacklistItem.categoryDescription?.trim() ||
                      "Chưa có thông tin."}
                  </dd>
                </div>
              </dl>
              <RelatedReport key={blacklistItem.id} item={blacklistItem} />
            </div>

            {/* Footer */}
            <div className="flex items-center justify-end gap-2 border-t border-border/70 bg-muted/30 px-5 py-3.5">
              <button
                type="button"
                onClick={onClose}
                className="inline-flex min-h-10 cursor-pointer items-center rounded-lg bg-primary px-4 text-xs font-semibold text-primary-foreground shadow-xs transition-[opacity,transform] duration-120 hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring active:scale-[0.97]"
              >
                Đóng
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}

      {whitelistItem && (
        <motion.div
          key="whitelist-modal-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16 }}
          onClick={onClose}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-[2px]"
        >
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-labelledby="whitelist-modal-title"
            initial={{ opacity: 0, y: 8, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 6, scale: 0.98 }}
            transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg overflow-hidden rounded-xl border border-black/10 bg-card shadow-[0_16px_44px_rgb(15,23,42,0.18)] dark:border-white/12 dark:shadow-[0_24px_60px_rgb(0,0,0,0.6),inset_0_1px_0_rgb(255,255,255,0.08)]"
          >
            {/* Header */}
            <div className="flex items-start justify-between gap-3 border-b border-border/70 p-5">
              <div className="flex items-center gap-3">
                <div className="flex size-10 shrink-0 items-center justify-center rounded-lg border border-emerald-500/25 bg-emerald-500/10 text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-200">
                  <ShieldCheck aria-hidden="true" size={20} weight="fill" />
                </div>
                <div>
                  <h2
                    id="whitelist-modal-title"
                    className="font-heading text-lg font-bold tracking-[-0.02em] text-foreground"
                  >
                    Hồ sơ thẩm định định danh
                  </h2>
                  <p className="font-mono text-xs text-muted-foreground tabular-nums">
                    Mã xác thực: {whitelistItem.id}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Đóng hộp thoại"
                className="flex size-9 cursor-pointer items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
              >
                <X aria-hidden="true" size={18} weight="bold" />
              </button>
            </div>

            {/* Body */}
            <div className="divide-y divide-border/70">
              <div className="space-y-1 bg-muted/30 p-5">
                <p className="font-heading text-base font-bold text-foreground">
                  {whitelistItem.name}
                </p>
                <p className="text-sm leading-relaxed text-muted-foreground">
                  {whitelistItem.description}
                </p>
              </div>

              <dl className="grid grid-cols-1 gap-4 p-5 sm:grid-cols-2">
                <div className="space-y-1">
                  <dt className="text-xs text-muted-foreground">Trạng thái</dt>
                  <dd className="text-sm font-semibold text-foreground">
                    {whitelistItem.authority}
                  </dd>
                </div>
                <div className="space-y-1">
                  <dt className="text-xs text-muted-foreground">
                    Ngày phê chuẩn
                  </dt>
                  <dd className="text-sm font-semibold text-foreground tabular-nums">
                    {whitelistItem.verifiedAt}
                  </dd>
                </div>
                <div className="space-y-1">
                  <dt className="text-xs text-muted-foreground">Mã số thuế</dt>
                  <dd className="font-mono text-sm font-semibold text-foreground tabular-nums">
                    {whitelistItem.taxId || "Đang cập nhật"}
                  </dd>
                </div>
                <div className="space-y-1">
                  <dt className="text-xs text-muted-foreground">
                    Lý do phê duyệt
                  </dt>
                  <dd className="text-sm font-medium break-words text-foreground">
                    {whitelistItem.verificationReason ||
                      "Đơn vị đã hoàn tất xác minh danh tính"}
                  </dd>
                </div>
              </dl>

              <div className="space-y-2.5 p-5">
                <p className="text-xs font-semibold text-muted-foreground">
                  Kênh liên hệ chính thống
                </p>

                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-3 rounded-lg border border-emerald-500/20 bg-emerald-500/10 px-3.5 py-2.5 text-emerald-900 dark:bg-emerald-500/15 dark:text-emerald-200">
                    <div className="flex min-w-0 items-center gap-2">
                      <PhoneCall
                        aria-hidden="true"
                        size={16}
                        weight="bold"
                        className="shrink-0"
                      />
                      <span className="font-mono text-sm font-semibold break-all tabular-nums">
                        {whitelistItem.hotline}
                      </span>
                    </div>
                    {whitelistItem.hotline !== "Chưa cập nhật" && (
                      <button
                        type="button"
                        onClick={() =>
                          onCopy(whitelistItem.hotline, "modal-hotline")
                        }
                        className="inline-flex min-h-8 shrink-0 cursor-pointer items-center gap-1 rounded-md px-2 text-xs font-semibold hover:bg-emerald-500/15 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                      >
                        {copiedKey === "modal-hotline" ? (
                          <>
                            <Check aria-hidden="true" size={14} weight="bold" />
                            <span>Đã chép</span>
                          </>
                        ) : (
                          <>
                            <Copy aria-hidden="true" size={14} />
                            <span>Sao chép</span>
                          </>
                        )}
                      </button>
                    )}
                  </div>

                  <div className="flex items-center justify-between gap-3 rounded-lg border border-sky-500/20 bg-sky-500/10 px-3.5 py-2.5 text-sky-900 dark:bg-sky-500/15 dark:text-sky-200">
                    <div className="flex min-w-0 items-center gap-2">
                      <Globe
                        aria-hidden="true"
                        size={16}
                        weight="bold"
                        className="shrink-0"
                      />
                      <span className="font-mono text-sm font-medium break-all">
                        {whitelistItem.website}
                      </span>
                    </div>
                    {whitelistItem.website !== "Chưa cập nhật" && (
                      <button
                        type="button"
                        onClick={() =>
                          onCopy(whitelistItem.website, "modal-website")
                        }
                        className="inline-flex min-h-8 shrink-0 cursor-pointer items-center gap-1 rounded-md px-2 text-xs font-semibold hover:bg-sky-500/15 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                      >
                        {copiedKey === "modal-website" ? (
                          <>
                            <Check aria-hidden="true" size={14} weight="bold" />
                            <span>Đã chép</span>
                          </>
                        ) : (
                          <>
                            <Copy aria-hidden="true" size={14} />
                            <span>Sao chép</span>
                          </>
                        )}
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </div>

            {/* Footer */}
            <div className="flex items-center justify-end gap-2 border-t border-border/70 bg-muted/30 px-5 py-3.5">
              <button
                type="button"
                onClick={onClose}
                className="inline-flex min-h-10 cursor-pointer items-center rounded-lg bg-primary px-4 text-xs font-semibold text-primary-foreground shadow-xs transition-[opacity,transform] duration-120 hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring active:scale-[0.97]"
              >
                Đóng thông tin
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
