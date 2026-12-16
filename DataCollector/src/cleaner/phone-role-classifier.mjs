/**
 * Per-phone context-window role classifier for Vietnamese community scam posts.
 *
 * Distinguishes whether a specific phone number inside a post/article is:
 * - SCAMMER_CANDIDATE : reported as the scammer / spammer number
 * - OFFICIAL_HOTLINE  : referenced as an official bank/telecom/authority support contact
 * - VICTIM            : referenced as the reporter's / victim's own contact number
 * - UNCLEAR           : insufficient local signal to determine role safely
 */

const OFFICIAL_CONTEXT_PATTERNS = [
  /tổng\s*đài(?:\s*(?:chính\s*thức|cskh|hỗ\s*trợ|ngân\s*hàng|nhà\s*mạng|vietcombank|techcombank|viettel|vnpt|mobifone|bidv|agribank|vpbank|acb|mb\s*bank|tpbank|sacombank))?/i,
  /hotline(?:\s*(?:chính\s*thức|cskh|hỗ\s*trợ|ngân\s*hàng|nhà\s*mạng))?/i,
  /\bcskh\b|chăm\s*sóc\s*khách\s*hàng/i,
  /đường\s*dây\s*nóng/i,
  /(?:số|kênh|đầu\s*số)\s*chính\s*thức/i,
  /(?:chỉ\s*)?(?:liên\s*hệ|gọi\s*(?:lên|tới|đến|vào|ngay|trực\s*tiếp)?)\s*(?:tổng\s*đài|hotline|cskh|ngân\s*hàng|nhà\s*mạng|bảo\s*hành|hỗ\s*trợ|cơ\s*quan\s*công\s*an)/i,
  /xác\s*minh\s*(?:qua|tại|lại|với)/i,
  /(?:báo\s*khóa\s*thẻ|khóa\s*thẻ\s*khẩn\s*cấp)\s*(?:qua|tại|theo)?/i,
  /(?:mã\s*số\s*thuế|mst|tòa\s*soạn|trụ\s*sở|contact@|email:)/i,
];

const VICTIM_CONTEXT_PATTERNS = [
  /(?:số|sdt|sđt|điện\s*thoại|máy)\s*(?:của\s*)?(?:em|mình|tôi|mk|tui|nạn\s*nhân|bị\s*hại|chủ\s*thớt)\s*(?:là|:)?/i,
  /(?:gọi|nhắn|nhá\s*máy|liên\s*hệ)\s*(?:vào|tới|đến|qua)\s*(?:số|máy|sdt|sđt)\s*(?:của\s*)?(?:em|mình|tôi|mk|tui|nạn\s*nhân)/i,
  /(?:ai|bác\s*nào|mọi\s*người)\s*(?:biết|gặp|cần)\s*(?:thì\s*)?(?:gọi|ib|inbox|liên\s*hệ|nhắn)\s*(?:em|mình|tôi|zalo)\s*(?:qua\s*)?(?:số|sdt|sđt)?/i,
  /(?:gọi|liên\s*hệ)\s*(?:lại\s*)?(?:cho\s*)?(?:em|mình|tôi)\s*(?:qua\s*)?(?:số|sdt|sđt)/i,
  /(?:em|mình|tôi)\s*(?:dùng|xài)\s*(?:số|sdt|sđt)/i,
  /zalo\s*(?:của\s*)?(?:em|mình|tôi)\s*(?:là|:)?/i,
];

const SCAMMER_CONTEXT_PATTERNS = [
  /(?:cảnh\s*báo|né|tránh\s*xa|bóc\s*phốt|chặn|block|lưu\s*ý|cẩn\s*thận)\s*(?:gấp\s*)?(?:số|sdt|sđt|đầu\s*số|thằng|đối\s*tượng|bọn)?/i,
  /(?:số|sdt|sđt)\s*(?:này\s*)?(?:là\s*)?(?:lừa\s*đảo|scam|spam|làm\s*phiền|rác|ảo)/i,
  /(?:lừa\s*đảo|scam|giả\s*danh|mạo\s*danh|giả\s*mạo|chiếm\s*đoạt|tống\s*tiền|đòi\s*nợ|đe\s*dọa|dọa\s*khóa|đòi\s*(?:mã\s*)?otp)/i,
  /(?:nó|đối\s*tượng|kẻ\s*gian|kẻ\s*lừa\s*đảo|thằng\s*này|bọn\s*này)\s*(?:dùng|gọi|nhắn|xài|lấy)\s*(?:số|sdt|sđt)?/i,
  /(?:bị|vừa\s*bị)\s*(?:số|sdt|sđt)?\s*.*(?:gọi\s*lừa|dọa|lừa|làm\s*phiền|gọi\s*điện\s*mạo\s*danh)/i,
];

const CLAUSE_SPLIT_REGEX = /[.!?\n;|]+/;

function buildPhoneMatchRegex(normalizedPhone) {
  const escapedDigits = normalizedPhone.split('').map((ch) => ch.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  // Also match +84 / 84 variant when normalizedPhone starts with '0'
  if (normalizedPhone.startsWith('0')) {
    const rest = escapedDigits.slice(1).join('[\\s.\\-()]*');
    return new RegExp(`(?:\\+?84|0)[\\s.\\-()]*${rest}`, 'g');
  }
  return new RegExp(escapedDigits.join('[\\s.\\-()]*'), 'g');
}

/**
 * Extract the local clause and surrounding window around a phone occurrence.
 * Clamping to sentence/clause boundaries prevents accusations directed at a scammer
 * number in sentence 1 from bleeding onto an official hotline cited in sentence 2.
 */
function extractLocalContext(text, matchStart, matchEnd) {
  const winStart = Math.max(0, matchStart - 110);
  const winEnd = Math.min(text.length, matchEnd + 90);
  const fullWindow = text.slice(winStart, winEnd);
  const relStart = matchStart - winStart;
  const relEnd = matchEnd - winStart;

  const beforeRaw = fullWindow.slice(0, relStart);
  const afterRaw = fullWindow.slice(relEnd);

  const beforeParts = beforeRaw.split(CLAUSE_SPLIT_REGEX);
  const afterParts = afterRaw.split(CLAUSE_SPLIT_REGEX);

  const clauseBefore = beforeParts[beforeParts.length - 1] || '';
  const clauseAfter = afterParts[0] || '';
  const clause = `${clauseBefore} ${fullWindow.slice(relStart, relEnd)} ${clauseAfter}`.replace(/\s+/g, ' ').trim();

  return {
    clause,
    clauseBefore: clauseBefore.trim(),
    clauseAfter: clauseAfter.trim(),
    fullWindow,
  };
}

function countMatches(patterns, text) {
  let count = 0;
  for (const re of patterns) {
    if (re.test(text)) count++;
  }
  return count;
}

/**
 * Classify the semantic role of a single phone number inside free-form Vietnamese text.
 *
 * @param {string} normalizedPhone
 * @param {string} text
 * @param {{ isHotline?: boolean }} [options]
 * @returns {{ role: 'SCAMMER_CANDIDATE' | 'OFFICIAL_HOTLINE' | 'VICTIM' | 'UNCLEAR', confidence: number, reason: string }}
 */
export function classifyPhoneRoleInText(normalizedPhone, text, { isHotline = false } = {}) {
  if (!normalizedPhone || !text) {
    return { role: 'UNCLEAR', confidence: 0, reason: 'missing_context' };
  }

  const regex = buildPhoneMatchRegex(normalizedPhone);
  let match;
  let officialScore = 0;
  let victimScore = 0;
  let scammerScore = 0;
  let occurrenceCount = 0;

  while ((match = regex.exec(text)) !== null) {
    occurrenceCount++;
    const { clause, clauseBefore, clauseAfter } = extractLocalContext(text, match.index, match.index + match[0].length);

    // Strongest signals sit immediately BEFORE the phone number inside the same clause
    const officialBefore = countMatches(OFFICIAL_CONTEXT_PATTERNS, clauseBefore);
    const officialClause = countMatches(OFFICIAL_CONTEXT_PATTERNS, clause);
    const victimBefore = countMatches(VICTIM_CONTEXT_PATTERNS, clauseBefore);
    const victimClause = countMatches(VICTIM_CONTEXT_PATTERNS, clause);
    const scammerClause = countMatches(SCAMMER_CONTEXT_PATTERNS, clause);
    const scammerAfter = countMatches(SCAMMER_CONTEXT_PATTERNS, clauseAfter);

    if (officialBefore > 0) {
      officialScore += 3 + officialBefore;
    } else if (officialClause > 0) {
      officialScore += 2;
    }

    if (victimBefore > 0) {
      victimScore += 3 + victimBefore;
    } else if (victimClause > 0) {
      victimScore += 2;
    }

    if (scammerClause > 0) {
      scammerScore += 2 + Math.min(2, scammerClause);
    }
    if (scammerAfter > 0 && officialBefore === 0 && victimBefore === 0) {
      scammerScore += 1;
    }

    // Special disambiguation: when a clause says "gọi lên tổng đài <hotline> xác nhận là lừa đảo",
    // "lừa đảo" appears in the same clause after the hotline, so officialBefore must take precedence.
    if (officialBefore > 0 && scammerAfter > 0) {
      officialScore += 3;
    }
  }

  if (occurrenceCount === 0) {
    return { role: 'UNCLEAR', confidence: 0.2, reason: 'phone_not_in_text' };
  }

  // Hotlines (1800/1900) referenced with any official support cue are OFFICIAL_HOTLINE
  if (isHotline && officialScore > 0) {
    return {
      role: 'OFFICIAL_HOTLINE',
      confidence: Math.min(1, 0.7 + officialScore * 0.05),
      reason: 'hotline_official_context',
    };
  }

  // Non-hotline numbers (e.g. bank landlines 024/028 CSKH) explicitly labeled as official support
  if (officialScore >= 3 && officialScore >= scammerScore) {
    return {
      role: 'OFFICIAL_HOTLINE',
      confidence: Math.min(1, 0.65 + officialScore * 0.05),
      reason: 'official_support_context',
    };
  }

  // Victim / reporter self-contact number
  if (victimScore >= 3 && victimScore >= scammerScore) {
    return {
      role: 'VICTIM',
      confidence: Math.min(1, 0.65 + victimScore * 0.05),
      reason: 'victim_contact_context',
    };
  }

  if (scammerScore >= 2) {
    return {
      role: 'SCAMMER_CANDIDATE',
      confidence: Math.min(1, 0.55 + scammerScore * 0.08),
      reason: 'scam_accusation_context',
    };
  }

  return { role: 'UNCLEAR', confidence: 0.3, reason: 'ambiguous_local_context' };
}
