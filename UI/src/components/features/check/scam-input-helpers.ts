import type {
  CheckType,
  DeterministicFeatures,
  RiskLevel,
  SensitiveHighlight,
  SensitiveHighlightCategory,
} from "@/features/check/types/check.types"

export interface TabMeta {
  type: CheckType
  label: string
  shortLabel: string
  placeholder: string
  submitLabel: string
  loadingLabel: string
  scopeNote: string | null
  inputMode: "text" | "url" | "tel" | "numeric"
  isMultiline: boolean
  formatExample: string
}

export type ScenarioTone = "rose" | "amber" | "sky" | "indigo"

export interface QuickScenario {
  id: string
  label: string
  categoryHint: string
  preview: string
  tone: ScenarioTone
  type: CheckType
  sample: string
}

export const QUICK_SCENARIOS: readonly QuickScenario[] = [
  {
    id: "bank-sms",
    label: "SMS giả ngân hàng",
    categoryHint: "Tin nhắn SMS",
    preview:
      "Vietcombank: Tài khoản sẽ bị khóa trong 24h do chưa xác thực sinh trắc học…",
    tone: "rose",
    type: "TEXT",
    sample:
      "Vietcombank: Tai khoan cua quy khach se bi khoa trong 24h do chua xac thuc sinh trac hoc. Truy cap https://vcb-xacthuc-vn.xyz ngay de tranh bi phong toa.",
  },
  {
    id: "phishing-url",
    label: "Liên kết nhận quà lạ",
    categoryHint: "Đường dẫn URL",
    preview: "https://nhanqua-shopee-2026.xyz/claim",
    tone: "amber",
    type: "URL",
    sample: "https://nhanqua-shopee-2026.xyz/claim",
  },
  {
    id: "unknown-phone",
    label: "Số điện thoại nghi vấn",
    categoryHint: "Số điện thoại",
    preview: "0912 345 678 · Đối chiếu danh sách cảnh báo & tổng đài",
    tone: "sky",
    type: "PHONE",
    sample: "0912 345 678",
  },
  {
    id: "bank-account",
    label: "Tài khoản ngân hàng lạ",
    categoryHint: "Số tài khoản",
    preview: "1903 6281 9283 01 · Tra cứu nhanh trước khi chuyển khoản",
    tone: "indigo",
    type: "BANK_ACCOUNT",
    sample: "1903 6281 9283 01",
  },
]

export const CHECK_TAB_ORDER: readonly CheckType[] = [
  "TEXT",
  "URL",
  "PHONE",
  "BANK_ACCOUNT",
]

export const CHECK_TAB_META: Record<CheckType, TabMeta> = {
  TEXT: {
    type: "TEXT",
    label: "Tin nhắn / Văn bản",
    shortLabel: "Tin nhắn",
    placeholder:
      "Dán tin nhắn SMS, đường link, số điện thoại hoặc số tài khoản cần kiểm tra…",
    submitLabel: "Phân tích",
    loadingLabel: "Đang phân tích…",
    scopeNote: null,
    inputMode: "text",
    isMultiline: true,
    formatExample: "Nhập toàn bộ tin nhắn để AI phân tích ngữ cảnh chính xác.",
  },
  URL: {
    type: "URL",
    label: "Đường dẫn (URL)",
    shortLabel: "Đường dẫn",
    placeholder: "Dán địa chỉ website nghi vấn (ví dụ: https://vcb-xacthuc.xyz)…",
    submitLabel: "Kiểm tra liên kết",
    loadingLabel: "Đang kiểm tra…",
    scopeNote: null,
    inputMode: "url",
    isMultiline: false,
    formatExample: "Nhập địa chỉ website hợp lệ (ví dụ: https://example.com).",
  },
  PHONE: {
    type: "PHONE",
    label: "Số điện thoại",
    shortLabel: "Số điện thoại",
    placeholder: "Nhập số điện thoại hoặc tổng đài (ví dụ: 0912 345 678)…",
    submitLabel: "Tra cứu số này",
    loadingLabel: "Đang tra cứu…",
    scopeNote:
      "Đối chiếu trực tiếp trong danh sách cảnh báo và tài nguyên đã xác minh.",
    inputMode: "tel",
    isMultiline: false,
    formatExample:
      "Nhập 1 số điện thoại Việt Nam (0912 345 678, +84 912 345 678 hoặc 1800/1900).",
  },
  BANK_ACCOUNT: {
    type: "BANK_ACCOUNT",
    label: "Số tài khoản",
    shortLabel: "Số tài khoản",
    placeholder: "Nhập số tài khoản ngân hàng (6–30 chữ số)…",
    submitLabel: "Tra cứu tài khoản",
    loadingLabel: "Đang tra cứu…",
    scopeNote:
      "Chỉ tra cứu danh sách cảnh báo & danh bạ xác minh — không dùng AI phán đoán.",
    inputMode: "numeric",
    isMultiline: false,
    formatExample:
      "Nhập 6 đến 30 chữ số (có thể cách nhau bằng dấu cách, dấu chấm hoặc gạch nối).",
  },
}

const KNOWN_TLDS =
  "com|net|org|info|biz|vn|io|co|me|to|cc|tv|xyz|top|vip|shop|online|site|club|app|link|live|store|asia|tk|ml|ga|cf|gq|icu|cyou|bond|sbs|click|fun|pro|win|bet|best|life|world|today|news|space|website|tech|dev|ly|gl|gd|in|us|uk|cn|ru"

// Full URLs (scheme or www.) match case-insensitively; bare domains require a
// lowercase TLD so missing spaces after a period ("tri.Co", "khac.Do") are not
// miscounted as links.
const MESSAGE_URL_REGEX = new RegExp(
  `[Hh][Tt][Tt][Pp][Ss]?:\\/\\/[^\\s<>"']+|[Ww][Ww][Ww]\\.[^\\s<>"']+|(?<![\\w@.])(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\\.)+(?:${KNOWN_TLDS})\\b(?:\\/[^\\s<>"']*)?`,
  "g"
)

const MESSAGE_PHONE_REGEX =
  /(?<!\d)(?:(?:\+84|0)[35789](?:[\s.-]?\d){8}|(?:1800|1900)(?:[\s.-]?\d){4,6})(?!\d)/g

const STANDALONE_URL_REGEX = new RegExp(
  `^(?:https?:\\/\\/[^\\s<>"']+|www\\.[^\\s<>"']+|(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\\.)+(?:${KNOWN_TLDS})(?:\\/[^\\s<>"']*)?)$`,
  "i"
)

const STANDALONE_VN_PHONE_REGEX =
  /^(?:(?:\+84|84|0)(?:3|5|7|8|9)\d{8}|02\d{9}|1[89]00\d{4,6})$/

/**
 * Counts characters, unique URLs, and Vietnamese phone numbers in free-form message text.
 */
export function countMessageEntities(content: string): {
  chars: number
  urls: number
  phones: number
} {
  const clean = sanitizeCheckInput(content)
  const chars = clean.length
  const urls = new Set(clean.match(MESSAGE_URL_REGEX) || []).size
  const phones = (clean.match(MESSAGE_PHONE_REGEX) || []).length
  return { chars, urls, phones }
}

const INVISIBLE_FORMAT_CHARS = /[\u200B-\u200F\u202A-\u202E\u2060-\u2069\uFEFF]/g
const UNICODE_SPACES = /[\u00A0\u202F]/g
const UNICODE_DASHES = /[\u2010-\u2015\u2212]/g

/**
 * Strips invisible Unicode directional/zero-width marks and normalizes NBSP
 * and Unicode dashes commonly injected by iOS/Android copy-paste.
 */
export function sanitizeCheckInput(content: string): string {
  return content
    .replace(INVISIBLE_FORMAT_CHARS, "")
    .replace(UNICODE_SPACES, " ")
    .replace(UNICODE_DASHES, "-")
}

/**
 * Infers the most accurate CheckType directly from any pasted or typed string.
 * Used by the Omni-Composer to smoothly auto-detect URL, PHONE, BANK_ACCOUNT, or TEXT.
 */
export function inferCheckTypeFromContent(content: string): CheckType {
  const trimmed = sanitizeCheckInput(content).trim()
  if (!trimmed || /\r|\n/.test(trimmed)) return "TEXT"

  if (
    !/\s/.test(trimmed) &&
    !trimmed.includes("@") &&
    STANDALONE_URL_REGEX.test(trimmed)
  ) {
    try {
      const parsed = new URL(
        trimmed.includes("://") ? trimmed : `https://${trimmed}`
      )
      if (/^https?:$/.test(parsed.protocol) && parsed.hostname.includes(".")) {
        return "URL"
      }
    } catch {
      // Fall through
    }
  }

  if (/^[+\d\s.()-]+$/.test(trimmed)) {
    let normalizedPhone = trimmed.replace(/[\s.()-]/g, "")
    if (normalizedPhone.startsWith("+840")) {
      normalizedPhone = `0${normalizedPhone.slice(4)}`
    }
    if (STANDALONE_VN_PHONE_REGEX.test(normalizedPhone)) {
      return "PHONE"
    }

    if (/^[\d\s.-]+$/.test(trimmed)) {
      const digitsOnly = trimmed.replace(/[\s.-]/g, "")
      if (/^\d{6,30}$/.test(digitsOnly)) {
        return "BANK_ACCOUNT"
      }
    }
  }

  return "TEXT"
}

/**
 * Detects whether a single-token input pasted into the TEXT tab is actually a
 * standalone URL, Vietnamese phone number, or bank account number.
 */
export function detectSuggestedCheckType(
  content: string,
  activeTab: CheckType
): CheckType | null {
  if (activeTab !== "TEXT") return null
  const inferred = inferCheckTypeFromContent(content)
  return inferred === "TEXT" ? null : inferred
}

/**
 * Lightweight inline validation hint matching `validateScamCheck` rules so the
 * user receives immediate format guidance at the field level.
 */
export function getInlineFormatError(
  content: string,
  activeTab: CheckType
): string | null {
  const trimmed = sanitizeCheckInput(content).trim()
  if (!trimmed) return null

  if (trimmed.length > 10000) {
    return "Nội dung vượt quá giới hạn 10.000 ký tự."
  }

  if (activeTab === "BANK_ACCOUNT") {
    const cleaned = trimmed.replace(/[\s.-]/g, "")
    if (!/^[0-9]{6,30}$/.test(cleaned)) {
      return "Số tài khoản cần gồm 6 đến 30 chữ số (có thể cách bằng dấu cách, chấm hoặc gạch nối)."
    }
  }

  if (activeTab === "PHONE") {
    let phone = trimmed.replace(/[\s.()-]/g, "")
    if (phone.startsWith("+84")) phone = "0" + phone.slice(3)
    else if (phone.startsWith("84") && phone.length >= 11)
      phone = "0" + phone.slice(2)
    if (!/^(?:0\d{8,10}|1[89]00\d{4,7})$/.test(phone)) {
      return "Số điện thoại chưa đúng định dạng (ví dụ: 0912 345 678, +84 912 345 678 hoặc 1900 1234)."
    }
  }

  if (activeTab === "URL") {
    try {
      const url = new URL(
        trimmed.includes("://") ? trimmed : `https://${trimmed}`
      )
      if (
        !/^https?:$/.test(url.protocol) ||
        !url.hostname.includes(".") ||
        url.username ||
        url.password ||
        /\s/.test(trimmed)
      ) {
        throw new Error()
      }
    } catch {
      return "Đường dẫn chưa hợp lệ (ví dụ: https://example.com hoặc domain.vn)."
    }
  }

  return null
}

/**
 * Truncates long scanned content for compact context chips on the verdict card.
 */
export function summarizeCheckedContent(
  content: string | null | undefined,
  maxLength = 72
): string | null {
  if (!content) return null
  const singleLine = content.replace(/\s+/g, " ").trim()
  if (!singleLine) return null
  if (singleLine.length <= maxLength) return singleLine
  return `${singleLine.slice(0, maxLength - 1)}…`
}

export type AnnotationKind =
  | "plain"
  | "url_danger"
  | "url_safe"
  | "phone_personal"
  | "phone_hotline"
  | "urgency"
  | "token_risk"
  | "tier2_danger"
  | "tier2_warning"
  | "tier2_info"

type Tier2AnnotationKind = "tier2_danger" | "tier2_warning" | "tier2_info"

export interface AnnotatedSegment {
  id: string
  text: string
  kind: AnnotationKind
  label?: string
  reason?: string
}

interface RawMatch {
  start: number
  end: number
  priority: number
  kind: Exclude<AnnotationKind, "plain">
  label: string
  reason: string
}

const MATCH_PRIORITY = {
  url: 6,
  phone: 5,
  tier2_danger: 4,
  tier2_warning: 3,
  tier2_info: 3,
  urgency: 2,
  token_risk: 1,
} as const

const SENSITIVE_CATEGORY_LABELS: Record<SensitiveHighlightCategory, string> = {
  credential: "Thông tin bảo mật / OTP",
  financial: "Yêu cầu tài chính",
  impersonation: "Dấu hiệu mạo danh",
  link_or_contact: "Liên kết / Kênh liên hệ",
  urgency: "Tạo áp lực thời gian",
  manipulation: "Từ khóa nhạy cảm",
}

const TIER2_SEVERITY_TO_KIND: Record<string, Tier2AnnotationKind> = {
  danger: "tier2_danger",
  warning: "tier2_warning",
  info: "tier2_info",
}

const DEFAULT_TIER2_REASONS: Record<Tier2AnnotationKind, string> = {
  tier2_danger:
    "Hội đồng AI xác định cụm từ này là dấu hiệu rủi ro cao trong kịch bản lừa đảo.",
  tier2_warning:
    "Hội đồng AI lưu ý cụm từ này có dấu hiệu bất thường cần kiểm chứng thêm.",
  tier2_info:
    "Lưu ý bảo mật: luôn tự kiểm tra qua kênh chính thức và không chia sẻ mã OTP hay mật khẩu.",
}

function asTrimmedString(value: unknown): string {
  return typeof value === "string" ? value.trim() : ""
}

function resolveTier2Kind(
  severity: unknown,
  riskLevel?: RiskLevel
): Tier2AnnotationKind {
  if (riskLevel === "SAFE") return "tier2_info"
  const normalized = asTrimmedString(severity).toLowerCase()
  return TIER2_SEVERITY_TO_KIND[normalized] ?? "tier2_warning"
}

function resolveTier2Label(
  category: unknown,
  kind: Tier2AnnotationKind
): string {
  const normalized = asTrimmedString(category).toLowerCase()
  const knownLabel =
    SENSITIVE_CATEGORY_LABELS[normalized as SensitiveHighlightCategory]
  if (kind === "tier2_info") {
    if (!knownLabel || normalized === "manipulation") {
      return "Lưu ý bảo mật"
    }
    return `Lưu ý bảo mật · ${knownLabel}`
  }
  return knownLabel ?? SENSITIVE_CATEGORY_LABELS.manipulation
}

function isSkippedHighlightPhrase(phrase: string): boolean {
  return (
    phrase.length < 2 ||
    phrase.toUpperCase().includes("REDACTED") ||
    phrase.includes("[...]")
  )
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
}

export function buildAnnotatedSegments(
  rawText: string,
  features?: DeterministicFeatures,
  riskLevel?: RiskLevel,
  sensitiveHighlights?: SensitiveHighlight[]
): AnnotatedSegment[] {
  if (!rawText) return []
  const candidates: RawMatch[] = []

  const addMatches = (
    pattern: RegExp,
    priority: number,
    kind: Exclude<AnnotationKind, "plain">,
    label: string,
    reason: string
  ) => {
    let m: RegExpExecArray | null
    while ((m = pattern.exec(rawText)) !== null) {
      if (m[0].length === 0) break
      candidates.push({
        start: m.index,
        end: m.index + m[0].length,
        priority,
        kind,
        label,
        reason,
      })
    }
  }

  const urls = features?.url_analysis?.detected_urls ?? []
  const isOfficialUrl = Boolean(features?.url_analysis?.is_in_official_whitelist)
  for (const url of urls) {
    const clean = url.trim()
    if (!clean) continue
    addMatches(
      new RegExp(escapeRegExp(clean), "gi"),
      MATCH_PRIORITY.url,
      isOfficialUrl ? "url_safe" : "url_danger",
      isOfficialUrl ? "Tên miền chính thống" : "Liên kết chưa chứng thực",
      isOfficialUrl
        ? "Tên miền thuộc danh bạ tổ chức / ngân hàng chính thức đã xác minh."
        : "Đường dẫn nằm ngoài danh bạ chính thức — kẻ gian thường dùng tên miền na ná ngân hàng để đánh cắp mật khẩu & OTP."
    )
  }

  const phones = features?.phone_analysis?.detected_phones ?? []
  const isOfficialHotline = Boolean(features?.phone_analysis?.is_official_hotline)
  for (const phone of phones) {
    const digits = phone.replace(/\D/g, "")
    if (digits.length < 7) continue
    const flexiblePattern = digits.split("").join("[\\s.\\-()]*")
    const prefix = phone.trim().startsWith("+") ? "\\+?" : ""
    addMatches(
      new RegExp(`${prefix}${flexiblePattern}`, "g"),
      MATCH_PRIORITY.phone,
      isOfficialHotline ? "phone_hotline" : "phone_personal",
      isOfficialHotline ? "Đầu số tổng đài" : "Đầu số cá nhân",
      isOfficialHotline
        ? "Đầu số 1800/1900 dạng tổng đài chăm sóc khách hàng."
        : "Số di động cá nhân, không phải đầu số tổng đài chính danh của ngân hàng hay cơ quan nhà nước."
    )
  }

  if (Array.isArray(sensitiveHighlights)) {
    for (const item of sensitiveHighlights) {
      if (!item || typeof item !== "object") continue
      const clean = asTrimmedString((item as { phrase?: unknown }).phrase)
      if (isSkippedHighlightPhrase(clean)) continue
      const kind = resolveTier2Kind(
        (item as { severity?: unknown }).severity,
        riskLevel
      )
      const label = resolveTier2Label(
        (item as { category?: unknown }).category,
        kind
      )
      const reason =
        asTrimmedString((item as { reason?: unknown }).reason) ||
        DEFAULT_TIER2_REASONS[kind]
      addMatches(
        new RegExp(escapeRegExp(clean), "gi"),
        MATCH_PRIORITY[kind],
        kind,
        label,
        reason
      )
    }
  }

  const urgencyKeywords = features?.urgency_indicators?.matched_keywords ?? []
  for (const kw of urgencyKeywords) {
    const clean = kw.trim()
    if (clean.length < 2) continue
    addMatches(
      new RegExp(escapeRegExp(clean), "gi"),
      MATCH_PRIORITY.urgency,
      "urgency",
      "Tạo áp lực thời gian",
      "Cụm từ gây hoảng loạn hoặc thúc ép hành động gấp nhằm khiến người nhận không kịp kiểm chứng."
    )
  }

  if (riskLevel && riskLevel !== "SAFE") {
    const tokens = (features?.visobert_token_attribution ?? []).filter(
      (item) => (item.weight ?? 0) >= 0.35 && item.token.trim().length >= 2
    )
    for (const item of tokens) {
      addMatches(
        new RegExp(escapeRegExp(item.token.trim()), "gi"),
        MATCH_PRIORITY.token_risk,
        "token_risk",
        "Từ khóa rủi ro cao",
        `AI đánh giá cụm từ này đóng góp mạnh (+${item.weight.toFixed(2)}) vào dấu hiệu kịch bản lừa đảo.`
      )
    }
  }

  if (candidates.length === 0) {
    return [{ id: "plain-0", text: rawText, kind: "plain" }]
  }

  // Sort by highest priority first, then longest span, then earliest position
  candidates.sort((a, b) => {
    if (b.priority !== a.priority) return b.priority - a.priority
    if (b.end - b.start !== a.end - a.start) return b.end - b.start - (a.end - a.start)
    return a.start - b.start
  })

  // Greedily pick non-overlapping spans
  const accepted: RawMatch[] = []
  for (const cand of candidates) {
    const overlaps = accepted.some(
      (existing) => cand.start < existing.end && cand.end > existing.start
    )
    if (!overlaps) accepted.push(cand)
  }
  accepted.sort((a, b) => a.start - b.start)

  const segments: AnnotatedSegment[] = []
  let cursor = 0
  accepted.forEach((match, idx) => {
    if (match.start > cursor) {
      segments.push({
        id: `plain-${cursor}`,
        text: rawText.slice(cursor, match.start),
        kind: "plain",
      })
    }
    segments.push({
      id: `hl-${idx}-${match.start}`,
      text: rawText.slice(match.start, match.end),
      kind: match.kind,
      label: match.label,
      reason: match.reason,
    })
    cursor = match.end
  })

  if (cursor < rawText.length) {
    segments.push({
      id: `plain-${cursor}`,
      text: rawText.slice(cursor),
      kind: "plain",
    })
  }

  return segments
}
