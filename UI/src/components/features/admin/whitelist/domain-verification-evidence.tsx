import {
  CheckCircle,
  CircleNotch,
  Clock,
  Globe,
  Info,
  ShieldCheck,
  WarningCircle,
} from "@phosphor-icons/react"
import { InfoTooltip } from "@/components/ui/info-tooltip"
import {
  domainVerificationTime,
  type DomainVerification,
} from "@/features/auth/services/domain-verification.service"
import { cn } from "@/lib/utils"

type Tone = "success" | "warning" | "error" | "neutral"

const toneStyles: Record<Tone, string> = {
  success:
    "border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300",
  warning:
    "border-amber-200 bg-amber-50 text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200",
  error: "border-destructive/25 bg-destructive/10 text-destructive",
  neutral: "border-border bg-background text-muted-foreground",
}

const safetyMeta: Record<
  string,
  { label: string; tone: Tone; icon: "shield" | "warn" | "spin" | "info" }
> = {
  NOT_CHECKED: {
    label: "Chưa kiểm tra — chưa xác minh DNS",
    tone: "neutral",
    icon: "info",
  },
  QUEUED: {
    label: "Đang chờ kiểm tra an toàn tên miền",
    tone: "warning",
    icon: "spin",
  },
  RUNNING: {
    label: "Đang kiểm tra an toàn tên miền",
    tone: "warning",
    icon: "spin",
  },
  NO_MATCH: {
    label: "Chưa phát hiện cảnh báo trong các URL đã kiểm tra",
    tone: "success",
    icon: "shield",
  },
  MATCH: {
    label: "Có cảnh báo nguy cơ từ nguồn kiểm tra an toàn",
    tone: "error",
    icon: "warn",
  },
  UNAVAILABLE: {
    label: "Chưa kiểm tra được — dịch vụ lỗi hoặc chưa cấu hình",
    tone: "warning",
    icon: "warn",
  },
}

function getDnsMeta(verification?: DomainVerification | null): {
  badge: string
  headline: string
  tone: Tone
} {
  if (verification?.status === "VERIFIED") {
    return {
      badge: "Đã xác minh DNS",
      headline: "Đã xác minh quyền kiểm soát tên miền qua DNS TXT",
      tone: "success",
    }
  }
  if (verification?.status === "EXPIRED") {
    return {
      badge: "Mã DNS hết hạn",
      headline: "Mã DNS đã hết hạn — chưa xác minh",
      tone: "warning",
    }
  }
  return {
    badge: "Chưa xác minh DNS",
    headline: "Chưa xác minh quyền kiểm soát tên miền",
    tone: "neutral",
  }
}

function SafetyStatusIcon({ icon }: { icon: "shield" | "warn" | "spin" | "info" }) {
  if (icon === "shield")
    return <ShieldCheck size={16} weight="fill" className="mt-0.5 shrink-0" aria-hidden="true" />
  if (icon === "warn")
    return <WarningCircle size={16} weight="fill" className="mt-0.5 shrink-0" aria-hidden="true" />
  if (icon === "spin")
    return <CircleNotch size={16} className="mt-0.5 shrink-0 animate-spin" aria-hidden="true" />
  return <Info size={16} className="mt-0.5 shrink-0" aria-hidden="true" />
}

export function DomainVerificationEvidence({
  verification,
}: {
  verification?: DomainVerification | null
}) {
  const verified = verification?.status === "VERIFIED"
  const dns = getDnsMeta(verification)
  const safety = verification?.safeBrowsing
  const safetyStatus = safety?.status ?? "NOT_CHECKED"
  const sourceLabel = safety?.source?.trim() || "Kiểm tra an toàn tên miền"
  const threatTypes = safety?.threatTypes ?? []
  const hasChongLuaDaoThreat = threatTypes.some((type) =>
    type.toUpperCase().startsWith("CHONGLUADAO")
  )
  const hasGoogleThreat = threatTypes.some(
    (type) => !type.toUpperCase().startsWith("CHONGLUADAO")
  )
  const baseSafetyInfo = safetyMeta[safetyStatus] ?? {
    label: "Chưa có kết quả kiểm tra",
    tone: "neutral" as const,
    icon: "info" as const,
  }
  const safetyInfo =
    safetyStatus === "MATCH"
      ? {
          ...baseSafetyInfo,
          label:
            hasChongLuaDaoThreat && !hasGoogleThreat
              ? "Có cảnh báo nguy cơ từ ChongLuaDao"
              : hasGoogleThreat && !hasChongLuaDaoThreat
                ? "Có cảnh báo nguy cơ từ Google Safe Browsing"
                : `Có cảnh báo nguy cơ từ ${sourceLabel}`,
        }
      : baseSafetyInfo
  const flagged = safetyStatus === "MATCH"
  const headerTone: Tone = flagged ? "error" : dns.tone
  const headerLabel = flagged ? "Cảnh báo an toàn tên miền" : dns.badge

  return (
    <section
      aria-labelledby="domain-verification-evidence-title"
      className="space-y-4 rounded-xl border border-border bg-muted/15 p-4 sm:p-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/70 pb-3">
        <div className="flex items-center gap-2">
          <div className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
            <Globe size={16} weight="duotone" aria-hidden="true" />
          </div>
          <h3
            id="domain-verification-evidence-title"
            className="font-heading text-sm font-bold text-foreground"
          >
            Xác minh tên miền
          </h3>
        </div>
        <span
          className={cn(
            "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold",
            toneStyles[headerTone]
          )}
        >
          {flagged ? (
            <WarningCircle size={13} weight="fill" aria-hidden="true" />
          ) : verified ? (
            <CheckCircle size={13} weight="fill" aria-hidden="true" />
          ) : (
            <Clock size={13} aria-hidden="true" />
          )}
          {headerLabel}
        </span>
      </div>

      <div className="grid gap-3.5 lg:grid-cols-2">
        <div className="flex flex-col justify-between space-y-3 rounded-xl border border-border/80 bg-background p-3.5">
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-bold tracking-wide text-muted-foreground uppercase">
                Quyền kiểm soát tên miền (DNS TXT)
              </span>
            </div>

            <div
              className={cn(
                "flex items-start gap-2 rounded-lg border px-3 py-2 text-xs font-medium",
                toneStyles[dns.tone]
              )}
            >
              {verified ? (
                <CheckCircle
                  size={16}
                  weight="fill"
                  className="mt-0.5 shrink-0"
                  aria-hidden="true"
                />
              ) : verification?.status === "EXPIRED" ? (
                <WarningCircle
                  size={16}
                  weight="fill"
                  className="mt-0.5 shrink-0"
                  aria-hidden="true"
                />
              ) : (
                <Info
                  size={16}
                  className="mt-0.5 shrink-0"
                  aria-hidden="true"
                />
              )}
              <span>{dns.headline}</span>
            </div>

            {verification ? (
              <dl className="grid gap-2.5 text-xs sm:grid-cols-2">
                <div className="rounded-lg border border-border/60 bg-muted/20 px-3 py-2 sm:col-span-2">
                  <dt className="text-[11px] text-muted-foreground">Tên miền</dt>
                  <dd className="mt-0.5 font-mono text-xs font-semibold break-all text-foreground">
                    {verification.domain}
                  </dd>
                </div>
                {verified && (
                  <>
                    <div className="rounded-lg border border-border/60 bg-muted/20 px-3 py-2">
                      <dt className="text-[11px] text-muted-foreground">
                        Xác minh lúc
                      </dt>
                      <dd className="mt-0.5 font-medium text-foreground">
                        {domainVerificationTime(verification.verifiedAt)} (giờ
                        Việt Nam)
                      </dd>
                    </div>
                    <div className="rounded-lg border border-border/60 bg-muted/20 px-3 py-2">
                      <dt className="text-[11px] text-muted-foreground">
                        Mốc xét duyệt
                      </dt>
                      <dd className="mt-0.5 font-medium text-foreground">
                        {domainVerificationTime(verification.reviewDueAt)}
                      </dd>
                    </div>
                  </>
                )}
              </dl>
            ) : (
              <p className="text-xs text-muted-foreground">
                Chưa có dữ liệu phiên xác minh tên miền cho hồ sơ này.
              </p>
            )}
          </div>
        </div>

        <div className="flex flex-col justify-between space-y-3 rounded-xl border border-border/80 bg-background p-3.5">
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <span className="text-[11px] font-bold tracking-wide text-muted-foreground uppercase">
                  {sourceLabel}
                </span>
                <InfoTooltip
                  label={`Thông tin về ${sourceLabel}`}
                  content="Hỗ trợ kiểm tra URL có bị ghi nhận liên quan đến phishing, mã độc hoặc nội dung lừa đảo từ các nguồn đối chiếu đã cấu hình"
                />
              </div>
              {safety?.checkedAt && (
                <span className="text-[11px] text-muted-foreground">
                  {domainVerificationTime(safety.checkedAt)}
                </span>
              )}
            </div>

            <div
              className={cn(
                "flex items-start gap-2 rounded-lg border px-3 py-2 text-xs font-medium",
                toneStyles[safetyInfo.tone]
              )}
            >
              <SafetyStatusIcon icon={safetyInfo.icon} />
              <span>{safetyInfo.label}</span>
            </div>

            {!!safety?.threatTypes.length && (
              <p className="rounded-lg border border-destructive/25 bg-destructive/5 px-3 py-2 text-xs font-medium break-words text-destructive">
                Loại cảnh báo: {safety.threatTypes.join(", ")}
              </p>
            )}

            {!!safety?.checkedUrls.length && (
              <div className="space-y-1.5 text-xs">
                <p className="text-[11px] font-medium text-muted-foreground">
                  URL trong phạm vi kiểm tra
                </p>
                <div className="space-y-1">
                  {safety.checkedUrls.map((url) => (
                    <p
                      key={url}
                      className="rounded-md border border-border/60 bg-muted/20 px-2.5 py-1 font-mono text-[11px] break-all text-foreground"
                    >
                      {url}
                    </p>
                  ))}
                </div>
              </div>
            )}

            {flagged && hasGoogleThreat && (
              <a
                href="https://transparencyreport.google.com/safe-browsing/search"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-block text-xs font-medium text-primary underline underline-offset-2"
              >
                Advisory provided by Google
              </a>
            )}
          </div>

          <p className="border-t border-border/60 pt-2.5 text-[11px] leading-relaxed text-muted-foreground">
            Nguồn: {sourceLabel}. Kết quả có thể có sai sót và không bảo đảm mọi
            đường dẫn hoặc tên miền phụ đều an toàn. Admin quyết định sau khi
            đối chiếu toàn bộ hồ sơ.
          </p>
        </div>
      </div>
    </section>
  )
}
