"use client"

import { useEffect, useState, type FormEvent } from "react"
import { Button } from "@/components/ui/button"
import { getRecaptchaToken } from "@/lib/firebase/recaptcha"
import {
  domainVerificationService,
  type DomainVerification,
} from "@/features/auth/services/domain-verification.service"

const inputStyle =
  "mt-1 w-full rounded-lg border border-input bg-background px-3 py-2.5 text-sm outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/50 disabled:opacity-60"

export function DomainRecoveryForm({
  onRecovered,
}: {
  onRecovered: (data: DomainVerification) => void
}) {
  const [taxCode, setTaxCode] = useState("")
  const [phone, setPhone] = useState("")
  const [otp, setOtp] = useState("")
  const [sent, setSent] = useState(false)
  const [busy, setBusy] = useState(false)
  const [cooldown, setCooldown] = useState(0)
  const [error, setError] = useState("")
  const [message, setMessage] = useState("")

  useEffect(() => {
    if (!cooldown) return
    const timer = window.setTimeout(() => setCooldown(cooldown - 1), 1000)
    return () => window.clearTimeout(timer)
  }, [cooldown])

  async function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy || cooldown) return
    setBusy(true)
    setError("")
    setMessage("")
    try {
      const captcha = await getRecaptchaToken("domain-recovery-recaptcha")
      await domainVerificationService.requestOtp(
        taxCode.replace(/-/g, "").trim(),
        phone.trim(),
        captcha
      )
      setSent(true)
      setCooldown(60)
      setMessage(
        "Nếu thông tin khớp hồ sơ chờ duyệt, OTP sẽ được gửi đến số điện thoại đã đăng ký."
      )
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Không thể gửi OTP.")
    } finally {
      setBusy(false)
    }
  }

  async function verify(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return
    setBusy(true)
    setError("")
    try {
      onRecovered(
        await domainVerificationService.recover(
          taxCode.replace(/-/g, "").trim(),
          phone.trim(),
          otp
        )
      )
    } catch (reason) {
      setError(
        reason instanceof Error
          ? reason.message
          : "Không thể khôi phục quyền truy cập."
      )
    } finally {
      setBusy(false)
    }
  }

  return (
    <section
      aria-labelledby="domain-recovery-title"
      className="space-y-5 rounded-xl border border-border bg-card p-5 sm:p-6"
    >
      <div>
        <h2
          id="domain-recovery-title"
          className="font-heading text-lg font-semibold"
        >
          Khôi phục quyền truy cập
        </h2>
        <p className="mt-2 text-sm text-muted-foreground">
          Xác thực số điện thoại đã đăng ký để tiếp tục hồ sơ doanh nghiệp đang
          chờ duyệt. Mã DNS còn hạn sẽ được giữ nguyên.
        </p>
      </div>
      <form onSubmit={send} className="space-y-4" aria-busy={busy}>
        <div>
          <label htmlFor="domain-tax-code" className="text-sm font-medium">
            Mã số thuế
          </label>
          <input
            id="domain-tax-code"
            autoComplete="off"
            inputMode="numeric"
            required
            pattern="[0-9]{10}(-?[0-9]{3})?"
            maxLength={14}
            className={inputStyle}
            value={taxCode}
            disabled={busy}
            onChange={(e) => {
              setTaxCode(e.target.value)
              setSent(false)
              setOtp("")
            }}
          />
        </div>
        <div>
          <label htmlFor="domain-phone" className="text-sm font-medium">
            Số điện thoại đã đăng ký
          </label>
          <input
            id="domain-phone"
            type="tel"
            autoComplete="tel"
            required
            maxLength={30}
            className={inputStyle}
            value={phone}
            disabled={busy}
            onChange={(e) => {
              setPhone(e.target.value)
              setSent(false)
              setOtp("")
            }}
          />
        </div>
        <div
          id="domain-recovery-recaptcha"
          className="max-w-full overflow-x-auto"
        />
        <Button
          type="submit"
          variant="outline"
          disabled={busy || cooldown > 0}
          className="w-full sm:w-auto"
        >
          {busy
            ? "Đang xử lý…"
            : cooldown
              ? `Gửi lại sau ${cooldown}s`
              : sent
                ? "Gửi lại OTP"
                : "Gửi mã OTP"}
        </Button>
      </form>
      {sent && (
        <form onSubmit={verify} className="space-y-3">
          <div>
            <label htmlFor="domain-otp" className="text-sm font-medium">
              Mã OTP gồm 6 chữ số
            </label>
            <input
              id="domain-otp"
              inputMode="numeric"
              autoComplete="one-time-code"
              pattern="[0-9]{6}"
              maxLength={6}
              required
              className={inputStyle}
              value={otp}
              disabled={busy}
              onChange={(e) => setOtp(e.target.value.replace(/\D/g, ""))}
            />
          </div>
          <Button
            type="submit"
            disabled={busy || otp.length !== 6}
            className="w-full sm:w-auto"
          >
            {busy ? "Đang xác thực…" : "Xác thực OTP và tiếp tục"}
          </Button>
        </form>
      )}
      {message && (
        <p role="status" className="text-sm text-muted-foreground">
          {message}
        </p>
      )}
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
    </section>
  )
}
