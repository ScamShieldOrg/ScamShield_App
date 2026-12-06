"use client"

import Link from "next/link"
import { useEffect, useState } from "react"
import {
  ClockCounterClockwise,
  EnvelopeSimple,
  Medal,
  Phone,
  ShieldCheck,
  User as UserIcon,
} from "@phosphor-icons/react"
import { useAuthStore } from "@/store/auth.store"
import { ScamTactileSurface } from "@/components/features/check/scam-tactile-surface"
import { useScamCheckTheme } from "@/components/features/check/scam-check-theme"
import { cn } from "@/lib/utils"
import { authServices } from "@/features/auth/services/auth-services"
import { formatReportPhoneInput } from "@/features/report/utils/report-phone"

const ROLE_LABELS: Record<string, string> = {
  REGISTERED_USER: "Thành viên",
  MODERATOR: "Kiểm duyệt viên",
  ADMINISTRATOR: "Quản trị viên",
  BUSINESS_PARTNER: "Đối tác doanh nghiệp",
  GUEST: "Khách",
}

export function UserProfileView() {
  const user = useAuthStore((state) => state.user)
  const token = useAuthStore((state) => state.token)
  const [profileResult, setProfileResult] = useState<{
    token: string
    data: Awaited<ReturnType<typeof authServices.getCurrentProfile>> | null
  } | null>(null)
  const { theme } = useScamCheckTheme()

  useEffect(() => {
    if (!token) return

    const controller = new AbortController()
    void authServices.getCurrentProfile(controller.signal)
      .then((data) => {
        if (!controller.signal.aborted) setProfileResult({ token, data })
      })
      .catch(() => {
        if (!controller.signal.aborted) setProfileResult({ token, data: null })
      })

    return () => controller.abort()
  }, [token])

  const currentResult = profileResult?.token === token ? profileResult : null
  const profile = currentResult?.data
  const loading = Boolean(token && !currentResult)
  const phoneNumber = profile?.phoneNumber?.trim()

  return (
    <div className="mx-auto w-full max-w-3xl space-y-5 px-4 py-6 font-sans antialiased sm:px-6">
      <div className="space-y-1">
        <h1 className="font-heading text-2xl font-bold tracking-tight text-foreground">
          Hồ sơ tài khoản
        </h1>
        <p className="text-sm text-muted-foreground">
          Thông tin phiên đăng nhập và truy cập nhanh các khu vực cá nhân.
        </p>
      </div>

      <ScamTactileSurface className="p-6">
        <div className="flex flex-wrap items-center gap-4 border-b border-border/70 pb-5">
          <div
            className={cn(
              "flex size-14 shrink-0 items-center justify-center rounded-2xl border border-black/10 font-heading text-lg font-bold dark:border-white/12",
              theme.avatarBg
            )}
          >
            <UserIcon size={24} weight="bold" aria-hidden="true" />
          </div>
          <div className="min-w-0 flex-1 space-y-1">
            <h2 className="font-heading text-xl font-bold wrap-anywhere text-foreground sm:text-2xl">
              {profile?.fullName?.trim() || (loading ? "Đang tải hồ sơ…" : "Họ tên chưa có thông tin")}
            </h2>
            <span className="inline-flex items-center rounded-full border border-border bg-muted/60 px-2.5 py-0.5 text-xs font-medium text-foreground">
              {user?.role ? (ROLE_LABELS[user.role] ?? user.role) : "Thành viên"}
            </span>
          </div>
        </div>

        <dl className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="rounded-xl border border-border/70 bg-muted/30 p-3.5">
            <dt className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
              <EnvelopeSimple size={15} aria-hidden="true" />
              Email đăng nhập
            </dt>
            <dd className="mt-1 truncate text-sm font-semibold text-foreground">
              {profile?.email || user?.email || "—"}
            </dd>
          </div>
          <div className="rounded-xl border border-border/70 bg-muted/30 p-3.5">
            <dt className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
              <Phone size={15} aria-hidden="true" />
              Số điện thoại
            </dt>
            <dd className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1.5 text-sm font-semibold text-foreground">
              <span className="tabular-nums">
                {phoneNumber ? formatReportPhoneInput(phoneNumber) : "—"}
              </span>
              {phoneNumber && profile?.isPhoneVerified === true && (
                <span className="inline-flex items-center gap-1 rounded-full border border-emerald-600/25 bg-emerald-500/10 px-2 py-0.5 text-xs font-semibold text-emerald-800 dark:border-emerald-400/30 dark:text-emerald-200">
                  <ShieldCheck size={14} weight="fill" aria-hidden="true" />
                  Đã xác thực
                </span>
              )}
            </dd>
          </div>
        </dl>

        <div className="mt-6 flex flex-wrap gap-2.5 border-t border-border/70 pt-5">
          <Link
            href="/user/reputation"
            className={cn(
              "inline-flex min-h-10 items-center gap-2 rounded-full px-4 text-xs font-semibold",
              theme.ctaButton
            )}
          >
            <Medal size={16} weight="bold" aria-hidden="true" />
            Huy hiệu & Điểm uy tín
          </Link>
          <Link
            href="/user/history"
            className={cn(
              "inline-flex min-h-10 items-center gap-2 rounded-full border px-4 text-xs font-semibold",
              theme.secondaryButton
            )}
          >
            <ClockCounterClockwise size={16} weight="bold" aria-hidden="true" />
            Lịch sử kiểm tra
          </Link>
        </div>
      </ScamTactileSurface>
    </div>
  )
}
