import type { Metadata } from "next"
import { DomainVerificationView } from "@/components/features/auth/domain-verification-view"

export const metadata: Metadata = {
  title: "Xác thực tên miền | ScamShield",
  robots: { index: false, follow: false },
}

export default function DomainVerificationPage() {
  return <DomainVerificationView />
}
