import { Info, ShieldCheck } from "@phosphor-icons/react"
import {
  domainVerificationTime,
  type DomainVerification,
} from "@/features/auth/services/domain-verification.service"

export function DomainVerificationSuccess({
  verification,
}: {
  verification: DomainVerification
}) {
  return (
    <div role="status" className="space-y-5">
      <div className="flex items-start gap-3.5">
        <div className="flex size-11 shrink-0 items-center justify-center rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
          <ShieldCheck size={24} weight="fill" aria-hidden="true" />
        </div>
        <div>
          <h3 className="font-heading text-lg font-bold text-foreground">
            Đăng ký thành công
          </h3>
          <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
            Hồ sơ đang trong quá trình xét duyệt trong{" "}
            <strong className="font-semibold text-foreground">48 giờ</strong> kể
            từ lần xác minh tên miền thành công đầu tiên.
          </p>
        </div>
      </div>

      <dl className="grid gap-3 rounded-lg border border-border bg-muted/30 p-4 text-sm sm:grid-cols-2">
        <div>
          <dt className="text-xs font-medium text-muted-foreground">
            Xác minh lúc
          </dt>
          <dd className="mt-1 font-semibold text-foreground">
            {domainVerificationTime(verification.verifiedAt)}
          </dd>
        </div>
        <div>
          <dt className="text-xs font-medium text-muted-foreground">
            Dự kiến xét duyệt trước
          </dt>
          <dd className="mt-1 font-semibold text-foreground">
            {domainVerificationTime(verification.reviewDueAt)} (giờ Việt Nam)
          </dd>
        </div>
      </dl>

      <p className="flex items-start gap-2 text-xs leading-relaxed text-muted-foreground">
        <Info size={15} className="mt-0.5 shrink-0" aria-hidden="true" />
        <span>
          Bạn có thể đóng trang này. Kết quả xác minh đã được lưu cùng hồ sơ.
        </span>
      </p>
    </div>
  )
}
