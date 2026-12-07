import { GuestShell } from "@/components/layout/guest/guest-shell"
import { RoleGuard } from "@/components/shared/role-guard"

export default function GuestLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    <RoleGuard allowedRoles={["GUEST"]}>
      <GuestShell>{children}</GuestShell>
    </RoleGuard>
  )
}
