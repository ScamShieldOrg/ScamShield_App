import assert from "node:assert/strict"
import fs from "node:fs"
import vm from "node:vm"
import test from "node:test"
import ts from "typescript"

const rawSource = fs.readFileSync(
  new URL(
    "../src/components/features/check/scam-input-helpers.ts",
    import.meta.url
  ),
  "utf8"
)

const transpiled = ts.transpileModule(rawSource, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, esModuleInterop: true },
}).outputText

const moduleExports = {}
vm.compileFunction(transpiled, ["exports", "module", "require"])(
  moduleExports,
  { exports: moduleExports },
  () => ({})
)

const { buildAnnotatedSegments } = moduleExports

test("buildAnnotatedSegments maps Tier-2 danger and warning highlights on DANGEROUS and UNKNOWN messages", () => {
  const raw =
    "Vietcombank thong bao: gui ma OTP 123456 va chuyen 5.000.000d trong 24h de tranh bi khoa tai khoan."

  const highlights = [
    {
      phrase: "ma otp 123456",
      category: "credential",
      severity: "danger",
      reason: "Yeu cau cung cap ma OTP la dau hieu chiem doat tai khoan.",
    },
    {
      phrase: "chuyen 5.000.000d",
      category: "financial",
      severity: "danger",
      reason: "Yeu cau chuyen tien truc tiep qua tin nhan.",
    },
    {
      phrase: "Vietcombank",
      category: "impersonation",
      severity: "warning",
      reason: "Nghi van mao danh thuong hieu ngan hang.",
    },
    {
      phrase: "trong 24h",
      category: "urgency",
      severity: "warning",
      reason: "Thuc ep thoi gian ngan de gay hoang loan.",
    },
  ]

  const dangerousSegments = buildAnnotatedSegments(
    raw,
    undefined,
    "DANGEROUS",
    highlights
  )
  assert.equal(
    dangerousSegments.map((s) => s.text).join(""),
    raw
  )

  const highlighted = dangerousSegments.filter((s) => s.kind !== "plain")
  assert.deepEqual(
    highlighted.map((s) => ({
      text: s.text,
      kind: s.kind,
      label: s.label,
      reason: s.reason,
    })),
    [
      {
        text: "Vietcombank",
        kind: "tier2_warning",
        label: "Dấu hiệu mạo danh",
        reason: "Nghi van mao danh thuong hieu ngan hang.",
      },
      {
        text: "ma OTP 123456",
        kind: "tier2_danger",
        label: "Thông tin bảo mật / OTP",
        reason: "Yeu cau cung cap ma OTP la dau hieu chiem doat tai khoan.",
      },
      {
        text: "chuyen 5.000.000d",
        kind: "tier2_danger",
        label: "Yêu cầu tài chính",
        reason: "Yeu cau chuyen tien truc tiep qua tin nhan.",
      },
      {
        text: "trong 24h",
        kind: "tier2_warning",
        label: "Tạo áp lực thời gian",
        reason: "Thuc ep thoi gian ngan de gay hoang loan.",
      },
    ]
  )

  const unknownSegments = buildAnnotatedSegments(
    "Vui long lien he Zalo CSKH hoac lam theo huong dan.",
    undefined,
    "UNKNOWN",
    [
      {
        phrase: "Zalo CSKH",
        category: "link_or_contact",
        severity: "warning",
        reason: "Kenh lien he ngoai he thong can xac minh.",
      },
      {
        phrase: "lam theo huong dan",
        category: "manipulation",
        severity: "danger",
        reason: "",
      },
    ]
  )
  const unknownHighlighted = unknownSegments.filter((s) => s.kind !== "plain")
  assert.equal(unknownHighlighted.length, 2)
  assert.equal(unknownHighlighted[0].kind, "tier2_warning")
  assert.equal(unknownHighlighted[0].label, "Liên kết / Kênh liên hệ")
  assert.equal(unknownHighlighted[1].kind, "tier2_danger")
  assert.equal(unknownHighlighted[1].label, "Từ khóa nhạy cảm")
  assert.ok(unknownHighlighted[1].reason.length > 0)
})

test("buildAnnotatedSegments enforces tier2_info security reminder style on SAFE verdicts", () => {
  const raw =
    "Ma OTP giao dich cua ban la 884210. Khong chia se ma nay va kiem tra bien lai chuyen khoan."

  const segments = buildAnnotatedSegments(raw, undefined, "SAFE", [
    {
      phrase: "Ma OTP",
      category: "credential",
      severity: "danger",
      reason: "Khong doc ma OTP cho bat ky ai ke ca nhan vien ngan hang.",
    },
    {
      phrase: "chuyen khoan",
      category: "manipulation",
      severity: "warning",
      reason: "Kiem tra dung ten nguoi nhan truoc khi xac nhan.",
    },
  ])

  assert.equal(
    segments.map((s) => s.text).join(""),
    raw
  )

  const highlighted = segments.filter((s) => s.kind !== "plain")
  assert.deepEqual(
    highlighted.map((s) => ({
      text: s.text,
      kind: s.kind,
      label: s.label,
      reason: s.reason,
    })),
    [
      {
        text: "Ma OTP",
        kind: "tier2_info",
        label: "Lưu ý bảo mật · Thông tin bảo mật / OTP",
        reason: "Khong doc ma OTP cho bat ky ai ke ca nhan vien ngan hang.",
      },
      {
        text: "chuyen khoan",
        kind: "tier2_info",
        label: "Lưu ý bảo mật",
        reason: "Kiem tra dung ten nguoi nhan truoc khi xac nhan.",
      },
    ]
  )
})

test("buildAnnotatedSegments maps explicit info severity to tier2_info even on non-SAFE verdicts", () => {
  const raw = "Luu y kiem tra ten mien chinh thuc cua ngan hang."
  const segments = buildAnnotatedSegments(raw, undefined, "SUSPICIOUS", [
    {
      phrase: "ten mien chinh thuc",
      category: "link_or_contact",
      severity: "info",
      reason: "Luon doi chieu ten mien truoc khi dang nhap.",
    },
  ])

  const highlighted = segments.filter((s) => s.kind !== "plain")
  assert.equal(highlighted.length, 1)
  assert.equal(highlighted[0].kind, "tier2_info")
  assert.equal(highlighted[0].label, "Lưu ý bảo mật · Liên kết / Kênh liên hệ")
})

test("buildAnnotatedSegments resolves overlapping spans strictly by priority", () => {
  const raw =
    "Truy cap https://vcb-xacthuc.xyz hoac goi 0912 345 678 trong 24h de xac minh tai khoan."

  const segments = buildAnnotatedSegments(
    raw,
    {
      url_analysis: {
        detected_urls: ["https://vcb-xacthuc.xyz"],
        is_in_official_whitelist: false,
        domain_reputation: "MALICIOUS_SIMILARITY",
      },
      phone_analysis: {
        detected_phones: ["0912345678"],
        is_official_hotline: false,
        phone_type: "PERSONAL_MOBILE",
      },
      urgency_indicators: {
        matched_keywords: ["trong 24h"],
        urgency_score: 0.9,
      },
      visobert_token_attribution: [
        { token: "xac minh tai khoan", weight: 0.72 },
      ],
    },
    "DANGEROUS",
    [
      {
        phrase: "https://vcb-xacthuc.xyz",
        category: "link_or_contact",
        severity: "danger",
        reason: "Link gia mao ngan hang.",
      },
      {
        phrase: "0912 345 678",
        category: "link_or_contact",
        severity: "danger",
        reason: "So ca nhan mao danh.",
      },
      {
        phrase: "trong 24h",
        category: "urgency",
        severity: "warning",
        reason: "Hoi dong AI xac dinh cum tu ep thoi gian.",
      },
      {
        phrase: "xac minh tai khoan",
        category: "credential",
        severity: "danger",
        reason: "Cau moi chiem doat thong tin dang nhap.",
      },
    ]
  )

  assert.equal(
    segments.map((s) => s.text).join(""),
    raw
  )

  const highlighted = segments.filter((s) => s.kind !== "plain")
  assert.deepEqual(
    highlighted.map((s) => ({ text: s.text, kind: s.kind })),
    [
      { text: "https://vcb-xacthuc.xyz", kind: "url_danger" },
      { text: "0912 345 678", kind: "phone_personal" },
      { text: "trong 24h", kind: "tier2_warning" },
      { text: "xac minh tai khoan", kind: "tier2_danger" },
    ]
  )
  assert.equal(
    highlighted[2].reason,
    "Hoi dong AI xac dinh cum tu ep thoi gian."
  )
})

test("buildAnnotatedSegments returns a single plain segment for benign message with empty highlights", () => {
  const raw = "Chieu nay 5h di uong ca phe nhe ban oi."
  const segments = buildAnnotatedSegments(raw, undefined, "SAFE", [])

  assert.deepEqual(segments, [{ id: "plain-0", text: raw, kind: "plain" }])
  assert.deepEqual(buildAnnotatedSegments("", undefined, "SAFE", []), [])
})

test("buildAnnotatedSegments safely ignores redacted placeholders and single-character phrases", () => {
  const raw =
    "Lien he [PHONE_REDACTED] hoac [...] qua a de duoc ho tro [OTP_REDACTED]."

  const segments = buildAnnotatedSegments(raw, undefined, "DANGEROUS", [
    {
      phrase: "[PHONE_REDACTED]",
      category: "link_or_contact",
      severity: "danger",
      reason: "Should be ignored",
    },
    {
      phrase: "[OTP_REDACTED]",
      category: "credential",
      severity: "danger",
      reason: "Should be ignored",
    },
    {
      phrase: "[...]",
      category: "manipulation",
      severity: "warning",
      reason: "Should be ignored",
    },
    {
      phrase: "a",
      category: "manipulation",
      severity: "warning",
      reason: "Too short",
    },
    {
      phrase: "   ",
      category: "manipulation",
      severity: "warning",
      reason: "Whitespace only",
    },
  ])

  assert.deepEqual(segments, [{ id: "plain-0", text: raw, kind: "plain" }])
})

test("buildAnnotatedSegments guards against non-array sensitiveHighlights payloads", () => {
  const raw = "Vui long nhap ma OTP de xac minh."
  for (const malformed of [{ phrase: "ma OTP" }, "ma OTP", 42, true]) {
    const segments = buildAnnotatedSegments(raw, undefined, "DANGEROUS", malformed)
    assert.deepEqual(segments, [{ id: "plain-0", text: raw, kind: "plain" }])
  }
})

test("buildAnnotatedSegments guards against malformed highlight entries and non-string fields", () => {
  const raw = "Yeu cau chuyen khoan va gui ma OTP ngay."
  const segments = buildAnnotatedSegments(raw, undefined, "DANGEROUS", [
    null,
    undefined,
    "not-an-object",
    123,
    { phrase: 999, severity: "danger", category: "financial", reason: "Numeric phrase" },
    {
      phrase: "chuyen khoan",
      severity: 5,
      category: { nested: true },
      reason: ["not", "a", "string"],
    },
    {
      phrase: "ma OTP",
      severity: "danger",
      category: "credential",
      reason: "Khong chia se ma OTP.",
    },
  ])

  assert.equal(segments.map((s) => s.text).join(""), raw)
  const highlighted = segments.filter((s) => s.kind !== "plain")
  assert.deepEqual(
    highlighted.map((s) => ({ text: s.text, kind: s.kind })),
    [
      { text: "chuyen khoan", kind: "tier2_warning" },
      { text: "ma OTP", kind: "tier2_danger" },
    ]
  )
  assert.equal(highlighted[0].label, "Từ khóa nhạy cảm")
  assert.ok(highlighted[0].reason.length > 0)
  assert.equal(highlighted[1].reason, "Khong chia se ma OTP.")
})
