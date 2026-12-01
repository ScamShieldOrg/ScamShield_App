import { QUICK_SCENARIOS } from "@/components/features/check/scam-input-helpers"
import type { CheckType } from "../types/check.types"
import type {
  GuestCheckResult,
  GuestInputType,
} from "../types/guest-check.types"

function toGuestInputType(type: CheckType): GuestInputType {
  if (type === "URL" || type === "PHONE" || type === "BANK_ACCOUNT") return type
  return "MESSAGE"
}

function normalizeDemoValue(inputType: GuestInputType, value: string): string {
  const trimmed = value.trim()
  if (inputType === "PHONE" || inputType === "BANK_ACCOUNT") {
    return trimmed.replace(/[\s.()-]/g, "")
  }
  return trimmed
}

function buildDemoResult(scenarioId: string): GuestCheckResult {
  const nowIso = new Date().toISOString()

  switch (scenarioId) {
    case "bank-sms":
      return {
        checkId: 0,
        verdictId: 0,
        inputType: "MESSAGE",
        status: "COMPLETED",
        verdict: "SCAM_RISK",
        decidedByStage: "TIER1_DEMO",
        categoryCode: "BANK_IMPERSONATION",
        confidence: 0.94,
        explanation:
          "Mẫu thử nhanh (demo giao diện): Tin nhắn giả mạo ngân hàng đe dọa khóa tài khoản trong 24h và dẫn tới đường dẫn ngoài danh bạ chính thức (vcb-xacthuc-vn.xyz).",
        safetyGuidance:
          "Tuyệt đối không nhấp vào liên kết lạ, không nhập mật khẩu hay mã OTP. Liên hệ trực tiếp tổng đài chính thức của ngân hàng để kiểm chứng.",
        unknownReason: null,
        matchedIndicator: null,
        reasons: [
          {
            code: "IMPERSONATION_BANK",
            sourceStage: "TIER1_DEMO",
            detail:
              "Nội dung mạo danh ngân hàng và tạo áp lực khóa tài khoản trong 24 giờ.",
          },
          {
            code: "UNOFFICIAL_DOMAIN",
            sourceStage: "TIER1_DEMO",
            detail:
              "Liên kết vcb-xacthuc-vn.xyz không thuộc danh bạ tên miền chính thức của ngân hàng.",
          },
        ],
        createdAt: nowIso,
        completedAt: nowIso,
        retentionExpiresAt: nowIso,
        aiDetails: {
          scanId: "DEMO-BANK-SMS",
          createdAt: nowIso,
          tierExecuted: 1,
          verdict: {
            riskLevel: "DANGEROUS",
            riskScore: 92,
            scamType: "Giả mạo ngân hàng (Phishing SMS)",
            confidence: 0.94,
            summary:
              "Mẫu thử nhanh (demo giao diện): Tin nhắn giả mạo ngân hàng đe dọa khóa tài khoản trong 24h và dẫn tới đường dẫn ngoài danh bạ chính thức.",
          },
          radarMetrics: {
            urgency: 92,
            authority_impersonation: 95,
            financial_lure: 40,
            suspicious_channel: 90,
            data_harvesting: 88,
          },
          recommendations: [
            "Tuyệt đối không truy cập đường dẫn vcb-xacthuc-vn.xyz hoặc cung cấp mã OTP.",
            "Kiểm tra trạng thái tài khoản trực tiếp trên ứng dụng chính thức của ngân hàng.",
            "Chặn số gửi tin và báo cáo nếu bạn nhận được tin nhắn tương tự ngoài thực tế.",
          ],
          councilAudit: null,
          deterministicFeatures: {
            url_analysis: {
              detected_urls: ["https://vcb-xacthuc-vn.xyz"],
              is_in_official_whitelist: false,
              domain_reputation: "MALICIOUS_SIMILARITY",
            },
            phone_analysis: {
              detected_phones: [],
              is_official_hotline: false,
              phone_type: "NONE",
            },
            urgency_indicators: {
              matched_keywords: ["bi khoa trong 24h", "ngay", "phong toa"],
              urgency_score: 0.9,
            },
          },
        },
      }

    case "phishing-url":
      return {
        checkId: 0,
        verdictId: 0,
        inputType: "URL",
        status: "COMPLETED",
        verdict: "SCAM_RISK",
        decidedByStage: "TIER1_DEMO",
        categoryCode: "PHISHING_URL",
        confidence: 0.91,
        explanation:
          "Mẫu thử nhanh (demo giao diện): Đường dẫn sử dụng tên miền .xyz giả mạo chương trình nhận quà thương hiệu nhằm đánh cắp thông tin đăng nhập.",
        safetyGuidance:
          "Không truy cập, không nhập tài khoản hoặc thông tin thanh toán trên đường dẫn nhận quà không chính thống.",
        unknownReason: null,
        matchedIndicator: null,
        reasons: [
          {
            code: "UNOFFICIAL_DOMAIN",
            sourceStage: "TIER1_DEMO",
            detail:
              "Tên miền nhanqua-shopee-2026.xyz không nằm trong danh bạ tên miền chính thức.",
          },
          {
            code: "PROMO_LURE_PATTERN",
            sourceStage: "TIER1_DEMO",
            detail:
              "Cấu trúc đường dẫn chứa từ khóa dụ dỗ nhận quà thường gặp trong chiến dịch phishing.",
          },
        ],
        createdAt: nowIso,
        completedAt: nowIso,
        retentionExpiresAt: nowIso,
        aiDetails: {
          scanId: "DEMO-PHISHING-URL",
          createdAt: nowIso,
          tierExecuted: 1,
          verdict: {
            riskLevel: "DANGEROUS",
            riskScore: 88,
            scamType: "Liên kết giả mạo khuyến mãi / nhận quà",
            confidence: 0.91,
            summary:
              "Mẫu thử nhanh (demo giao diện): Đường dẫn sử dụng tên miền .xyz giả mạo chương trình nhận quà thương hiệu nhằm đánh cắp thông tin đăng nhập.",
          },
          radarMetrics: {
            urgency: 65,
            authority_impersonation: 85,
            financial_lure: 94,
            suspicious_channel: 90,
            data_harvesting: 82,
          },
          recommendations: [
            "Không truy cập đường dẫn và không tải bất kỳ tệp nào từ trang này.",
            "Chỉ kiểm tra chương trình khuyến mãi trực tiếp trên ứng dụng hoặc website chính thức.",
            "Nếu đã lỡ đăng nhập, hãy đổi mật khẩu ngay và bật xác thực 2 bước (2FA).",
          ],
          councilAudit: null,
          deterministicFeatures: {
            url_analysis: {
              detected_urls: ["https://nhanqua-shopee-2026.xyz/claim"],
              is_in_official_whitelist: false,
              domain_reputation: "MALICIOUS_SIMILARITY",
            },
            phone_analysis: {
              detected_phones: [],
              is_official_hotline: false,
              phone_type: "NONE",
            },
            urgency_indicators: {
              matched_keywords: [],
              urgency_score: 0,
            },
          },
        },
      }

    case "unknown-phone":
      return {
        checkId: 0,
        verdictId: 0,
        inputType: "PHONE",
        status: "COMPLETED",
        verdict: "SUSPICIOUS",
        decidedByStage: "TIER1_DEMO",
        categoryCode: "SUSPICIOUS_PHONE",
        confidence: 0.78,
        explanation:
          "Mẫu thử nhanh (demo giao diện): Đây là đầu số di động cá nhân, không phải tổng đài xác minh của ngân hàng hay cơ quan nhà nước.",
        safetyGuidance:
          "Xác minh lại danh tính người gọi qua kênh chính thức trước khi cung cấp thông tin cá nhân hoặc chuyển tiền.",
        unknownReason: null,
        matchedIndicator: null,
        reasons: [
          {
            code: "PERSONAL_MOBILE_NUMBER",
            sourceStage: "TIER1_DEMO",
            detail:
              "Số điện thoại thuộc đầu số di động cá nhân, chưa có trong danh bạ tổng đài xác minh.",
          },
        ],
        createdAt: nowIso,
        completedAt: nowIso,
        retentionExpiresAt: nowIso,
        aiDetails: {
          scanId: "DEMO-UNKNOWN-PHONE",
          createdAt: nowIso,
          tierExecuted: 1,
          verdict: {
            riskLevel: "SUSPICIOUS",
            riskScore: 68,
            scamType: "Số điện thoại cá nhân cần cảnh giác",
            confidence: 0.78,
            summary:
              "Mẫu thử nhanh (demo giao diện): Đây là đầu số di động cá nhân, không thuộc danh bạ tổng đài xác minh. Nên kiểm chứng trước khi làm theo yêu cầu.",
          },
          radarMetrics: null,
          recommendations: [
            "Xác minh lại danh tính người gọi qua kênh độc lập trước khi làm theo hướng dẫn.",
            "Cảnh giác nếu người gọi tự xưng cơ quan nhà nước, ngân hàng hoặc yêu cầu chuyển tiền gấp.",
            "Không cài đặt ứng dụng lạ hoặc cung cấp mã OTP qua điện thoại.",
          ],
          councilAudit: null,
          deterministicFeatures: {
            url_analysis: {
              detected_urls: [],
              is_in_official_whitelist: true,
              domain_reputation: "LEGITIMATE",
            },
            phone_analysis: {
              detected_phones: ["0912 345 678"],
              is_official_hotline: false,
              phone_type: "PERSONAL_MOBILE",
            },
            urgency_indicators: {
              matched_keywords: [],
              urgency_score: 0,
            },
          },
        },
      }

    case "bank-account":
    default:
      return {
        checkId: 0,
        verdictId: 0,
        inputType: "BANK_ACCOUNT",
        status: "COMPLETED",
        verdict: "UNKNOWN",
        decidedByStage: "TIER1_DEMO",
        categoryCode: null,
        confidence: null,
        explanation:
          "Mẫu thử nhanh (demo giao diện): Số tài khoản chưa có trong danh sách cảnh báo hoặc danh bạ đối tác xác minh. Hệ thống chỉ đối chiếu danh bạ và không dùng AI phán đoán số tài khoản.",
        safetyGuidance:
          "Kiểm chứng lại tên chủ tài khoản và mục đích giao dịch qua kênh độc lập trước khi chuyển tiền.",
        unknownReason: "NOT_IN_DIRECTORY",
        matchedIndicator: null,
        reasons: [
          {
            code: "DIRECTORY_NOT_FOUND",
            sourceStage: "TIER1_DEMO",
            detail:
              "Không tìm thấy số tài khoản này trong danh sách cảnh báo hoặc danh bạ đối tác đã xác minh.",
          },
        ],
        createdAt: nowIso,
        completedAt: nowIso,
        retentionExpiresAt: nowIso,
        aiDetails: null,
      }
  }
}

export function findGuestQuickDemo(
  inputType: GuestInputType,
  content: string
): GuestCheckResult | null {
  const normalized = normalizeDemoValue(inputType, content)
  if (!normalized) return null

  const matched = QUICK_SCENARIOS.find(
    (scenario) =>
      toGuestInputType(scenario.type) === inputType &&
      normalizeDemoValue(inputType, scenario.sample) === normalized
  )

  return matched ? buildDemoResult(matched.id) : null
}

export function isGuestQuickDemo(
  inputType: GuestInputType,
  content: string
): boolean {
  return findGuestQuickDemo(inputType, content) !== null
}
