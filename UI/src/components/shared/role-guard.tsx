"use client"

import { useEffect } from "react"
import { usePathname, useRouter } from "next/navigation"
import { useAuthSession } from "@/providers/auth-provider"
import { getRoleRedirect } from "@/lib/auth/role-navigation"
import type { UserRole } from "@/types/user"

interface RoleGuardProps {
  children: React.ReactNode
  allowedRoles: UserRole[]
}

export function RoleGuard({ children, allowedRoles }: RoleGuardProps) {
  const router = useRouter()
  const pathname = usePathname()
  const { isInitialized, token, role } = useAuthSession()
  const redirectTo = getRoleRedirect(
    role,
    Boolean(token),
    allowedRoles,
    pathname
  )

  useEffect(() => {
    if (!isInitialized || !redirectTo) return
    const suffix =
      role === "REGISTERED_USER" && allowedRoles.includes("GUEST")
        ? window.location.search + window.location.hash
        : ""
    router.replace(redirectTo + suffix)
  }, [isInitialized, redirectTo, role, allowedRoles, router])

  if (!isInitialized || redirectTo) {
    return (
      <div
        role="status"
        aria-label="Đang kiểm tra quyền truy cập"
        className="flex min-h-screen w-full items-center justify-center"
      >
        <div className="size-8 animate-spin rounded-full border-4 border-primary border-t-transparent" />
      </div>
    )
  }

  return <>{children}</>
}
