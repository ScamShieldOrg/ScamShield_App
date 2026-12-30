"use client"

import { useEffect, useState } from "react"
import { X } from "@phosphor-icons/react"
import { Dialog, DialogContent } from "@/components/ui/dialog"
import { PartnerSidebar } from "./partner-sidebar"
import { PartnerHeader } from "./partner-header"

export function PartnerDashboardShell({
  children,
}: {
  children: React.ReactNode
}) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const closeMobileMenu = () => setMobileMenuOpen(false)

  useEffect(() => {
    const desktop = window.matchMedia("(min-width: 64rem)")
    const closeOnDesktop = () => {
      if (desktop.matches) setMobileMenuOpen(false)
    }
    desktop.addEventListener("change", closeOnDesktop)
    return () => desktop.removeEventListener("change", closeOnDesktop)
  }, [])

  return (
    <div className="min-h-screen bg-[#faf8ff] font-sans text-[#131b2e] dark:bg-slate-950 dark:text-slate-100">
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-[250px] lg:block">
        <PartnerSidebar />
      </aside>

      <Dialog open={mobileMenuOpen} onOpenChange={setMobileMenuOpen}>
        <DialogContent
          variant="drawer-left"
          aria-label="Điều hướng đối tác doanh nghiệp"
          viewportClassName="lg:hidden"
          backdropClassName="lg:hidden"
          className="w-[250px] max-w-full bg-transparent p-0"
        >
          <PartnerSidebar
            onNavigate={closeMobileMenu}
            closeButton={
              <button
                type="button"
                onClick={closeMobileMenu}
                aria-label="Đóng menu"
                className="grid size-8 place-items-center rounded-md hover:bg-black/10 dark:hover:bg-white/10"
              >
                <X size={18} />
              </button>
            }
          />
        </DialogContent>
      </Dialog>

      {/* Main Content Area */}
      <div className="min-w-0 lg:pl-[250px]">
        <PartnerHeader onOpenMobileMenu={() => setMobileMenuOpen(true)} />
        <main className="mx-auto w-full max-w-[1440px] p-4 sm:p-6">
          {children}
        </main>
      </div>
    </div>
  )
}
