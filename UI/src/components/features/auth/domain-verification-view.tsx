"use client"

import Link from "next/link"
import {
  ArrowCounterClockwise,
  ArrowLeft,
  CheckCircle,
  CircleNotch,
  Clock,
  Globe,
  Info,
  WarningCircle,
} from "@phosphor-icons/react"
import { Button } from "@/components/ui/button"
import { useDomainVerification } from "@/features/auth/hooks/use-domain-verification"
import { domainVerificationTime } from "@/features/auth/services/domain-verification.service"
import { DomainRecoveryForm } from "./domain-recovery-form"
import { DnsRecord } from "./domain-dns-record"
import { DomainVerificationSuccess } from "./domain-verification-success"

const DNS_STEPS = [
  "Mở phần quản lý DNS tại nhà cung cấp tên miền hoặc chuyển hướng dẫn cho bộ phận IT.",
  "Thêm bản ghi TXT theo thông tin bên dưới, rồi lưu thay đổi.",
  "Quay lại trang này và bấm “Xác thực”. DNS có thể cần thêm thời gian cập nhật.",
]

export function DomainVerificationView() {
  const { data, mode, busy, error, message, load, perform, recovered } =
    useDomainVerification()

  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-8 sm:px-6 sm:py-12">
      <div className="mb-6 flex items-start gap-3.5">
        <div className="flex size-11 shrink-0 items-center justify-center rounded-xl border border-primary/15 bg-primary/10 text-primary">
          <Globe size={22} aria-hidden="true" />
        </div>
        <div>
          <h1 className="font-heading text-2xl font-bold tracking-tight">
            Xác thực tên miền
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Chứng minh quyền kiểm soát tên miền trong hồ sơ doanh nghiệp.
          </p>
        </div>
      </div>

      {mode === "loading" && (
        <div
          aria-busy="true"
          role="status"
          className="space-y-4 rounded-xl border border-border bg-card p-6 shadow-xs"
        >
          <span className="sr-only">Đang tải thông tin xác minh tên miền</span>
          <div className="h-6 w-2/3 animate-pulse rounded bg-muted" />
          <div className="h-28 animate-pulse rounded-lg bg-muted" />
          <div className="h-28 animate-pulse rounded-lg bg-muted" />
        </div>
      )}

      {mode === "recovery" && <DomainRecoveryForm onRecovered={recovered} />}

      {mode === "processed" && (
        <section
          role="status"
          className="space-y-3 rounded-xl border border-border bg-card p-5 shadow-xs sm:p-6"
        >
          <div className="flex items-center gap-2.5">
            <Info size={20} className="shrink-0 text-primary" aria-hidden="true" />
            <h2 className="font-heading text-lg font-semibold">
              Hồ sơ đã được xử lý
            </h2>
          </div>
          <p className="text-sm leading-relaxed text-muted-foreground">
            Trang xác minh chỉ dành cho hồ sơ đang chờ duyệt. Vui lòng kiểm tra
            thông báo xét duyệt của ScamShield.
          </p>
        </section>
      )}

      {mode === "error" && (
        <section
          role="alert"
          className="space-y-4 rounded-xl border border-border bg-card p-5 shadow-xs sm:p-6"
        >
          <div className="flex items-center gap-2.5 text-destructive">
            <WarningCircle size={20} className="shrink-0" aria-hidden="true" />
            <h2 className="font-heading text-lg font-semibold">
              Chưa tải được thông tin xác minh
            </h2>
          </div>
          <p className="text-sm text-destructive">{error}</p>
          <Button type="button" onClick={() => void load()} disabled={busy}>
            {busy ? (
              <>
                <CircleNotch className="animate-spin" aria-hidden="true" />
                Đang tải…
              </>
            ) : (
              "Thử lại"
            )}
          </Button>
        </section>
      )}

      {mode === "ready" && data && (
        <section
          aria-labelledby="dns-record-title"
          className="overflow-hidden rounded-xl border border-border bg-card shadow-xs"
        >
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border bg-muted/20 px-5 py-4 sm:px-6">
            <h2
              id="dns-record-title"
              className="font-heading text-lg font-bold tracking-tight break-all text-foreground"
            >
              {data.domain}
            </h2>
            {data.status === "VERIFIED" ? (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/25 bg-emerald-500/10 px-3 py-1 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                <CheckCircle size={14} weight="fill" aria-hidden="true" />
                Đã xác minh DNS
              </span>
            ) : data.status === "EXPIRED" ? (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-500/30 bg-amber-500/10 px-3 py-1 text-xs font-semibold text-amber-700 dark:text-amber-300">
                <WarningCircle size={14} weight="fill" aria-hidden="true" />
                Mã đã hết hạn
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-background px-3 py-1 text-xs font-medium text-foreground">
                <span
                  className="size-1.5 rounded-full bg-amber-500"
                  aria-hidden="true"
                />
                Chờ xác minh DNS
              </span>
            )}
          </div>

          <div className="space-y-5 p-5 sm:p-6">
            {data.status === "VERIFIED" ? (
              <DomainVerificationSuccess verification={data} />
            ) : (
              <>
                <ol className="space-y-2.5 rounded-lg border border-border/70 bg-muted/25 p-4 text-sm text-muted-foreground">
                  {DNS_STEPS.map((step, index) => (
                    <li key={step} className="flex items-start gap-3">
                      <span className="mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full bg-primary/10 text-xs font-semibold text-primary">
                        {index + 1}
                      </span>
                      <span className="leading-relaxed">{step}</span>
                    </li>
                  ))}
                </ol>

                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2 text-sm">
                    <span className="font-medium text-muted-foreground">
                      Thông tin bản ghi DNS
                    </span>
                    <div className="flex items-center gap-2">
                      <span className="text-xs text-muted-foreground">
                        Loại bản ghi:
                      </span>
                      <span className="rounded-md border border-border bg-muted/50 px-2 py-0.5 font-mono text-xs font-bold text-foreground">
                        TXT
                      </span>
                    </div>
                  </div>

                  <dl className="space-y-3">
                    <DnsRecord label="Host / Name" value={data.recordHost} />
                    <DnsRecord
                      label="Giá trị / Content"
                      value={data.recordValue ?? ""}
                    />
                  </dl>
                </div>

                <div className="space-y-2 border-t border-border/70 pt-4 text-xs leading-relaxed text-muted-foreground">
                  <p className="flex items-start gap-2">
                    <Info
                      size={15}
                      className="mt-0.5 shrink-0"
                      aria-hidden="true"
                    />
                    <span>
                      Tên đầy đủ:{" "}
                      <code className="rounded bg-muted px-1.5 py-0.5 font-mono text-[11px] break-all text-foreground">
                        {data.recordName}
                      </code>
                      . Nếu nhà cung cấp tự thêm tên miền, chỉ nhập Host ở trên.
                      TTL có thể để mặc định.
                    </span>
                  </p>
                  <p className="flex items-start gap-2">
                    <Clock
                      size={15}
                      className="mt-0.5 shrink-0"
                      aria-hidden="true"
                    />
                    <span>
                      Mã hết hạn:{" "}
                      <span className="font-medium text-foreground">
                        {domainVerificationTime(data.expiresAt)}
                      </span>{" "}
                      (giờ Việt Nam). Đóng tab hoặc tải lại trang sẽ giữ mã còn
                      hạn.
                    </span>
                  </p>
                </div>

                {data.status === "EXPIRED" ? (
                  <div className="space-y-3 rounded-lg border border-amber-500/30 bg-amber-500/10 p-4">
                    <p className="text-sm text-amber-800 dark:text-amber-200">
                      Mã đã hết hạn. Lấy mã mới rồi cập nhật giá trị TXT trong
                      DNS.
                    </p>
                    <Button
                      type="button"
                      disabled={busy}
                      onClick={() => void perform("renew")}
                    >
                      {busy ? (
                        <>
                          <CircleNotch
                            className="animate-spin"
                            aria-hidden="true"
                          />
                          Đang cấp mã…
                        </>
                      ) : (
                        <>
                          <ArrowCounterClockwise aria-hidden="true" />
                          Lấy mã DNS mới
                        </>
                      )}
                    </Button>
                  </div>
                ) : (
                  <div className="flex flex-wrap items-center gap-3 pt-1">
                    <Button
                      type="button"
                      size="lg"
                      disabled={busy}
                      onClick={() => void perform("check")}
                      className="w-full sm:w-auto"
                    >
                      {busy ? (
                        <>
                          <CircleNotch
                            className="animate-spin"
                            aria-hidden="true"
                          />
                          Đang kiểm tra DNS…
                        </>
                      ) : (
                        "Xác thực"
                      )}
                    </Button>
                  </div>
                )}
              </>
            )}

            {message && (
              <p
                role="status"
                className="flex items-start gap-2 rounded-lg border border-emerald-500/25 bg-emerald-500/10 px-3.5 py-2.5 text-sm text-emerald-800 dark:text-emerald-300"
              >
                <CheckCircle
                  size={16}
                  weight="fill"
                  className="mt-0.5 shrink-0"
                  aria-hidden="true"
                />
                <span>{message}</span>
              </p>
            )}
            {error && (
              <p
                role="alert"
                className="flex items-start gap-2 rounded-lg border border-destructive/30 bg-destructive/10 px-3.5 py-2.5 text-sm text-destructive"
              >
                <WarningCircle
                  size={16}
                  weight="fill"
                  className="mt-0.5 shrink-0"
                  aria-hidden="true"
                />
                <span>{error}</span>
              </p>
            )}
          </div>
        </section>
      )}

      <nav
        aria-label="Điều hướng nhanh"
        className="mt-6 flex flex-wrap items-center gap-5 text-sm"
      >
        <Link
          href="/guest"
          className="inline-flex items-center gap-1.5 rounded-sm font-medium text-primary underline underline-offset-4 transition-colors hover:text-primary/80 focus-visible:outline-2 focus-visible:outline-ring"
        >
          <ArrowLeft size={14} aria-hidden="true" />
          Về trang chủ
        </Link>
        <Link
          href="/register"
          className="rounded-sm text-muted-foreground underline underline-offset-4 transition-colors hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
        >
          Trang đăng ký
        </Link>
      </nav>
    </div>
  )
}
