import type { UserRole } from "@/types/user"

export const ROLE_HOME: Record<UserRole, string> = {
  GUEST: "/guest",
  REGISTERED_USER: "/user",
  MODERATOR: "/moderator",
  ADMINISTRATOR: "/admin",
  BUSINESS_PARTNER: "/business-partner",
}

/** Return null only when the current role may render this layout. */
export function getRoleRedirect(
  role: UserRole | null,
  authenticated: boolean,
  allowedRoles: readonly UserRole[],
  pathname: string
): string | null {
  const currentRole = authenticated ? role : "GUEST"
  if (currentRole && allowedRoles.includes(currentRole)) return null

  if (!authenticated || currentRole === "GUEST") return "/login"
  if (!currentRole) return "/forbidden"

  if (currentRole === "REGISTERED_USER" && allowedRoles.includes("GUEST")) {
    if (pathname === "/") return "/user"
    if (pathname === "/guest" || pathname.startsWith("/guest/")) {
      return `/user${pathname.slice("/guest".length)}`
    }
  }

  return ROLE_HOME[currentRole] ?? "/forbidden"
}
