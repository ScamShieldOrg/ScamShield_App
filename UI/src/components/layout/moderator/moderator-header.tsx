"use client"

import { useEffect, useRef, useState } from "react"
import Link from "next/link"
import { usePathname } from "next/navigation"
import { Bell, Check, List, SignOut, X } from "@phosphor-icons/react"
import { BrandLogo } from "@/components/shared/brand-logo"
import { Dialog, DialogContent } from "@/components/ui/dialog"
import { LucianDeleteConfirm } from "@/components/lucian/lucian-delete-confirm"
import {
  LucianCommandPalette,
  type LucianCommandItem,
} from "@/components/lucian/lucian-command-palette"
import { ADMIN_NAV_ITEMS } from "@/config/navigation/admin-nav"
import { useLogout } from "@/hooks/use-logout"
import { authServices } from "@/features/auth/services/auth-services"
import { useAuthStore } from "@/store/auth.store"
import { lucianToast } from "@/lib/lucian-toast"

interface ModeratorHeaderProps {
  className?: string
}

const MODERATOR_NAV_LINKS = [
  { href: "/moderator", label: "Tổng quan", exact: true },
  { href: "/moderator/reports", label: "Hàng chờ báo cáo" },
  { href: "/moderator/disputes", label: "Hàng chờ khiếu nại" },
  { href: "/moderator/flagged-accounts", label: "Xử lý lạm dụng" },
  { href: "/moderator/indicators", label: "Thẩm định đối tác" },
]

const MODERATOR_COMMANDS: LucianCommandItem[] = [
  ...MODERATOR_NAV_LINKS.map((item, idx) => ({
    id: `mod-${item.href}`,
    group: "Cổng Kiểm duyệt",
    label: item.label,
    href: item.href,
    keywords: ["kiểm duyệt", "moderator", item.href],
    badge: String(idx + 1),
    gradient: "linear-gradient(140deg,#059669,#10B981)",
  })),
  ...ADMIN_NAV_ITEMS.map((item) => ({
    id: `admin-${item.href}`,
    group: "Quản trị hệ thống",
    label: item.title,
    href: item.href,
    keywords: ["admin", "quản trị", item.href],
    badge: "A",
  })),
]

interface ModeratorNotice {
  id: string
  title: string
  detail: string
  href: string
  unread: boolean
}

const INITIAL_NOTICES: ModeratorNotice[] = [
  {
    id: "mod-reports",
    title: "Hàng chờ báo cáo mới",
    detail: "Kiểm tra các báo cáo lừa đảo mới từ cộng đồng",
    href: "/moderator/reports",
    unread: true,
  },
  {
    id: "mod-disputes",
    title: "Khiếu nại cần thẩm định",
    detail: "Xem xét các yêu cầu gỡ khỏi danh sách cảnh báo",
    href: "/moderator/disputes",
    unread: true,
  },
  {
    id: "mod-partners",
    title: "Hồ sơ đối tác chờ duyệt",
    detail: "Thẩm định định danh tổ chức & ngân hàng",
    href: "/moderator/indicators",
    unread: false,
  },
]

export function ModeratorHeader({ className = "" }: ModeratorHeaderProps) {
  const pathname = usePathname()
  const handleLogout = useLogout()
  const user = useAuthStore((state) => state.user)
  const token = useAuthStore((state) => state.token)
  const [profile, setProfile] = useState<{
    token: string
    data: Awaited<ReturnType<typeof authServices.getCurrentProfile>>
  } | null>(null)
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const [logoutConfirmOpen, setLogoutConfirmOpen] = useState(false)
  const [notifOpen, setNotifOpen] = useState(false)
  const [notices, setNotices] = useState<ModeratorNotice[]>(INITIAL_NOTICES)
  const notifRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!token) return
    const controller = new AbortController()
    void authServices
      .getCurrentProfile(controller.signal)
      .then((result) => {
        if (!controller.signal.aborted) setProfile({ token, data: result })
      })
      .catch(() => {
        if (!controller.signal.aborted) setProfile(null)
      })
    return () => controller.abort()
  }, [token])

  useEffect(() => {
    if (!notifOpen) return
    const onPointerDown = (e: MouseEvent) => {
      if (!notifRef.current?.contains(e.target as Node)) {
        setNotifOpen(false)
      }
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setNotifOpen(false)
    }
    document.addEventListener("mousedown", onPointerDown)
    window.addEventListener("keydown", onKeyDown)
    return () => {
      document.removeEventListener("mousedown", onPointerDown)
      window.removeEventListener("keydown", onKeyDown)
    }
  }, [notifOpen])

  const currentProfile = profile?.token === token ? profile?.data : null
  const accountName =
    currentProfile?.fullName?.trim() ||
    currentProfile?.username ||
    currentProfile?.email ||
    user?.email ||
    "Chưa tải được tài khoản"
  const role = currentProfile?.role ?? user?.role
  const roleLabel =
    role === "ADMINISTRATOR" ? "Quản trị viên" : "Kiểm duyệt viên"
  const initials = Array.from(
    (
      currentProfile?.fullName?.trim() ||
      currentProfile?.username ||
      currentProfile?.email ||
      user?.email ||
      ""
    ).trim()
  )
    .slice(0, 2)
    .join("")
    .toLocaleUpperCase("vi-VN")

  const unreadCount = notices.filter((n) => n.unread).length

  const isNavActive = (href: string, exact?: boolean) =>
    exact ? pathname === href : Boolean(pathname?.includes(href))

  const handleMarkAllRead = () => {
    setNotices((prev) => prev.map((item) => ({ ...item, unread: false })))
    lucianToast.success("Đã đánh dấu tất cả thông báo là đã đọc")
  }

  return (
    <header
      className={`w-full shrink-0 border-b border-slate-200 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900 ${className}`}
    >
      <div className="mx-auto flex h-16 w-full items-center justify-between px-4 sm:px-6 lg:px-8">
        {/* Left: Mobile Menu Trigger + Brand + Navigation Tabs */}
        <div className="flex items-center gap-3 md:gap-8">
          <button
            type="button"
            onClick={() => setMobileMenuOpen(true)}
            aria-label="Mở menu kiểm duyệt"
            aria-haspopup="dialog"
            className="grid size-9 shrink-0 place-items-center rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 md:hidden dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
          >
            <List size={20} weight="bold" />
          </button>

          {/* Brand Logo */}
          <Link href="/moderator" className="flex items-center gap-2.5 sm:gap-3">
            <BrandLogo size={36} priority className="size-8 sm:size-9" />
            <div>
              <div className="flex items-center gap-1.5">
                <span className="text-sm font-bold tracking-tight text-slate-900 sm:text-base dark:text-white">
                  ScamShield
                </span>
                <span className="hidden rounded-md border border-emerald-200 bg-emerald-50 px-1.5 py-0.5 text-[10px] font-semibold tracking-wide text-emerald-700 sm:inline-block dark:border-emerald-900 dark:bg-emerald-950/60 dark:text-emerald-300">
                  PORTAL B2B
                </span>
              </div>
              <p className="hidden text-[11px] font-medium text-slate-500 sm:block dark:text-slate-400">
                GovTech & A05 Secured
              </p>
            </div>
          </Link>

          {/* Desktop Navigation Tabs */}
          <nav
            aria-label="Điều hướng kiểm duyệt"
            className="hidden items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-100 p-1 md:flex dark:border-slate-800 dark:bg-slate-800/80"
          >
            {MODERATOR_NAV_LINKS.map((item) => {
              const active = isNavActive(item.href, item.exact)
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  className={`rounded-md px-3.5 py-1.5 text-xs font-semibold transition-all ${
                    active
                      ? "bg-slate-950 text-white shadow-sm dark:bg-white dark:text-slate-950"
                      : "text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
                  }`}
                >
                  {item.label}
                </Link>
              )
            })}
          </nav>
        </div>

        {/* Right: Command Palette, Notifications & Officer Profile */}
        <div className="flex items-center gap-2 sm:gap-3">
          <div className="hidden sm:block">
            <LucianCommandPalette
              commands={MODERATOR_COMMANDS}
              triggerLabel="Tìm nhanh…"
              placeholder="Tìm hàng chờ kiểm duyệt hoặc trang quản trị…"
            />
          </div>
          {/* Interactive Notification Bell */}
          <div ref={notifRef} className="relative">
            <button
              type="button"
              onClick={() => setNotifOpen((prev) => !prev)}
              aria-expanded={notifOpen}
              aria-haspopup="menu"
              aria-label="Thông báo kiểm duyệt"
              className="relative flex size-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 hover:text-slate-900 dark:border-slate-800 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
              title="Thông báo kiểm duyệt"
            >
              <Bell size={18} weight="bold" />
              {unreadCount > 0 && (
                <span className="absolute top-1.5 right-1.5 size-2 rounded-full bg-rose-500 ring-2 ring-white dark:ring-slate-900" />
              )}
            </button>

            {notifOpen && (
              <div
                role="menu"
                aria-label="Danh sách thông báo kiểm duyệt"
                className="absolute right-0 z-50 mt-2 w-80 max-w-[calc(100vw-2rem)] overflow-hidden rounded-xl border border-border bg-popover text-popover-foreground shadow-xl"
              >
                <div className="flex items-center justify-between border-b border-border px-4 py-3">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold">
                      Thông báo kiểm duyệt
                    </span>
                    {unreadCount > 0 && (
                      <span className="rounded-full bg-emerald-600 px-1.5 py-0.5 text-[10px] font-bold text-white tabular-nums">
                        {unreadCount}
                      </span>
                    )}
                  </div>
                  {unreadCount > 0 && (
                    <button
                      type="button"
                      onClick={handleMarkAllRead}
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 hover:underline dark:text-emerald-400"
                    >
                      <Check size={12} weight="bold" />
                      Đánh dấu đã đọc
                    </button>
                  )}
                </div>
                <div className="divide-y divide-border">
                  {notices.map((notice) => (
                    <Link
                      key={notice.id}
                      href={notice.href}
                      onClick={() => {
                        setNotices((prev) =>
                          prev.map((item) =>
                            item.id === notice.id
                              ? { ...item, unread: false }
                              : item
                          )
                        )
                        setNotifOpen(false)
                      }}
                      className="flex items-start gap-2.5 px-4 py-3 transition-colors hover:bg-muted/60"
                    >
                      <span
                        className={`mt-1.5 size-2 shrink-0 rounded-full ${
                          notice.unread ? "bg-emerald-500" : "bg-transparent"
                        }`}
                        aria-hidden="true"
                      />
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-foreground">
                          {notice.title}
                        </p>
                        <p className="mt-0.5 text-[11px] leading-relaxed text-muted-foreground">
                          {notice.detail}
                        </p>
                      </div>
                    </Link>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* User Profile */}
          <div className="flex items-center gap-2.5 pl-1">
            <div className="flex size-9 items-center justify-center rounded-full bg-slate-900 text-xs font-bold text-white ring-2 ring-slate-200 dark:bg-slate-700 dark:ring-slate-800">
              {initials || "—"}
            </div>
            <div className="hidden text-left lg:block">
              <div
                className="max-w-56 truncate text-xs font-bold text-slate-900 dark:text-white"
                title={accountName}
              >
                {accountName}
              </div>
              <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                {roleLabel}
              </div>
            </div>
            <button
              type="button"
              onClick={() => setLogoutConfirmOpen(true)}
              className="ml-1 inline-flex items-center gap-1.5 rounded-md border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
              aria-label="Đăng xuất khỏi tài khoản kiểm duyệt"
            >
              <SignOut size={15} weight="bold" />
              <span className="hidden sm:inline">Đăng xuất</span>
            </button>
          </div>
        </div>
      </div>

      {/* Mobile Navigation Drawer (< md) */}
      <Dialog open={mobileMenuOpen} onOpenChange={setMobileMenuOpen}>
        <DialogContent
          variant="drawer-left"
          aria-label="Menu điều hướng kiểm duyệt"
          viewportClassName="md:hidden"
          backdropClassName="md:hidden"
          className="flex w-72 max-w-[85vw] flex-col bg-white text-slate-900 dark:bg-slate-900 dark:text-white"
        >
          <div className="flex items-center justify-between border-b border-slate-200 px-4 py-4 dark:border-slate-800">
            <div className="flex items-center gap-2.5">
              <BrandLogo size={30} className="size-7.5" />
              <div>
                <p className="text-sm font-bold">ScamShield</p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  {roleLabel}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setMobileMenuOpen(false)}
              aria-label="Đóng menu"
              className="grid size-8 place-items-center rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <X size={18} />
            </button>
          </div>

          <nav
            aria-label="Điều hướng kiểm duyệt di động"
            className="flex-1 space-y-1 overflow-y-auto p-3"
          >
            {MODERATOR_NAV_LINKS.map((item) => {
              const active = isNavActive(item.href, item.exact)
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setMobileMenuOpen(false)}
                  aria-current={active ? "page" : undefined}
                  className={`flex items-center rounded-lg px-3.5 py-2.5 text-sm font-semibold transition-colors ${
                    active
                      ? "bg-emerald-600 text-white"
                      : "text-slate-700 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
                  }`}
                >
                  {item.label}
                </Link>
              )
            })}
          </nav>

          <div className="border-t border-slate-200 p-3 dark:border-slate-800">
            <p className="truncate px-2 pb-2 text-xs font-medium text-slate-500 dark:text-slate-400">
              {accountName}
            </p>
            <button
              type="button"
              onClick={() => {
                setMobileMenuOpen(false)
                setLogoutConfirmOpen(true)
              }}
              className="flex w-full items-center justify-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <SignOut size={15} weight="bold" />
              Đăng xuất
            </button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Ported Lucian #436 Logout Confirmation Dialog */}
      <LucianDeleteConfirm
        open={logoutConfirmOpen}
        onOpenChange={setLogoutConfirmOpen}
        title="Đăng xuất phiên kiểm duyệt?"
        description="Phiên làm việc hiện tại của bạn sẽ kết thúc. Bạn có thể đăng nhập lại bất cứ lúc nào."
        cancelLabel="Ở lại"
        confirmLabel="Đăng xuất"
        doneMessage="Đang đăng xuất"
        onConfirm={() => handleLogout()}
      />
    </header>
  )
}
