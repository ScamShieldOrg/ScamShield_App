// Lucian UX/UI Prompt #436 · MIT License (c) 2026 Seokwoooo · https://lucianlabs.dev/uxui-prompt/#436
"use client"

import { useEffect, useId, useRef, useState } from "react"
import { Dialog, DialogContent } from "@/components/ui/dialog"
import "./delete-confirm-dialog.css"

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
    if (!open) {
      timersRef.current.forEach((id) => window.clearTimeout(id))
      timersRef.current = []
      setPhase("idle")
      setLiveText("")
    }
  }, [open])

  useEffect(() => {
    return () => {
      timersRef.current.forEach((id) => window.clearTimeout(id))
      timersRef.current = []
    }
  }, [])

  const busy = phase !== "idle"

  function handleCancel() {
    if (busy) return
    onOpenChange(false)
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
          onOpenChange(false)
        })
      }, reducedMotion ? 80 : 280)
      timersRef.current.push(t2)
    }, reducedMotion ? 160 : 1200)
    timersRef.current.push(t1)
  }

  const rootClass = [
    "ux u436",
    phase === "deleting" ? "is-del" : "",
    phase === "gone" ? "is-gone" : "",
  ]
    .filter(Boolean)
    .join(" ")

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen && !busy) onOpenChange(false)
      }}
    >
      <DialogContent
        variant="modal"
        className="flex w-auto max-w-[calc(100vw-2rem)] items-center justify-center bg-transparent p-0 shadow-none"
      >
        <div className={rootClass}>
          <div
            className="u436-d"
            role="alertdialog"
            aria-labelledby={`${uid}-t`}
            aria-describedby={`${uid}-p`}
          >
            <div className="u436-ic" aria-hidden="true">
              <svg viewBox="0 0 32 32">
                <defs>
                  <clipPath id={`${uid}-c`}>
                    <rect x="-10" y="-30" width="52" height="40.5" />
                  </clipPath>
                </defs>
                <g clipPath={`url(#${uid}-c)`}>
                  <g className="doc">
                    <path d="M12.5 -1.5h5l3 3v8h-8z" />
                    <path d="M14.5 3.5h3.5M14.5 6h3.5" strokeWidth="1.2" />
                  </g>
                </g>
                <g className="lid">
                  <path d="M5.5 9.5h21" />
                  <path d="M12.5 9V7a1.5 1.5 0 0 1 1.5-1.5h4A1.5 1.5 0 0 1 19.5 7v2" />
                </g>
                <g className="bd">
                  <path d="M8 10.5l1.3 14.6a2.4 2.4 0 0 0 2.4 2.2h8.6a2.4 2.4 0 0 0 2.4-2.2L24 10.5" />
                  <path d="M13.5 15v7.5M18.5 15v7.5" />
                </g>
              </svg>
            </div>
            <h3 id={`${uid}-t`}>{title}</h3>
            <p id={`${uid}-p`}>{description}</p>
            <div className="u436-bs">
              <button
                type="button"
                className="u436-no"
                aria-disabled={busy ? "true" : undefined}
                onClick={handleCancel}
              >
                {cancelLabel}
              </button>
              <button
                type="button"
                className="u436-ok"
                aria-disabled={busy ? "true" : undefined}
                onClick={handleConfirm}
              >
                {confirmLabel}
              </button>
            </div>
          </div>
          <p className="u436-live" role="status">
            {liveText}
          </p>
        </div>
      </DialogContent>
    </Dialog>
  )
}
