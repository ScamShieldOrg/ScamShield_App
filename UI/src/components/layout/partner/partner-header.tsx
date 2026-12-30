"use client"

import { useEffect, useMemo, useRef, useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import {
  ArrowRight,
  Asterisk,
  Bell,
  Check,
  List,
  MagnifyingGlass,
  User,
  X,
} from "@phosphor-icons/react"
import { useAuthStore } from "@/store/auth.store"
import { lucianToast } from "@/lib/lucian-toast"

interface PartnerQuickJump {
  id: string
  label: string
  subtitle: string
  href: string
  keywords: string[]
}

const PARTNER_SECTIONS: PartnerQuickJump[] = [
  {
    id: "overview",
    label: "Hồ sơ đối tác & Tổ chức",
    subtitle: "Thông tin doanh nghiệp, mã số thuế, kênh chính thức",
    href: "/business-partner",
    keywords: [
      "overview",
      "organization",
      "tổng quan",
      "hồ sơ",
      "tổ chức",
      "doanh nghiệp",
      "hotline",
      "domain",
    ],
  },
  {
    id: "alerts",
    label: "Phát lệnh cảnh báo IOC",
    subtitle: "Phát cảnh báo khẩn cấp cho số TK, URL, số điện thoại",
    href: "/business-partner/alerts",
    keywords: [
      "alerts",
      "cảnh báo",
      "khẩn cấp",
      "ioc",
      "url",
      "stk",
      "số tài khoản",
    ],
  },
  {
    id: "incidents",
    label: "Vụ việc mạo danh",
    subtitle: "Theo dõi và xử lý các vụ việc mạo danh thương hiệu",
    href: "/business-partner/incidents",
    keywords: ["incidents", "vụ việc", "mạo danh", "sự cố", "tố cáo"],
  },
  {
    id: "threat-intel",
    label: "Đóng góp tình báo (Threat Intel)",
    subtitle: "Chia sẻ dữ liệu IOC và dấu hiệu lừa đảo mới",
    href: "/business-partner/threat-intel",
    keywords: ["threat intel", "tình báo", "ioc", "đóng góp", "dữ liệu"],
  },
  {
    id: "webhook",
    label: "Cài đặt Webhook",
    subtitle: "Cấu hình endpoint nhận sự kiện bảo mật thời gian thực",
    href: "/business-partner/webhook",
    keywords: ["webhook", "api", "cài đặt", "tích hợp", "endpoint"],
  },
]

interface PartnerNotification {
  id: string
  title: string
  detail: string
  href: string
  unread: boolean
}

const INITIAL_PARTNER_ALERTS: PartnerNotification[] = [
  {
    id: "p-alert-1",
    title: "Cảnh báo mạo danh thương hiệu",
    detail: "Kiểm tra danh sách vụ việc mạo danh đang chờ phản hồi",
    href: "/business-partner/incidents",
    unread: true,
  },
  {
    id: "p-alert-2",
    title: "Kênh phát lệnh IOC sẵn sàng",
    detail: "Gửi cảnh báo khẩn cấp về số tài khoản hoặc tên miền giả mạo",
    href: "/business-partner/alerts",
    unread: true,
  },
  {
    id: "p-alert-3",
    title: "Đồng bộ Webhook B2B",
    detail: "Xem lại trạng thái kết nối và khóa ký Webhook",
    href: "/business-partner/webhook",
    unread: false,
  },
]

export function PartnerHeader({
  onOpenMobileMenu,
}: {
  onOpenMobileMenu: () => void
}) {
  const router = useRouter()
  const user = useAuthStore((state) => state.user)
  const account = user?.email || "Đối tác doanh nghiệp"

  const [query, setQuery] = useState("")
  const [searchOpen, setSearchOpen] = useState(false)
  const [notifOpen, setNotifOpen] = useState(false)
  const [alerts, setAlerts] = useState<PartnerNotification[]>(
    INITIAL_PARTNER_ALERTS
  )

  const searchRef = useRef<HTMLDivElement>(null)
  const notifRef = useRef<HTMLDivElement>(null)

  const filteredSections = useMemo(() => {
    const normalized = query.trim().toLocaleLowerCase("vi-VN")
    if (!normalized) return PARTNER_SECTIONS
    return PARTNER_SECTIONS.filter(
      (section) =>
        section.label.toLocaleLowerCase("vi-VN").includes(normalized) ||
        section.subtitle.toLocaleLowerCase("vi-VN").includes(normalized) ||
        section.keywords.some((kw) => kw.includes(normalized))
    )
  }, [query])

  const unreadCount = alerts.filter((a) => a.unread).length

  useEffect(() => {
    const onMouseDown = (e: MouseEvent) => {
      const target = e.target as Node
      if (searchOpen && !searchRef.current?.contains(target)) {
        setSearchOpen(false)
      }
      if (notifOpen && !notifRef.current?.contains(target)) {
        setNotifOpen(false)
      }
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setSearchOpen(false)
        setNotifOpen(false)
      }
    }
    document.addEventListener("mousedown", onMouseDown)
    window.addEventListener("keydown", onKeyDown)
    return () => {
      document.removeEventListener("mousedown", onMouseDown)
      window.removeEventListener("keydown", onKeyDown)
    }
  }, [searchOpen, notifOpen])

  const handleMarkAllRead = () => {
    setAlerts((prev) => prev.map((a) => ({ ...a, unread: false })))
    lucianToast.success("Đã đánh dấu tất cả cảnh báo là đã đọc")
  }

  return (
    <header className="sticky top-0 z-30 flex min-h-16 items-center justify-between gap-2 border-b border-slate-200/60 bg-[#faf8ff] px-4 sm:gap-4 sm:px-6 dark:border-slate-800 dark:bg-slate-900">
      <div className="flex min-w-0 items-center gap-2 xl:gap-4">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          aria-label="Mở menu"
          aria-haspopup="dialog"
          className="grid size-9 shrink-0 place-items-center rounded-lg hover:bg-[#e9edff] lg:hidden dark:hover:bg-slate-800"
        >
          <List size={20} />
        </button>
        <div className="flex min-w-0 items-center gap-1 text-xs font-semibold">
          <span className="shrink-0 text-slate-600 dark:text-slate-300">
            B2B Portal
          </span>
          <span aria-hidden="true" className="hidden sm:inline">
            &rsaquo;
          </span>
          <span className="hidden min-w-0 truncate sm:inline" title={account}>
            {account}
          </span>
        </div>
      </div>

      <div className="flex min-w-0 shrink-0 items-center gap-2 sm:gap-4">
        {/* Live Quick-Jump Search */}
        <div ref={searchRef} className="relative hidden w-56 lg:block xl:w-72">
          <MagnifyingGlass
            size={16}
            className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-slate-500"
          />
          <input
            type="search"
            value={query}
            onFocus={() => setSearchOpen(true)}
            onChange={(e) => {
              setQuery(e.target.value)
              setSearchOpen(true)
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter" && filteredSections.length > 0) {
                e.preventDefault()
                setSearchOpen(false)
                router.push(filteredSections[0].href)
              }
            }}
            aria-label="Tìm nhanh mục đối tác, IOC, cảnh báo, webhook"
            placeholder="Tìm nhanh mục B2B, IOC, Webhook..."
            className="h-10 w-full rounded-lg bg-[#f2f3ff] pr-8 pl-9 text-sm placeholder:text-slate-500 focus-visible:outline-2 focus-visible:outline-ring dark:bg-slate-800 dark:placeholder:text-slate-400"
          />
          {query && (
            <button
              type="button"
              onClick={() => {
                setQuery("")
                setSearchOpen(true)
              }}
              aria-label="Xóa từ khóa tìm kiếm"
              className="absolute top-1/2 right-2 grid size-6 -translate-y-1/2 place-items-center rounded-full text-slate-500 hover:bg-black/10 hover:text-slate-900 dark:hover:bg-white/10 dark:hover:text-white"
            >
              <X size={13} weight="bold" />
            </button>
          )}

          {searchOpen && (
            <div
              role="listbox"
              aria-label="Kết quả chuyển nhanh"
              className="absolute right-0 left-0 z-50 mt-2 overflow-hidden rounded-xl border border-border bg-popover text-popover-foreground shadow-xl"
            >
              {filteredSections.length === 0 ? (
                <div className="px-3.5 py-4 text-center text-xs text-muted-foreground">
                  Không tìm thấy mục phù hợp với “{query}”.
                </div>
              ) : (
                <ul className="divide-y divide-border/70 py-1">
                  {filteredSections.map((item) => (
                    <li key={item.id}>
                      <Link
                        href={item.href}
                        onClick={() => {
                          setSearchOpen(false)
                          setQuery("")
                        }}
                        className="flex items-center justify-between gap-2 px-3.5 py-2.5 transition-colors hover:bg-muted/70"
                      >
                        <div className="min-w-0">
                          <p className="truncate text-xs font-semibold text-foreground">
                            {item.label}
                          </p>
                          <p className="truncate text-[11px] text-muted-foreground">
                            {item.subtitle}
                          </p>
                        </div>
                        <ArrowRight
                          size={14}
                          className="shrink-0 text-emerald-600 dark:text-emerald-400"
                        />
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </div>

        <Link
          href="/business-partner/alerts"
          className="inline-flex h-10 shrink-0 items-center gap-1 rounded-lg bg-[#ba1a1a] px-2 text-xs font-semibold whitespace-nowrap text-white hover:bg-[#93000a] sm:px-4 sm:text-sm"
        >
          <Asterisk size={15} weight="bold" className="hidden sm:block" />
          Khẩn cấp IOC
        </Link>

        {/* Interactive Notification Bell */}
        <div ref={notifRef} className="relative">
          <button
            type="button"
            onClick={() => setNotifOpen((prev) => !prev)}
            aria-expanded={notifOpen}
            aria-haspopup="menu"
            aria-label="Thông báo đối tác"
            className="relative grid size-8 shrink-0 place-items-center rounded-lg bg-[#e9edff] hover:bg-[#d0d9fd] sm:size-10 dark:bg-slate-800 dark:hover:bg-slate-700"
          >
            <Bell size={18} />
            {unreadCount > 0 && (
              <span className="absolute -top-0.5 -right-0.5 flex min-w-4 items-center justify-center rounded-full bg-[#ba1a1a] px-1 text-[10px] leading-4 font-bold text-white tabular-nums">
                {unreadCount}
              </span>
            )}
          </button>

          {notifOpen && (
            <div
              role="menu"
              aria-label="Danh sách cảnh báo đối tác"
              className="absolute right-0 z-50 mt-2 w-80 max-w-[calc(100vw-2rem)] overflow-hidden rounded-xl border border-border bg-popover text-popover-foreground shadow-xl"
            >
              <div className="flex items-center justify-between border-b border-border px-4 py-3">
                <span className="text-xs font-bold">Cảnh báo B2B</span>
                {unreadCount > 0 && (
                  <button
                    type="button"
                    onClick={handleMarkAllRead}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 hover:underline dark:text-emerald-400"
                  >
                    <Check size={12} weight="bold" />
                    Đánh dấu tất cả đã đọc
                  </button>
                )}
              </div>
              <div className="divide-y divide-border">
                {alerts.map((alert) => (
                  <Link
                    key={alert.id}
                    href={alert.href}
                    onClick={() => {
                      setAlerts((prev) =>
                        prev.map((a) =>
                          a.id === alert.id ? { ...a, unread: false } : a
                        )
                      )
                      setNotifOpen(false)
                    }}
                    className="flex items-start gap-2.5 px-4 py-3 transition-colors hover:bg-muted/60"
                  >
                    <span
                      className={`mt-1.5 size-2 shrink-0 rounded-full ${
                        alert.unread ? "bg-emerald-500" : "bg-transparent"
                      }`}
                      aria-hidden="true"
                    />
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-foreground">
                        {alert.title}
                      </p>
                      <p className="mt-0.5 text-[11px] leading-relaxed text-muted-foreground">
                        {alert.detail}
                      </p>
                    </div>
                  </Link>
                ))}
              </div>
            </div>
          )}
        </div>

        <div
          className="grid size-8 shrink-0 place-items-center rounded-full bg-black text-white dark:bg-slate-700"
          title={account}
        >
          <User size={15} aria-label={account} />
        </div>
      </div>
    </header>
  )
}
