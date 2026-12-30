"use client"

import { useCallback, useEffect, useId, useRef, useState } from "react"
import type { ButtonHTMLAttributes } from "react"
import { ArrowClockwise, FileX, ImageSquare, ShieldCheck, X } from "@phosphor-icons/react"
import { LucianLightboxZoom } from "@/components/lucian/lucian-lightbox-zoom"

class ExpiredEvidenceLink extends Error {}

type Preview = { url: string; type: string }

export function PublishedEvidenceBadge() {
  return (
    <span className="inline-flex shrink-0 rounded-md bg-emerald-100 px-2 py-0.5 text-xs font-semibold text-emerald-900 dark:bg-emerald-950 dark:text-emerald-200">
      Đã công khai
    </span>
  )
}

function imagesMatch(original: HTMLImageElement, published: HTMLImageElement) {
  const { naturalWidth: width, naturalHeight: height } = original
  if (!width || !height || width !== published.naturalWidth ||
      height !== published.naturalHeight || width * height > 8_000_000) {
    return false
  }

  try {
    const canvas = document.createElement("canvas")
    canvas.width = width
    canvas.height = height
    const context = canvas.getContext("2d", { willReadFrequently: true })
    if (!context) return false

    context.drawImage(original, 0, 0)
    const originalPixels = context.getImageData(0, 0, width, height).data
    context.clearRect(0, 0, width, height)
    context.drawImage(published, 0, 0)
    const publishedPixels = context.getImageData(0, 0, width, height).data
    return originalPixels.every((value, index) => value === publishedPixels[index])
  } catch {
    return false
  }
}

async function loadPreview(getUrl: (signal: AbortSignal) => Promise<string | undefined>, signal: AbortSignal) {
  const url = await getUrl(signal)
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
  name, getUrl, editedUrl, getPublishedUrl, children, ...buttonProps
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  name: string
  editedUrl?: string
  getPublishedUrl?: (signal: AbortSignal) => Promise<string | undefined>
  getUrl: (signal: AbortSignal) => Promise<string | undefined>
}) {
  const [loadUrl, setLoadUrl] = useState<((signal: AbortSignal) => Promise<string | undefined>) | null>(null)
  return (
    <>
      <button {...buttonProps} type="button" aria-haspopup="dialog" onClick={() => setLoadUrl(() => getUrl)}>
        {children}
      </button>
      {loadUrl && <EvidenceViewer name={name} getUrl={loadUrl} editedUrl={editedUrl} getPublishedUrl={getPublishedUrl} onClose={() => setLoadUrl(null)} />}
    </>
  )
}

function EvidenceViewer({ name, getUrl, editedUrl, getPublishedUrl, onClose }: {
  name: string
  editedUrl?: string
  getPublishedUrl?: (signal: AbortSignal) => Promise<string | undefined>
  getUrl: (signal: AbortSignal) => Promise<string | undefined>
  onClose: () => void
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const startedOnBackdrop = useRef(false)
  const titleId = useId()
  const getEditedUrl = useCallback(async () => editedUrl, [editedUrl])

  const comparisonUrl = editedUrl ? getEditedUrl : getPublishedUrl
  const originalImage = useRef<HTMLImageElement>(null)
  const publishedImage = useRef<HTMLImageElement>(null)
  const [sameImage, setSameImage] = useState(false)
  const showComparison = Boolean(comparisonUrl) && !sameImage

  function compareLoadedImages() {
    const original = originalImage.current
    const published = publishedImage.current
    if (!editedUrl && original?.complete && published?.complete) {
      setSameImage(imagesMatch(original, published))
    }
  }

  useEffect(() => {
    const element = dialog.current
    const trigger = document.activeElement
    element?.showModal()
    return () => {
      element?.close()
      if (trigger instanceof HTMLElement && !element?.contains(trigger)) trigger.focus()
    }
  }, [])

  return (
    <dialog
      ref={dialog}
      aria-labelledby={titleId}
      onCancel={event => { event.preventDefault(); onClose() }}
      onPointerDown={event => {
        const { left, right, top, bottom } = event.currentTarget.getBoundingClientRect()
        startedOnBackdrop.current = event.target === event.currentTarget &&
          (event.clientX < left || event.clientX >= right ||
            event.clientY < top || event.clientY >= bottom)
      }}
      onClick={event => {
        const startedOutside = startedOnBackdrop.current
        startedOnBackdrop.current = false
        if (!startedOutside || event.target !== event.currentTarget) return

        const { left, right, top, bottom } = event.currentTarget.getBoundingClientRect()
        if (event.clientX < left || event.clientX >= right ||
            event.clientY < top || event.clientY >= bottom) {
          onClose()
        }
      }}
      className={`fixed inset-0 m-auto max-h-[90dvh] w-[calc(100%-2rem)] overflow-y-auto rounded-xl bg-card text-card-foreground shadow-2xl backdrop:bg-black/60 ${showComparison ? "max-w-5xl" : "max-w-4xl"}`}
    >
      <header className="flex items-start justify-between gap-4 border-b border-sky-200 bg-sky-50 px-4 py-3 sm:px-6 dark:border-sky-900 dark:bg-sky-950/40">
        <div className="min-w-0">
          <h2 id={titleId} className="font-heading text-xl font-semibold">Minh chứng</h2>
          <p className="mt-1 text-sm break-all text-muted-foreground">{name}</p>
        </div>
        <button type="button" aria-label="Đóng" onClick={onClose} className="grid size-11 shrink-0 place-items-center rounded-lg hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring">
          <X size={20} aria-hidden="true" />
        </button>
      </header>
      <div className="p-4 sm:p-6">
        {comparisonUrl ? (
          <div className={showComparison ? "grid gap-4 sm:grid-cols-2" : undefined}>
            <EvidencePreviewPane
              name={sameImage ? "Bản gốc và bản công khai giống nhau" : "Bản gốc"}
              getUrl={getUrl}
              caption
              imageRef={originalImage}
              onImageLoad={compareLoadedImages}
            />
            {showComparison && (
              <EvidencePreviewPane
                name={editedUrl ? "Bản đã chỉnh sửa" : "Bản công khai"}
                getUrl={comparisonUrl}
                caption
                comparison
                imageRef={publishedImage}
                onImageLoad={compareLoadedImages}
              />
            )}
          </div>
        ) : (
          <EvidencePreviewPane name={name} getUrl={getUrl} />
        )}
        {getPublishedUrl && !editedUrl && showComparison && (
          <div className="mt-4 flex items-start gap-2.5 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-950 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-100">
            <ShieldCheck size={18} className="mt-0.5 shrink-0 text-emerald-700 dark:text-emerald-300" aria-hidden="true" />
            <p>Để bảo vệ thông tin nhạy cảm, kiểm duyệt viên có thể che thêm một số chi tiết trước khi công khai minh chứng.</p>
          </div>
        )}
      </div>
    </dialog>
  )
}

function EvidencePreviewPane({ name, getUrl, caption, comparison, imageRef, onImageLoad }: {
  name: string
  getUrl: (signal: AbortSignal) => Promise<string | undefined>
  caption?: boolean
  comparison?: boolean
  imageRef?: React.Ref<HTMLImageElement>
  onImageLoad?: () => void
}) {
  const [attempt, setAttempt] = useState(0)
  const [preview, setPreview] = useState<Preview>()
  const [error, setError] = useState<string>()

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

  const CaptionIcon = comparison ? ShieldCheck : ImageSquare
  const captionColors = comparison
    ? "bg-emerald-100 text-emerald-900 dark:bg-emerald-950 dark:text-emerald-200"
    : "bg-sky-100 text-sky-900 dark:bg-sky-950 dark:text-sky-200"
  const frameColors = comparison
    ? "border-emerald-200 bg-emerald-50/60 dark:border-emerald-900 dark:bg-emerald-950/25"
    : "border-sky-200 bg-sky-50/60 dark:border-sky-900 dark:bg-sky-950/25"

  return (
    <div className="grid min-w-0 grid-rows-[auto_1fr]">
      {caption && (
        <h3 className="mb-2 flex items-center gap-2 text-sm font-semibold">
          <span className={`grid size-8 shrink-0 place-items-center rounded-lg ${captionColors}`}>
            <CaptionIcon size={18} aria-hidden="true" />
          </span>
          {name}
        </h3>
      )}
      <div className={caption ? `grid min-h-48 place-items-center rounded-xl border p-2 ${frameColors}` : undefined}>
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
          <LucianLightboxZoom
            src={preview.url}
            alt={name}
            imageRef={imageRef}
            onLoad={onImageLoad}
            onError={() => setError("Không hiển thị được ảnh minh chứng.")}
          />
        )}
      </div>
    </div>
  )
}
