export type Parameters = {
  low: string
  high: string
  routing: string
  temperature: string
}
export type Metrics = {
  precision: number
  recall: number
  f1: number
  fpr: number
  unknown: number
  escalation: number
}
export type Evaluation = {
  id: string
  dataset: string
  model: string
  config: string
  fingerprint: string
  at: string
  baseline: Metrics
  candidate: Metrics
  passed: boolean
}
export type ConfigVersion = {
  id: string
  model: string
  params: Parameters
  reason: string
  createdBy: string
  approval?: { by: string; at: string; note: string }
  evaluation?: Evaluation
}
export type AuditEntry = {
  id: string
  at: string
  actor: string
  action: string
  config: string
  detail: string
}
export const MOCK_ADMIN = "Nguyễn Minh Anh · Administrator"
export const MODEL = "visobert-scam-v1.4.2"
export const DATASETS = [
  {
    id: "sms-heldout-v2.1",
    samples: 600,
    checksum: "sha256:6d50eeb1…98c24a70",
  },
  {
    id: "sms-heldout-v2.0",
    samples: 600,
    checksum: "sha256:4f62a190…3b21e6c8",
  },
]
export const INITIAL_PARAMETERS: Parameters = {
  low: "0.35",
  high: "0.85",
  routing: "0.90",
  temperature: "1.4015",
}
export const BASELINE: Metrics = {
  precision: 90.7,
  recall: 93,
  f1: 91.8,
  fpr: 3.6,
  unknown: 8.2,
  escalation: 12.5,
}
export const PASS_METRICS: Metrics = {
  precision: 92.1,
  recall: 94,
  f1: 93,
  fpr: 2.8,
  unknown: 9.1,
  escalation: 13.2,
}
export const FAIL_METRICS: Metrics = {
  precision: 86.4,
  recall: 88,
  f1: 87.2,
  fpr: 6.1,
  unknown: 7.4,
  escalation: 10.8,
}
export function fingerprint(config: ConfigVersion, dataset: string) {
  return JSON.stringify([config.id, config.model, config.params, dataset])
}
export function parameterError(params: Parameters): string | null {
  const values = [params.low, params.high, params.routing, params.temperature]
  if (values.some((value) => !value.trim() || !Number.isFinite(Number(value))))
    return "Nhập đầy đủ các giá trị số hợp lệ."
  const { low, high, routing, temperature } = Object.fromEntries(
    Object.entries(params).map(([key, value]) => [key, Number(value)])
  )
  if (low < 0 || high > 1 || low >= high)
    return "Ngưỡng phải thỏa mãn 0 ≤ ngưỡng thấp < ngưỡng cao ≤ 1."
  if (routing < 0.5 || routing > 1)
    return "Ngưỡng chuyển tầng phải nằm trong khoảng 0.50–1.00."
  if (temperature <= 0 || temperature > 10)
    return "Nhiệt độ hiệu chỉnh phải lớn hơn 0 và không quá 10."
  return null
}
export function passesPolicy(metrics: Metrics) {
  return metrics.recall >= 93 && metrics.fpr <= 4 && metrics.f1 >= 91
}
export const INITIAL_VERSION: ConfigVersion = {
  id: "CFG-014",
  model: MODEL,
  params: INITIAL_PARAMETERS,
  reason: "Hiệu chỉnh ngưỡng phân loại cho bộ tin nhắn tiếng Việt.",
  createdBy: "Trần Hoàng Nam · Administrator",
  approval: {
    by: MOCK_ADMIN,
    at: "03/12/2026 15:30",
    note: "Đạt tiêu chí đánh giá; phê duyệt cấu hình.",
  },
}
INITIAL_VERSION.evaluation = {
  id: "VAL-014",
  dataset: DATASETS[0].id,
  model: MODEL,
  config: INITIAL_VERSION.id,
  fingerprint: fingerprint(INITIAL_VERSION, DATASETS[0].id),
  at: "03/12/2026 15:10",
  baseline: BASELINE,
  candidate: BASELINE,
  passed: true,
}
export const INITIAL_AUDIT: AuditEntry[] = [
  {
    id: "AUD-003",
    at: "03/12/2026 15:35",
    actor: MOCK_ADMIN,
    action: "Kích hoạt",
    config: "CFG-014",
    detail: "Áp dụng CFG-014 sau khi phê duyệt và freeze.",
  },
  {
    id: "AUD-002",
    at: "03/12/2026 15:30",
    actor: MOCK_ADMIN,
    action: "Phê duyệt & freeze",
    config: "CFG-014",
    detail:
      "VAL-014 · sms-heldout-v2.1 · visobert-scam-v1.4.2 · Đạt tiêu chí đánh giá.",
  },
  {
    id: "AUD-001",
    at: "03/12/2026 15:10",
    actor: "Trần Hoàng Nam · Administrator",
    action: "Validation đạt",
    config: "CFG-014",
    detail: "VAL-014 · sms-heldout-v2.1 · Recall 93% · FPR 3.6% · F1 91.8%.",
  },
]
export function mockTime() {
  return new Intl.DateTimeFormat("vi-VN", {
    dateStyle: "short",
    timeStyle: "short",
    timeZone: "Asia/Ho_Chi_Minh",
  }).format(new Date())
}
