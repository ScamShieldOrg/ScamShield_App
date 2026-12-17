/**
 * Vietnamese scam context classifier and noise filter.
 * Maps community descriptions/tags into ScamShield `scam_categories` codes.
 */

const CATEGORY_RULES = [
  {
    code: 'GIA_DANH_CQCN',
    label: 'Giả danh cơ quan chức năng',
    keywords: [
      'công an', 'cảnh sát', 'tòa án', 'viện kiểm sát', 'vneid', 'định danh',
      'thuế', 'chi cục thuế', 'cục thuế', 'bộ công an', 'triệu tập', 'lệnh bắt',
      'công chức', 'bhxh', 'bảo hiểm xã hội', 'căn cước', 'cccd',
    ],
  },
  {
    code: 'GIA_DANH_NGAN_HANG',
    label: 'Mạo danh ngân hàng',
    keywords: [
      'ngân hàng', 'vietcombank', 'techcombank', 'mb bank', 'mbbank', 'bidv',
      'agribank', 'vpbank', 'acb', 'tpbank', 'sacombank', 'vib', 'sinh trắc học',
      'khóa thẻ', 'nâng hạn mức', 'tín dụng', 'thẻ tín dụng', 'mã otp', 'otp',
      'chuyển khoản nhầm', 'hoàn tiền thẻ',
    ],
  },
  {
    code: 'VIEN_THONG',
    label: 'Giả Mạo Viễn Thông',
    keywords: [
      'nhà mạng', 'khóa sim', 'thu hồi sim', 'chuẩn hóa thuê bao', 'viettel',
      'vinaphone', 'mobifone', 'cắt sóng', '2g', 'nâng cấp 5g', 'cước viễn thông',
      'khóa 2 chiều', 'chặn cuộc gọi',
    ],
  },
  {
    code: 'VIEC_LAM',
    label: 'Lừa đảo việc làm, CTV',
    keywords: [
      'ctv', 'cộng tác viên', 'chốt đơn', 'nhiệm vụ', 'việc nhẹ lương cao',
      'làm tại nhà', 'shopee', 'lazada', 'tiki', 'tiktok shop', 'tuyển dụng',
      'đặt cọc', 'hoa hồng', 'nạp tiền làm nhiệm vụ', 'tăng tương tác',
    ],
  },
  {
    code: 'TRUNG_THUONG',
    label: 'Lừa đảo trúng thưởng',
    keywords: [
      'trúng thưởng', 'nhận quà', 'tri ân', 'quà tặng miễn phí', 'phí vận chuyển',
      'phí nhận quà', 'trúng xe', 'giải thưởng', 'may mắn',
    ],
  },
];

const GENERAL_SCAM_SIGNALS = [
  'lừa đảo', 'scam', 'spam', 'làm phiền', 'giả mạo', 'mạo danh', 'bóc phốt',
  'cảnh giác', 'cảnh báo', 'chiếm đoạt', 'tống tiền', 'đòi nợ', 'app vay',
  'tín dụng đen', 'shipper giả', 'giao hàng giả', 'chuyển tiền', 'stk',
];

const VIETNAMESE_CHAR_REGEX = /[àáạảãâầấậẩẫăằắặẳẵèéẹẻẽêềếệểễìíịỉĩòóọỏõôồốộổỗơờớợởỡùúụủũưừứựửữỳýỵỷỹđ]/i;

/**
 * Normalize Vietnamese text for keyword matching without stripping meaning.
 */
function normalizeText(text) {
  return (text ?? '').toLowerCase().replace(/\s+/g, ' ').trim();
}

/**
 * Classify a scam report/comment text into ScamShield category code and confidence.
 */
export function classifyVnScamContext(text) {
  const normalized = normalizeText(text);
  if (!normalized) {
    return {
      categoryCode: 'OTHER_SPAM',
      matchedKeywords: [],
      isVietnameseContext: false,
      scamSignalScore: 0,
    };
  }

  let bestMatch = null;
  for (const rule of CATEGORY_RULES) {
    const matched = rule.keywords.filter((kw) => normalized.includes(kw));
    if (matched.length > 0 && (!bestMatch || matched.length > bestMatch.matchedKeywords.length)) {
      bestMatch = {
        categoryCode: rule.code,
        matchedKeywords: matched,
      };
    }
  }

  const generalMatches = GENERAL_SCAM_SIGNALS.filter((kw) => normalized.includes(kw));
  const hasVietnameseDiacritics = VIETNAMESE_CHAR_REGEX.test(normalized);
  const isVietnameseContext =
    hasVietnameseDiacritics || (bestMatch?.matchedKeywords.length ?? 0) > 0 || generalMatches.length > 0;

  const signalCount = (bestMatch?.matchedKeywords.length ?? 0) * 2 + generalMatches.length;
  const scamSignalScore = Math.min(100, signalCount * 20);

  return {
    categoryCode: bestMatch?.categoryCode ?? 'OTHER_SPAM',
    matchedKeywords: [...new Set([...(bestMatch?.matchedKeywords ?? []), ...generalMatches])],
    isVietnameseContext,
    scamSignalScore,
  };
}
