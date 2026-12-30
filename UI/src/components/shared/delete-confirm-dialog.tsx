// Lucian UX/UI Prompt #436 · MIT License (c) 2026 Seokwoooo · https://lucianlabs.dev/uxui-prompt/#436
"use client"

import { useEffect, useId, useRef, useState } from "react"
import { AnimatePresence, MotionConfig, motion } from "motion/react"
import { CheckCircle, CircleNotch, Trash } from "@phosphor-icons/react"
import { Dialog, DialogContent } from "@/components/ui/dialog"
import { cn } from "@/lib/utils"

export interface DeleteConfirmDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: string
  description: string
  confirmLabel?: string
  cancelLabel?: string
  doneMessage?: string
  onConfirm: () => void | Promise<void>
}

export function DeleteConfirmDialog({
  open,
  onOpenChange,
  title,
  description,
  confirmLabel = "Xác nhận",
  cancelLabel = "Hủy",
  doneMessage = "Đã hoàn tất",
  onConfirm,
}: DeleteConfirmDialogProps) {
  const uid = useId().replace(/:/g, "")
  const [phase, setPhase] = useState<"idle" | "deleting" | "gone">("idle")
  const [liveText, setLiveText] = useState("")
  const timersRef = useRef<number[]>([])

  useEffect(() => {
    return () => {
      timersRef.current.forEach((id) => window.clearTimeout(id))
      timersRef.current = []
    }
  }, [])

  const effectivePhase = open ? phase : "idle"
  const effectiveLiveText = open ? liveText : ""
  const busy = effectivePhase !== "idle"

  function clearTimers() {
    timersRef.current.forEach((id) => window.clearTimeout(id))
    timersRef.current = []
  }

  function closeDialog() {
    clearTimers()
    setPhase("idle")
    setLiveText("")
    onOpenChange(false)
  }

  function handleCancel() {
    if (busy) return
    closeDialog()
  }

  function handleConfirm() {
    if (busy) return
    const reducedMotion =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches

    setPhase("deleting")
    const t1 = window.setTimeout(() => {
      setLiveText(doneMessage)
      setPhase("gone")
      const t2 = window.setTimeout(() => {
        void Promise.resolve(onConfirm()).finally(() => {
          closeDialog()
        })
      }, reducedMotion ? 80 : 240)
      timersRef.current.push(t2)
    }, reducedMotion ? 140 : 480)
    timersRef.current.push(t1)
  }

  return (
    <MotionConfig reducedMotion="user">
      <Dialog
        open={open}
        onOpenChange={(nextOpen) => {
          if (!nextOpen && !busy) {
            closeDialog()
          }
        }}
      >
        <DialogContent
          variant="modal"
          className="flex w-auto max-w-[calc(100vw-2rem)] items-center justify-center bg-transparent p-0 shadow-none"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 6 }}
            transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
            className={cn(
              "w-full max-w-sm rounded-xl border border-black/10 bg-white p-6 text-center dark:border-white/12 dark:bg-slate-900",
              "shadow-[0_8px_30px_rgb(15,23,42,0.10),0_1px_2px_rgb(15,23,42,0.06)] dark:shadow-[0_16px_44px_rgb(0,0,0,0.45),inset_0_1px_0_rgb(255,255,255,0.08)]"
            )}
            role="alertdialog"
            aria-labelledby={`${uid}-t`}
            aria-describedby={`${uid}-p`}
          >
            <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full border border-rose-500/25 bg-rose-500/10 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300">
              <AnimatePresence mode="wait" initial={false}>
                {effectivePhase === "idle" ? (
                  <motion.span
                    key="idle"
                    initial={{ opacity: 0, scale: 0.85 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0, scale: 0.85 }}
                    transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
                    className="inline-flex"
                  >
                    <Trash size={22} weight="duotone" aria-hidden="true" />
                  </motion.span>
                ) : effectivePhase === "deleting" ? (
                  <motion.span
                    key="deleting"
                    initial={{ opacity: 0, scale: 0.85 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0, scale: 0.85 }}
                    transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
                    className="inline-flex motion-safe:animate-spin"
                  >
                    <CircleNotch size={22} weight="bold" aria-hidden="true" />
                  </motion.span>
                ) : (
                  <motion.span
                    key="gone"
                    initial={{ opacity: 0, scale: 0.8 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0, scale: 0.8 }}
                    transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
                    className="inline-flex text-emerald-600 dark:text-emerald-400"
                  >
                    <CheckCircle size={24} weight="fill" aria-hidden="true" />
                  </motion.span>
                )}
              </AnimatePresence>
            </div>

            <h3
              id={`${uid}-t`}
              className="font-heading text-base font-semibold tracking-[-0.02em] text-slate-900 dark:text-slate-100"
            >
              {effectivePhase === "gone" ? doneMessage : title}
            </h3>
            <p
              id={`${uid}-p`}
              className="mx-auto mt-2 max-w-[42ch] text-sm leading-relaxed text-slate-600 dark:text-slate-400"
            >
              {description}
            </p>

            <div className="mt-6 flex items-center justify-center gap-2.5">
              <button
                type="button"
                disabled={busy}
                aria-disabled={busy ? "true" : undefined}
                onClick={handleCancel}
                className="min-h-10 flex-1 rounded-full border border-black/10 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-500 disabled:cursor-not-allowed disabled:opacity-50 dark:border-white/12 dark:bg-slate-800/80 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                {cancelLabel}
              </button>
              <button
                type="button"
                disabled={busy}
                aria-disabled={busy ? "true" : undefined}
                onClick={handleConfirm}
                className="inline-flex min-h-10 flex-1 items-center justify-center gap-2 rounded-full bg-rose-600 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-rose-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rose-500 disabled:cursor-not-allowed disabled:opacity-60 dark:bg-rose-600 dark:hover:bg-rose-500"
              >
                {effectivePhase === "deleting" ? "Đang xử lý…" : confirmLabel}
              </button>
            </div>

            <p className="sr-only" role="status">
              {effectiveLiveText}
            </p>
          </motion.div>
        </DialogContent>
      </Dialog>
    </MotionConfig>
  )
}
