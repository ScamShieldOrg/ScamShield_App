"use client"

import React, { Suspense, useState } from "react"
import { useSearchParams } from "next/navigation"
import { ShieldCheck, FilePlus, ListBullets } from "@phosphor-icons/react"
import { cn } from "@/lib/utils"
import { useScamCheckTheme } from "@/components/features/check/scam-check-theme"
import { DisputeTrackingView } from "@/components/features/dispute/dispute-tracking-view"
import { DisputeSubmissionForm } from "@/components/features/dispute/dispute-submission-form"
import { PageInfoTooltip } from "@/components/shared/page-info-tooltip"

type DisputeAction = "progress" | "submit"

export default function UserDisputesPage() {
  return (
    <Suspense
      fallback={
        <div className="w-full max-w-5xl">
          <p className="text-sm text-muted-foreground">
            Đang chuẩn bị trang khiếu nại...
          </p>
        </div>
      }
    >
      <UserDisputesContent />
    </Suspense>
  )
}

function UserDisputesContent() {
  const { theme } = useScamCheckTheme()
  // `useSearchParams` must be called inside the Suspense boundary above.
  const searchParams = useSearchParams()
  const scanIdParam = searchParams.get("scanId")?.trim() ?? ""
  // A check result links here with `?scanId=...`; arriving that way means the
  // user pressed "Khiếu nại kết quả phân tích", so open the submission form
  // instead of the tracking list. Everything else is the user's own choice.
  const [activeAction, setActiveAction] = useState<DisputeAction>(() =>
    scanIdParam ? "submit" : "progress"
  )

  return (
    <div className="mx-auto w-full max-w-6xl space-y-6 font-sans antialiased">
      {/* Title Section */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <div
            className={cn(
              "inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold shadow-2xs",
              theme.heroPill
            )}
          >
            <ShieldCheck
              aria-hidden="true"
              size={14}
              weight="fill"
              className={theme.heroPillIcon}
            />
            <span>Xác minh chính chủ</span>
          </div>
          <span className="text-xs font-medium text-muted-foreground">
            • Thẩm định độc lập A05/NCSC
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="font-heading text-2xl font-bold tracking-[-0.025em] text-foreground sm:text-3xl">
            Khiếu nại &amp; Gỡ nhãn sai
          </h1>
          <PageInfoTooltip
            label="Thông tin trang khiếu nại"
            text="Hỗ trợ xác minh chính chủ và giải tỏa các số điện thoại, tên miền hoặc số tài khoản bị gán nhãn nhầm vào Blacklist."
          />
        </div>
      </div>

      {/* Action Navigation Pill Buttons */}
      <div className="flex flex-wrap items-center gap-2.5">
        <button
          type="button"
          onClick={() => setActiveAction("progress")}
          className={cn(
            "inline-flex min-h-10 w-full cursor-pointer items-center justify-center gap-2 rounded-full border px-5 text-sm font-semibold transition-[background-color,border-color,color,transform] duration-150 active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring sm:w-auto",
            activeAction === "progress"
              ? cn("border-transparent", theme.ctaButton)
              : theme.secondaryButton
          )}
        >
          <ListBullets
            aria-hidden="true"
            size={16}
            weight="bold"
            className={activeAction === "progress" ? "" : theme.pillIcon}
          />
          <span>Tiến trình xử lý đơn của tôi</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveAction("submit")}
          className={cn(
            "inline-flex min-h-10 w-full cursor-pointer items-center justify-center gap-2 rounded-full border px-5 text-sm font-semibold transition-[background-color,border-color,color,transform] duration-150 active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring sm:w-auto",
            activeAction === "submit"
              ? cn("border-transparent", theme.ctaButton)
              : theme.secondaryButton
          )}
        >
          <FilePlus
            aria-hidden="true"
            size={16}
            weight="bold"
            className={activeAction === "submit" ? "" : theme.pillIcon}
          />
          <span>Nộp đơn khiếu nại &amp; phản chứng</span>
        </button>
      </div>

      {/* View Content */}
      {activeAction === "progress" ? (
        <DisputeTrackingView
          onNavigateToSubmit={() => setActiveAction("submit")}
        />
      ) : (
        <DisputeSubmissionForm onSuccess={() => setActiveAction("progress")} />
      )}
    </div>
  )
}
