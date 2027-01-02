import type {
  AiThresholdBounds,
  AiThresholdValues,
} from "@/features/admin/services/admin-ai-thresholds"

export interface ThresholdDraft {
  tier1TauLow: string
  tier1TauHigh: string
  tier2LowRiskThreshold: string
  tier2ScamRiskThreshold: string
  reason: string
}

export type ThresholdFieldKey = keyof AiThresholdValues

export type ThresholdPresetId = "default" | "high-recall" | "low-fpr"

export interface ThresholdPreset {
  id: ThresholdPresetId
  label: string
  description: string
  getValues: (defaults: AiThresholdValues) => AiThresholdValues
}

export const REASON_MIN_LENGTH = 3
export const REASON_MAX_LENGTH = 500
const EPSILON = 1e-6

export const THRESHOLD_PRESETS: readonly ThresholdPreset[] = [
  {
    id: "default",
    label: "Mặc định hiệu chuẩn",
    description: "Cân bằng độ nhạy và độ chính xác theo ngưỡng chuẩn hệ thống.",
    getValues: (defaults) => ({ ...defaults }),
  },
  {
    id: "high-recall",
    label: "Siết chặt chống lọt lừa đảo",
    description:
      "Hạ ngưỡng chuyển tầng và gắn nhãn rủi ro để giảm nguy cơ bỏ sót lừa đảo.",
    getValues: () => ({
      tier1TauLow: 0.03,
      tier1TauHigh: 0.65,
      tier2LowRiskThreshold: 0.35,
      tier2ScamRiskThreshold: 0.55,
    }),
  },
  {
    id: "low-fpr",
    label: "Giảm cảnh báo nhầm",
    description:
      "Nới ngưỡng an toàn và yêu cầu xác suất cao hơn trước khi gắn nhãn rủi ro.",
    getValues: () => ({
      tier1TauLow: 0.1,
      tier1TauHigh: 0.8,
      tier2LowRiskThreshold: 0.45,
      tier2ScamRiskThreshold: 0.68,
    }),
  },
] as const

export function formatThresholdValue(value: number): string {
  if (!Number.isFinite(value)) return "0.00"
  if (Math.abs(value * 100 - Math.round(value * 100)) < 1e-6) {
    return value.toFixed(2)
  }
  return String(Number(value.toFixed(4)))
}

export function formatThresholdPercent(value: number): string {
  const pct = value * 100
  if (Math.abs(pct - Math.round(pct)) < 0.05) {
    return `${Math.round(pct)}%`
  }
  return `${pct.toFixed(1)}%`
}

function toDraftNumberText(value: number): string {
  if (!Number.isFinite(value)) return "0"
  return String(value)
}

export function toThresholdDraft(
  values: AiThresholdValues,
  reason = ""
): ThresholdDraft {
  return {
    tier1TauLow: toDraftNumberText(values.tier1TauLow),
    tier1TauHigh: toDraftNumberText(values.tier1TauHigh),
    tier2LowRiskThreshold: toDraftNumberText(values.tier2LowRiskThreshold),
    tier2ScamRiskThreshold: toDraftNumberText(values.tier2ScamRiskThreshold),
    reason,
  }
}

function parseNumberField(raw: string): number | null {
  const trimmed = raw.trim().replace(",", ".")
  if (!trimmed) return null
  const parsed = Number(trimmed)
  return Number.isFinite(parsed) ? parsed : null
}

export function parseTier1Thresholds(
  draft: Pick<ThresholdDraft, "tier1TauLow" | "tier1TauHigh">
): { tier1TauLow: number; tier1TauHigh: number } | null {
  const tier1TauLow = parseNumberField(draft.tier1TauLow)
  const tier1TauHigh = parseNumberField(draft.tier1TauHigh)
  if (tier1TauLow === null || tier1TauHigh === null) {
    return null
  }
  return { tier1TauLow, tier1TauHigh }
}

export function parseDraftThresholds(
  draft: Pick<
    ThresholdDraft,
    | "tier1TauLow"
    | "tier1TauHigh"
    | "tier2LowRiskThreshold"
    | "tier2ScamRiskThreshold"
  >
): AiThresholdValues | null {
  const tier1TauLow = parseNumberField(draft.tier1TauLow)
  const tier1TauHigh = parseNumberField(draft.tier1TauHigh)
  const tier2LowRiskThreshold = parseNumberField(draft.tier2LowRiskThreshold)
  const tier2ScamRiskThreshold = parseNumberField(draft.tier2ScamRiskThreshold)

  if (
    tier1TauLow === null ||
    tier1TauHigh === null ||
    tier2LowRiskThreshold === null ||
    tier2ScamRiskThreshold === null
  ) {
    return null
  }

  return {
    tier1TauLow,
    tier1TauHigh,
    tier2LowRiskThreshold,
    tier2ScamRiskThreshold,
  }
}

export function areThresholdsEqual(
  left: AiThresholdValues,
  right: AiThresholdValues
): boolean {
  return (
    Math.abs(left.tier1TauLow - right.tier1TauLow) < EPSILON &&
    Math.abs(left.tier1TauHigh - right.tier1TauHigh) < EPSILON &&
    Math.abs(left.tier2LowRiskThreshold - right.tier2LowRiskThreshold) <
      EPSILON &&
    Math.abs(left.tier2ScamRiskThreshold - right.tier2ScamRiskThreshold) <
      EPSILON
  )
}

export function getActivePresetId(
  values: AiThresholdValues | null,
  defaults: AiThresholdValues
): ThresholdPresetId | null {
  if (!values) return null
  for (const preset of THRESHOLD_PRESETS) {
    if (areThresholdsEqual(values, preset.getValues(defaults))) {
      return preset.id
    }
  }
  return null
}

export function validateTier1Numbers(
  draft: Pick<ThresholdDraft, "tier1TauLow" | "tier1TauHigh">,
  bounds: AiThresholdBounds
): string | null {
  const tier1TauLow = parseNumberField(draft.tier1TauLow)
  const tier1TauHigh = parseNumberField(draft.tier1TauHigh)

  if (tier1TauLow === null || tier1TauHigh === null) {
    return "Vui lòng nhập đầy đủ giá trị số hợp lệ cho ngưỡng Tầng 1."
  }
  if (
    tier1TauLow < bounds.tier1TauLowMin - EPSILON ||
    tier1TauLow > bounds.tier1TauLowMax + EPSILON
  ) {
    return `Ngưỡng thấp Tầng 1 (τ_low) phải nằm trong khoảng ${formatThresholdValue(bounds.tier1TauLowMin)} – ${formatThresholdValue(bounds.tier1TauLowMax)}.`
  }
  if (
    tier1TauHigh < bounds.tier1TauHighMin - EPSILON ||
    tier1TauHigh > bounds.tier1TauHighMax + EPSILON
  ) {
    return `Ngưỡng cao Tầng 1 (τ_high) phải nằm trong khoảng ${formatThresholdValue(bounds.tier1TauHighMin)} – ${formatThresholdValue(bounds.tier1TauHighMax)}.`
  }
  if (tier1TauHigh - tier1TauLow < bounds.tier1MinGap - EPSILON) {
    return `Khoảng cách giữa τ_high và τ_low ở Tầng 1 phải tối thiểu ${formatThresholdValue(bounds.tier1MinGap)}.`
  }
  return null
}

export function validateThresholdNumbers(
  draft: Pick<
    ThresholdDraft,
    | "tier1TauLow"
    | "tier1TauHigh"
    | "tier2LowRiskThreshold"
    | "tier2ScamRiskThreshold"
  >,
  bounds: AiThresholdBounds
): string | null {
  const tier1Error = validateTier1Numbers(draft, bounds)
  if (tier1Error) return tier1Error

  const tier2Low = parseNumberField(draft.tier2LowRiskThreshold)
  const tier2Scam = parseNumberField(draft.tier2ScamRiskThreshold)

  if (tier2Low === null || tier2Scam === null) {
    return "Vui lòng nhập đầy đủ giá trị số hợp lệ cho ngưỡng Tầng 2."
  }
  if (
    tier2Low < bounds.tier2LowRiskMin - EPSILON ||
    tier2Low > bounds.tier2LowRiskMax + EPSILON
  ) {
    return `Ngưỡng LOW_RISK Tầng 2 phải nằm trong khoảng ${formatThresholdValue(bounds.tier2LowRiskMin)} – ${formatThresholdValue(bounds.tier2LowRiskMax)}.`
  }
  if (
    tier2Scam < bounds.tier2ScamRiskMin - EPSILON ||
    tier2Scam > bounds.tier2ScamRiskMax + EPSILON
  ) {
    return `Ngưỡng SCAM_RISK Tầng 2 phải nằm trong khoảng ${formatThresholdValue(bounds.tier2ScamRiskMin)} – ${formatThresholdValue(bounds.tier2ScamRiskMax)}.`
  }
  if (tier2Scam - tier2Low < bounds.tier2MinGap - EPSILON) {
    return `Khoảng cách giữa ngưỡng SCAM_RISK và LOW_RISK ở Tầng 2 phải tối thiểu ${formatThresholdValue(bounds.tier2MinGap)}.`
  }
  return null
}

export function validateReason(reason: string): string | null {
  const trimmed = reason.trim()
  if (trimmed.length < REASON_MIN_LENGTH) {
    return `Lý do thay đổi cần tối thiểu ${REASON_MIN_LENGTH} ký tự.`
  }
  if (trimmed.length > REASON_MAX_LENGTH) {
    return `Lý do thay đổi không được vượt quá ${REASON_MAX_LENGTH} ký tự.`
  }
  return null
}

export function validateDraftThresholds(
  draft: ThresholdDraft,
  bounds: AiThresholdBounds
): string | null {
  const numericError = validateThresholdNumbers(draft, bounds)
  if (numericError) return numericError
  return validateReason(draft.reason)
}

export function getDeviationWarnings(
  draft: AiThresholdValues | null,
  defaults: AiThresholdValues
): string[] {
  if (!draft) return []
  const warnings: string[] = []

  if (draft.tier1TauLow > defaults.tier1TauLow + 0.03 + EPSILON) {
    warnings.push(
      `τ_low cao hơn mặc định (${formatThresholdValue(defaults.tier1TauLow)}): tăng khả năng bỏ sót tin nhắn lừa đảo ở nhánh kết luận nhanh LOW_RISK.`
    )
  } else if (draft.tier1TauLow < defaults.tier1TauLow - 0.02 - EPSILON) {
    warnings.push(
      `τ_low thấp hơn mặc định (${formatThresholdValue(defaults.tier1TauLow)}): nhiều tin nhắn an toàn hơn sẽ chuyển lên Hội đồng AI Tầng 2, làm tăng độ trễ.`
    )
  }

  if (draft.tier1TauHigh < defaults.tier1TauHigh - 0.05 - EPSILON) {
    warnings.push(
      `τ_high thấp hơn mặc định (${formatThresholdValue(defaults.tier1TauHigh)}): có thể làm tăng cảnh báo nhầm ở nhánh kết luận nhanh SCAM_RISK.`
    )
  } else if (draft.tier1TauHigh > defaults.tier1TauHigh + 0.08 + EPSILON) {
    warnings.push(
      `τ_high cao hơn mặc định (${formatThresholdValue(defaults.tier1TauHigh)}): nhiều trường hợp nghi ngờ cao sẽ phải chờ Hội đồng AI Tầng 2 xử lý.`
    )
  }

  if (draft.tier2LowRiskThreshold > defaults.tier2LowRiskThreshold + 0.04 + EPSILON) {
    warnings.push(
      `Ngưỡng LOW_RISK Tầng 2 cao hơn mặc định (${formatThresholdValue(defaults.tier2LowRiskThreshold)}): nới lỏng điều kiện phân loại an toàn của Hội đồng AI.`
    )
  } else if (
    draft.tier2LowRiskThreshold <
    defaults.tier2LowRiskThreshold - 0.04 - EPSILON
  ) {
    warnings.push(
      `Ngưỡng LOW_RISK Tầng 2 thấp hơn mặc định (${formatThresholdValue(defaults.tier2LowRiskThreshold)}): tăng số ca rơi vào vùng UNKNOWN cần người dùng tự cân nhắc.`
    )
  }

  if (
    draft.tier2ScamRiskThreshold <
    defaults.tier2ScamRiskThreshold - 0.04 - EPSILON
  ) {
    warnings.push(
      `Ngưỡng SCAM_RISK Tầng 2 thấp hơn mặc định (${formatThresholdValue(defaults.tier2ScamRiskThreshold)}): Hội đồng AI gắn nhãn SCAM_RISK nhạy hơn, có thể tăng cảnh báo nhầm.`
    )
  } else if (
    draft.tier2ScamRiskThreshold >
    defaults.tier2ScamRiskThreshold + 0.04 + EPSILON
  ) {
    warnings.push(
      `Ngưỡng SCAM_RISK Tầng 2 cao hơn mặc định (${formatThresholdValue(defaults.tier2ScamRiskThreshold)}): nhiều ca rủi ro trung bình-cao sẽ chuyển thành UNKNOWN.`
    )
  }

  return warnings
}
