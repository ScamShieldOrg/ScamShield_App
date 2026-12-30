"use client"

import { useState } from "react"
import { Dialog } from "@base-ui/react/dialog"
import { List, X } from "@phosphor-icons/react"
import { Button } from "@/components/ui/button"
import { BrandLogo } from "@/components/shared/brand-logo"
import { AdminSidebar } from "./admin-sidebar"
import { ADMIN_NAV_ITEMS } from "@/config/navigation/admin-nav"
import {
  LucianCommandPalette,
  type LucianCommandItem,
} from "@/components/lucian/lucian-command-palette"

const ADMIN_COMMANDS: LucianCommandItem[] = [
  ...ADMIN_NAV_ITEMS.map((item, idx) => ({
    id: `admin-${item.href}`,
    group: "Quản trị hệ thống",
    label: item.title,
    href: item.href,
    keywords: ["admin", "quản trị", item.href],
    badge: String(idx + 1),
    gradient: "linear-gradient(140deg,#059669,#10B981)",
  })),
  {
    id: "mod-overview",
    group: "Cổng Kiểm duyệt",
    label: "Tổng quan Kiểm duyệt",
    href: "/moderator",
    keywords: ["moderator", "kiểm duyệt"],
    badge: "M",
    gradient: "linear-gradient(140deg,#0EA5E9,#0284C7)",
  },
  {
    id: "mod-reports",
    group: "Cổng Kiểm duyệt",
    label: "Hàng chờ báo cáo lừa đảo",
    href: "/moderator/reports",
    keywords: ["reports", "báo cáo", "hàng chờ"],
    badge: "R",
  },
  {
    id: "mod-disputes",
    group: "Cổng Kiểm duyệt",
    label: "Hàng chờ khiếu nại",
    href: "/moderator/disputes",
    keywords: ["disputes", "khiếu nại"],
    badge: "D",
  },
  {
    id: "mod-flagged",
    group: "Cổng Kiểm duyệt",
    label: "Xử lý lạm dụng tài khoản",
    href: "/moderator/flagged-accounts",
    keywords: ["abuse", "lạm dụng", "flagged"],
    badge: "A",
  },
  {
    id: "mod-indicators",
    group: "Cổng Kiểm duyệt",
    label: "Thẩm định đối tác & Whitelist",
    href: "/moderator/indicators",
    keywords: ["whitelist", "đối tác", "thẩm định"],
    badge: "W",
  },
]

export function AdminDashboardShell({
  children,
}: {
  children: React.ReactNode
}) {
  const [menuOpen, setMenuOpen] = useState(false)

  return (
    <div className="min-h-dvh bg-background text-foreground">
      <a
        href="#admin-content"
        className="sr-only z-50 rounded-md bg-card p-3 focus:not-sr-only focus:fixed focus:top-2 focus:left-2"
      >
        Đến nội dung chính
      </a>
      <aside className="fixed inset-y-0 left-0 hidden w-56 border-r border-border md:block">
        <AdminSidebar />
      </aside>
      <div className="flex items-center border-b border-border bg-card px-4 py-3 md:hidden">
        <Dialog.Root open={menuOpen} onOpenChange={setMenuOpen}>
          <Dialog.Trigger
            render={
              <Button
                variant="ghost"
                size="icon"
                aria-label="Mở điều hướng quản trị"
              />
            }
          >
            <List size={22} />
          </Dialog.Trigger>
          <span className="ml-3 inline-flex items-center gap-2 font-heading text-sm font-bold">
            <BrandLogo size={24} className="size-6" />
            ScamShield · Quản trị
          </span>
          <Dialog.Portal>
            <Dialog.Backdrop className="fixed inset-0 z-40 bg-black/40" />
            <Dialog.Popup className="fixed inset-y-0 left-0 z-50 w-64 bg-card outline-none">
              <Dialog.Title className="sr-only">
                Điều hướng quản trị
              </Dialog.Title>
              <Dialog.Close
                render={
                  <Button
                    variant="ghost"
                    size="icon"
                    className="absolute top-2 right-2"
                    aria-label="Đóng điều hướng"
                  />
                }
              >
                <X size={18} />
              </Dialog.Close>
              <AdminSidebar onNavigate={() => setMenuOpen(false)} />
            </Dialog.Popup>
          </Dialog.Portal>
        </Dialog.Root>
      </div>
      <main
        id="admin-content"
        tabIndex={-1}
        className="min-w-0 px-4 py-6 outline-none sm:px-6 md:ml-56 md:px-8 md:py-8 lg:px-10"
      >
        <div className="mb-5 flex items-center justify-end">
          <LucianCommandPalette
            commands={ADMIN_COMMANDS}
            triggerLabel="Đi tới trang quản trị…"
            placeholder="Tìm trang Quản trị hoặc Kiểm duyệt…"
          />
        </div>
        {children}
      </main>
    </div>
  )
}
