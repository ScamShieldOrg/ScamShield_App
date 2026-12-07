"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { usePathname } from "next/navigation"
import { useTheme } from "next-themes"
import { AnimatePresence, MotionConfig, motion } from "motion/react"
import {
  ArrowUpRight,
  List,
  Moon,
  ShieldCheck,
  SignIn,
  Sun,
  User as UserIcon,
  UserPlus,
  X,
} from "@phosphor-icons/react"
import { GUEST_NAV_ITEMS } from "@/config/navigation/guest-nav"
import { useAuthStore } from "@/store/auth.store"
import { decodeJwt } from "@/lib/utils/jwtUtil"
import type { UserRole } from "@/types/user"
import { useScamCheckTheme } from "@/components/features/check/scam-check-theme"
import { ScamThemePicker } from "@/components/features/check/scam-theme-switcher"
import {
  ChromeAmbientOverlay,
  useChromePointerGlow,
} from "@/components/shared/chrome-ambient-surface"
import { cn } from "@/lib/utils"

function getDashboardHref(role: UserRole | string | null | undefined): string {
  switch (role) {
    case "ADMINISTRATOR":
      return "/admin"
    case "REGISTERED_USER":
      return "/user"
    case "MODERATOR":
      return "/moderator"
    case "GUEST":
      return "/guest"
    case "BUSINESS_PARTNER":
      return "/business-partner"
    default:
      return "/user"
  }
}

export function GuestHeader() {
  const pathname = usePathname()
  const { resolvedTheme, setTheme } = useTheme()
  const { theme: antiScamTheme } = useScamCheckTheme()
  const { glowLayerRef, handlePointerMove, handlePointerLeave } =
    useChromePointerGlow()
  const [mounted, setMounted] = useState(false)
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const token = useAuthStore((state) => state.token)
  const user = useAuthStore((state) => state.user)

  useEffect(() => {
    const id = window.requestAnimationFrame(() => setMounted(true))
    return () => window.cancelAnimationFrame(id)
  }, [])

  useEffect(() => {
    if (!mobileMenuOpen) return
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setMobileMenuOpen(false)
      }
    }
    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [mobileMenuOpen])

  let currentRole: UserRole | string | null = user?.role || null
  if (!currentRole && token) {
    const decoded = decodeJwt(token)
    currentRole = (decoded?.role as UserRole) || null
  }

  const isLoggedIn = mounted && Boolean(token || user)
  const isDark = mounted && resolvedTheme === "dark"
  const dashboardHref = getDashboardHref(currentRole)
  const colorModeLabel = isDark
    ? "Chuyển sang giao diện sáng"
    : "Chuyển sang giao diện tối"

  const isNavItemActive = (href: string) =>
    href === "/guest"
      ? pathname === "/" ||
      pathname === "/guest" ||
      pathname.startsWith("/guest/check")
      : pathname.startsWith(href)

  return (
    <MotionConfig reducedMotion="user">
      <header
        onPointerMove={handlePointerMove}
        onPointerLeave={handlePointerLeave}
        className={cn(
          "sticky top-0 z-40 w-full shrink-0 border-b font-sans antialiased backdrop-blur-md transition-colors duration-200",
          antiScamTheme.headerBg
        )}
      >
        <ChromeAmbientOverlay
          glowLayerRef={glowLayerRef}
          theme={antiScamTheme}
          edge="bottom"
        />
        <div className="relative z-10 mx-auto flex h-16 max-w-[1440px] items-center justify-between gap-2 px-3 sm:gap-3 sm:px-6 lg:px-8">
          {/* Left: Brand & Desktop Navigation */}
          <div className="flex min-w-0 flex-1 items-center gap-3">
            <Link
              href="/guest"
              aria-label="ScamShield VN"
              className="group inline-flex min-h-10 shrink-0 items-center gap-2.5 rounded-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            >
              <div
                className={cn(
                  "flex size-9 items-center justify-center rounded-lg border shadow-xs transition-[transform,background-color,color] duration-150 group-hover:scale-[1.03]",
                  antiScamTheme.brandBadge
                )}
              >
                <ShieldCheck aria-hidden="true" size={20} weight="fill" />
              </div>
              <span className="hidden font-heading text-base font-bold tracking-[-0.02em] whitespace-nowrap text-foreground min-[360px]:inline sm:text-lg">
                ScamShield VN
              </span>
            </Link>

            <div
              aria-hidden="true"
              className="hidden h-5 w-px shrink-0 bg-border xl:block"
            />

            <nav
              aria-label="Điều hướng chính"
              className="hidden min-w-0 [scrollbar-width:none] items-center gap-1 overflow-x-auto py-1 xl:flex"
            >
              {GUEST_NAV_ITEMS.map((item) => {
                const isActive = isNavItemActive(item.href)
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    aria-current={isActive ? "page" : undefined}
                    className={cn(
                      "inline-flex h-9 shrink-0 items-center rounded-full px-2.5 text-sm font-semibold whitespace-nowrap transition-colors duration-120 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring",
                      isActive
                        ? antiScamTheme.guestNavActive
                        : "text-muted-foreground hover:bg-muted hover:text-foreground"
                    )}
                  >
                    {item.title}
                  </Link>
                )
              })}
            </nav>
          </div>

          {/* Right: Auth Actions, Theme Toggle & Mobile Drawer Trigger */}
          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            {isLoggedIn ? (
              <Link
                href={dashboardHref}
                className={cn(
                  "inline-flex h-10 shrink-0 items-center gap-2 rounded-full px-4 text-xs font-semibold whitespace-nowrap shadow-xs transition-[opacity,transform] duration-120 hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring active:scale-[0.97]",
                  antiScamTheme.guestNavActive
                )}
                aria-label="Đi đến bảng điều khiển cá nhân"
              >
                <UserIcon aria-hidden="true" size={16} weight="bold" />
                <span className="hidden sm:inline">Bảng điều khiển</span>
              </Link>
            ) : (
              <>
                <Link
                  href="/login"
                  className="inline-flex h-10 min-w-10 shrink-0 items-center justify-center rounded-full px-2.5 text-sm font-medium whitespace-nowrap text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring sm:px-3.5"
                >
                  <SignIn
                    aria-hidden="true"
                    size={17}
                    weight="bold"
                    className="min-[480px]:hidden"
                  />
                  <span className="sr-only min-[480px]:not-sr-only">
                    Đăng nhập
                  </span>
                </Link>

                <Link
                  href="/register"
                  className={cn(
                    "inline-flex h-10 min-w-10 shrink-0 items-center justify-center gap-1.5 rounded-full px-2.5 text-xs font-semibold whitespace-nowrap shadow-xs transition-[opacity,transform] duration-120 hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring active:scale-[0.97] sm:px-4 sm:text-sm",
                    antiScamTheme.guestNavActive
                  )}
                >
                  <UserPlus
                    aria-hidden="true"
                    size={17}
                    weight="bold"
                    className="min-[480px]:hidden"
                  />
                  <span className="sr-only min-[480px]:not-sr-only">
                    Tạo tài khoản
                  </span>
                  <ArrowUpRight
                    aria-hidden="true"
                    size={14}
                    weight="bold"
                    className="hidden min-[480px]:inline"
                  />
                </Link>
              </>
            )}

            <ScamThemePicker
              variant="header-compact"
              className="hidden sm:block"
            />

            <button
              type="button"
              onClick={() => setTheme(isDark ? "light" : "dark")}
              className="hidden min-h-10 min-w-10 cursor-pointer items-center justify-center rounded-full border border-black/10 bg-card text-foreground shadow-2xs transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring sm:inline-flex dark:border-white/10"
              aria-label={colorModeLabel}
            >
              {mounted ? (
                isDark ? (
                  <Sun aria-hidden="true" size={17} weight="bold" />
                ) : (
                  <Moon aria-hidden="true" size={17} weight="bold" />
                )
              ) : (
                <Moon aria-hidden="true" size={17} weight="bold" />
              )}
            </button>

            <button
              type="button"
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              aria-expanded={mobileMenuOpen}
              aria-label={
                mobileMenuOpen ? "Đóng menu điều hướng" : "Mở menu điều hướng"
              }
              className="inline-flex min-h-10 min-w-10 cursor-pointer items-center justify-center rounded-full border border-black/10 bg-card text-foreground shadow-2xs transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring xl:hidden dark:border-white/10"
            >
              {mobileMenuOpen ? (
                <X aria-hidden="true" size={18} weight="bold" />
              ) : (
                <List aria-hidden="true" size={18} weight="bold" />
              )}
            </button>
          </div>
        </div>

        {/* Mobile Navigation Dropdown */}
        <AnimatePresence initial={false}>
          {mobileMenuOpen && (
            <motion.nav
              aria-label="Điều hướng di động"
              initial={{ opacity: 0, y: -6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
              className="border-t border-black/10 bg-card px-4 py-3 shadow-md xl:hidden dark:border-white/10"
            >
              <div className="flex flex-col gap-1">
                {GUEST_NAV_ITEMS.map((item) => {
                  const isActive = isNavItemActive(item.href)
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      onClick={() => setMobileMenuOpen(false)}
                      aria-current={isActive ? "page" : undefined}
                      className={cn(
                        "inline-flex min-h-10 items-center rounded-lg px-3.5 text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
                        isActive
                          ? "bg-primary text-primary-foreground"
                          : "text-foreground/85 hover:bg-muted hover:text-foreground"
                      )}
                    >
                      {item.title}
                    </Link>
                  )
                })}
              </div>
              <div className="mt-2 flex items-center justify-between gap-2 border-t border-border pt-2 sm:hidden">
                <button
                  type="button"
                  onClick={() => setTheme(isDark ? "light" : "dark")}
                  className="inline-flex min-h-10 items-center gap-2 rounded-lg px-3 text-xs font-semibold text-foreground hover:bg-muted"
                >
                  {isDark ? (
                    <Sun aria-hidden="true" size={16} />
                  ) : (
                    <Moon aria-hidden="true" size={16} />
                  )}
                  {colorModeLabel}
                </button>
                <ScamThemePicker variant="header-compact" />
              </div>
            </motion.nav>
          )}
        </AnimatePresence>
      </header>
    </MotionConfig>
  )
}
