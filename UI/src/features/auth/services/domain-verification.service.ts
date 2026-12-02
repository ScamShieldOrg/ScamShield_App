import axios from "axios"
import { publicApi } from "@/lib/api/instance"

export interface DomainVerification {
  domain: string
  status: "PENDING" | "VERIFIED" | "EXPIRED"
  recordName: string
  recordHost: string
  recordValue: string | null
  expiresAt: string
  verifiedAt: string | null
  reviewDueAt: string | null
  lastCheckedAt: string | null
  lastCheckResult: string | null
  csrfToken: string | null
  safeBrowsing: {
    status:
      | "NOT_CHECKED"
      | "QUEUED"
      | "RUNNING"
      | "NO_MATCH"
      | "MATCH"
      | "UNAVAILABLE"
    source: string
    checkedUrls: string[]
    threatTypes: string[]
    checkedAt: string | null
  }
}

export class DomainVerificationError extends Error {
  constructor(
    message: string,
    public readonly status?: number
  ) {
    super(message)
  }
}

const base = "/partners/domain-verification"
const headers = (csrf?: string | null) => ({
  "X-Requested-With": "ScamShield",
  ...(csrf ? { "X-Domain-CSRF": csrf } : {}),
})

async function request<T>(
  operation: Promise<{ data: { isSuccess: boolean; message: string; data: T } }>
): Promise<T> {
  try {
    const { data } = await operation
    if (!data.isSuccess)
      throw new DomainVerificationError(
        data.message || "Không thể xác minh tên miền."
      )
    return data.data
  } catch (error) {
    if (error instanceof DomainVerificationError) throw error
    if (axios.isAxiosError(error)) {
      const message = error.response?.data?.message
      throw new DomainVerificationError(
        typeof message === "string"
          ? message
          : "Không thể kết nối máy chủ. Vui lòng thử lại.",
        error.response?.status
      )
    }
    throw error
  }
}

async function verification(
  operation: Promise<{
    data: { isSuccess: boolean; message: string; data: DomainVerification }
  }>
): Promise<DomainVerification> {
  const data = await request<DomainVerification>(operation)
  if (
    !data ||
    typeof data.domain !== "string" ||
    !["PENDING", "VERIFIED", "EXPIRED"].includes(data.status) ||
    typeof data.recordName !== "string" ||
    typeof data.recordHost !== "string" ||
    typeof data.recordValue !== "string" ||
    typeof data.csrfToken !== "string" ||
    typeof data.expiresAt !== "string" ||
    !data.safeBrowsing ||
    !Array.isArray(data.safeBrowsing.checkedUrls) ||
    !Array.isArray(data.safeBrowsing.threatTypes)
  ) {
    throw new DomainVerificationError(
      "Dữ liệu xác minh không hợp lệ; vui lòng tải lại trang."
    )
  }
  return data
}

export const domainVerificationService = {
  current: () => verification(publicApi.get(base)),
  renew: (csrf: string | null) =>
    verification(
      publicApi.post(`${base}/challenge`, {}, { headers: headers(csrf) })
    ),
  check: (csrf: string | null) =>
    verification(
      publicApi.post(`${base}/check`, {}, { headers: headers(csrf) })
    ),
  requestOtp: (taxCode: string, phoneNumber: string, recaptchaToken: string) =>
    request<void>(
      publicApi.post(
        `${base}/recovery/request-otp`,
        { taxCode, phoneNumber, recaptchaToken },
        { headers: headers() }
      )
    ),
  recover: (taxCode: string, phoneNumber: string, otp: string) =>
    verification(
      publicApi.post(
        `${base}/recovery/verify-otp`,
        { taxCode, phoneNumber, otp },
        { headers: headers() }
      )
    ),
}

export function domainVerificationTime(value: string | null): string {
  if (!value) return "—"
  const date = new Date(
    /(?:Z|[+-]\d{2}:\d{2})$/.test(value) ? value : `${value}+07:00`
  )
  return Number.isNaN(date.getTime())
    ? "—"
    : new Intl.DateTimeFormat("vi-VN", {
        dateStyle: "short",
        timeStyle: "short",
        timeZone: "Asia/Ho_Chi_Minh",
      }).format(date)
}
