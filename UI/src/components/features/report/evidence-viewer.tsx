"use client"

import { useEffect, useId, useRef, useState } from "react"
import type { ButtonHTMLAttributes } from "react"
import { ArrowClockwise, FileX, X } from "@phosphor-icons/react"

class ExpiredEvidenceLink extends Error {}

type Preview = { url: string; type: string }

async function loadPreview(getUrl: () => Promise<string | undefined>, signal: AbortSignal) {
  const url = await getUrl()
  if (!url) throw new Error("Không lấy được liên kết xem minh chứng.")
  const response = await fetch(url, { signal, credentials: "omit", referrerPolicy: "no-referrer" })
  if (!response.ok) {
    if ([400, 401, 403].includes(response.status) && (await response.text()).includes("<Code>ExpiredToken</Code>")) {
      throw new ExpiredEvidenceLink("Liên kết xem đã hết hạn.")
    }
    if ([401, 403].includes(response.status)) throw new Error("Không có quyền mở minh chứng này.")
    if (response.status === 404) throw new Error("Không tìm thấy tệp minh chứng.")
    throw new Error("Không tải được minh chứng. Vui lòng thử lại.")
  }
  const file = await response.blob()
  if (!["image/jpeg", "image/png", "image/webp", "application/pdf", "video/mp4", "video/webm"].includes(file.type)) {
    throw new Error("Định dạng tệp này chưa hỗ trợ xem trước.")
  }
  return file
}

export function EvidenceViewerButton({
  name, getUrl, children, ...buttonProps
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  name: string
  getUrl: () => Promise<string | undefined>
}) {
  const [loadUrl, setLoadUrl] = useState<(() => Promise<string | undefined>) | null>(null)
  return (
    <>
      <button {...buttonProps} type="button" aria-haspopup="dialog" onClick={() => setLoadUrl(() => getUrl)}>
        {children}
      </button>
      {loadUrl && <EvidenceViewer name={name} getUrl={loadUrl} onClose={() => setLoadUrl(null)} />}
    </>
  )
}

function EvidenceViewer({ name, getUrl, onClose }: {
  name: string
  getUrl: () => Promise<string | undefined>
  onClose: () => void
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const titleId = useId()
  const [attempt, setAttempt] = useState(0)
  const [preview, setPreview] = useState<Preview>()
  const [error, setError] = useState<string>()

  useEffect(() => {
    const element = dialog.current
    const trigger = document.activeElement
    element?.showModal()
    return () => {
      element?.close()
      if (trigger instanceof HTMLElement && !element?.contains(trigger)) trigger.focus()
    }
  }, [])

  useEffect(() => {
    const controller = new AbortController()
    const { signal } = controller
    let objectUrl: string | undefined
    async function load() {
      try {
        let file: Blob
        try {
          file = await loadPreview(getUrl, signal)
        } catch (error) {
          if (!(error instanceof ExpiredEvidenceLink) || signal.aborted) throw error
          file = await loadPreview(getUrl, signal)
        }
        if (signal.aborted) return
        objectUrl = URL.createObjectURL(file)
        setPreview({ url: objectUrl, type: file.type })
      } catch (error) {
        if (!signal.aborted) {
          setError(error instanceof TypeError ? "Không thể kết nối để tải minh chứng." : error instanceof Error ? error.message : "Không tải được minh chứng.")
        }
      }
    }
    void load()
    return () => {
      controller.abort()
      if (objectUrl) URL.revokeObjectURL(objectUrl)
    }
  }, [attempt, getUrl])

  function retry() {
    setPreview(undefined)
    setError(undefined)
    setAttempt(current => current + 1)
  }

  return (
    <dialog
      ref={dialog}
      aria-labelledby={titleId}
      onCancel={event => { event.preventDefault(); onClose() }}
      className="fixed inset-0 m-auto max-h-[90dvh] w-[calc(100%-2rem)] max-w-4xl overflow-y-auto rounded-xl bg-card text-card-foreground shadow-2xl backdrop:bg-black/60"
    >
      <header className="flex items-start justify-between gap-4 border-b border-border px-4 py-3 sm:px-6">
        <div className="min-w-0">
          <h2 id={titleId} className="font-heading text-xl font-semibold">Xem minh chứng</h2>
          <p className="mt-1 text-sm break-all text-muted-foreground">{name}</p>
        </div>
        <button type="button" aria-label="Đóng" onClick={onClose} className="grid size-11 shrink-0 place-items-center rounded-lg hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring">
          <X size={20} aria-hidden="true" />
        </button>
      </header>
      <div className="p-4 sm:p-6">
        {error ? (
          <div className="grid min-h-48 justify-items-center content-center gap-3 rounded-lg border border-border bg-muted/40 p-5 text-center">
            <FileX size={28} aria-hidden="true" />
            <p role="alert" className="font-medium">{error}</p>
            <button type="button" onClick={retry} className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-primary px-4 text-sm font-semibold text-primary-foreground hover:bg-primary/90 focus-visible:ring-2 focus-visible:ring-ring">
              <ArrowClockwise size={16} aria-hidden="true" />
              Tải lại minh chứng
            </button>
          </div>
        ) : !preview ? (
          <p role="status" className="grid min-h-48 place-items-center text-sm text-muted-foreground">Đang tải minh chứng…</p>
        ) : preview.type === "application/pdf" ? (
          <iframe title={name} src={preview.url} className="h-[65dvh] w-full rounded-lg border border-border" />
        ) : preview.type.startsWith("video/") ? (
          <video controls aria-label={name} src={preview.url} onError={() => setError("Không phát được video minh chứng.")} className="mx-auto max-h-[65dvh] max-w-full" />
        ) : (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={preview.url} alt={name} onError={() => setError("Không hiển thị được ảnh minh chứng.")} className="mx-auto max-h-[65dvh] max-w-full rounded-lg object-contain" />
        )}
      </div>
    </dialog>
  )
}
