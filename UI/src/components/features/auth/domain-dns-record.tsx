"use client"

import { useEffect, useState } from "react"
import { Check, Copy } from "@phosphor-icons/react"
import { Button } from "@/components/ui/button"

export function DnsRecord({ label, value }: { label: string; value: string }) {
  const [copied, setCopied] = useState(false)
  const [copyError, setCopyError] = useState("")

  useEffect(() => {
    if (!copied) return
    const timer = window.setTimeout(() => setCopied(false), 2000)
    return () => window.clearTimeout(timer)
  }, [copied])

  async function copy() {
    setCopyError("")
    try {
      await navigator.clipboard.writeText(value)
      setCopied(true)
    } catch {
      setCopied(false)
      setCopyError(
        "Không thể sao chép tự động. Bạn có thể chọn và sao chép nội dung bên dưới."
      )
    }
  }

  return (
    <div className="min-w-0 rounded-lg border border-border bg-muted/30 p-3.5 transition-colors hover:border-border/80">
      <div className="mb-2 flex items-center justify-between gap-2">
        <dt className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
          {label}
        </dt>
        <Button
          type="button"
          size="sm"
          variant="ghost"
          onClick={copy}
          aria-label={`Sao chép ${label}`}
          className={
            copied
              ? "h-7 gap-1.5 px-2.5 text-xs text-emerald-700 hover:bg-emerald-500/10 hover:text-emerald-700 dark:text-emerald-400 dark:hover:text-emerald-400"
              : "h-7 gap-1.5 px-2.5 text-xs"
          }
        >
          {copied ? (
            <Check size={14} weight="bold" aria-hidden="true" />
          ) : (
            <Copy size={14} aria-hidden="true" />
          )}
          {copied ? "Đã sao chép" : "Sao chép"}
        </Button>
      </div>
      <dd className="rounded-md border border-border/60 bg-background/80 px-3 py-2 font-mono text-sm break-all text-foreground select-all">
        {value}
      </dd>
      <span role="status" className="sr-only">
        {copied ? `Đã sao chép ${label}.` : ""}
      </span>
      {copyError && (
        <p role="status" className="mt-1.5 text-xs text-muted-foreground">
          {copyError}
        </p>
      )}
    </div>
  )
}
