"use client"

import Link from "next/link"
import {
  ClockCounterClockwise,
  EnvelopeSimple,
  IdentificationBadge,
  Medal,
  ShieldCheck,
  User as UserIcon,
} from "@phosphor-icons/react"
import { useAuthStore } from "@/store/auth.store"
import { ScamTactileSurface } from "@/components/features/check/scam-tactile-surface"
import { useScamCheckTheme } from "@/components/features/check/scam-check-theme"
import { cn } from "@/lib/utils"

const ROLE_LABELS: Record<string, string> = {
  REGISTERED_USER: "Thành viên đã xác thực",
  MODERATOR: "Kiểm duyệt viên",
  ADMINISTRATOR: "Quản trị viên",
  BUSINESS_PARTNER: "Đối tác doanh nghiệp",
  GUEST: "Khách",
}

export default function UserProfilePage() {
  const user = useAuthStore((state) => state.user)
  const { theme } = useScamCheckTheme()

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
            <p className="truncate font-heading text-lg font-bold text-foreground">
              {user?.email || "Đang tải thông tin..."}
            </p>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-muted/60 px-2.5 py-0.5 text-xs font-medium text-foreground">
              <ShieldCheck size={14} weight="fill" aria-hidden="true" />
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
              {user?.email || "—"}
            </dd>
          </div>
          <div className="rounded-xl border border-border/70 bg-muted/30 p-3.5">
            <dt className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
              <IdentificationBadge size={15} aria-hidden="true" />
              Mã tài khoản
            </dt>
            <dd className="mt-1 font-mono text-sm font-semibold text-foreground">
              {user?.userId ? `#${user.userId}` : "—"}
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
