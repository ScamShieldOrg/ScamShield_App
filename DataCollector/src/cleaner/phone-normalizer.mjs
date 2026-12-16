/**
 * Vietnamese phone number extraction, validation, and normalization.
 * Matches ScamShield backend `Indicator` conventions (`0xxxxxxxxx`).
 */

const MOBILE_PREFIXES = {
  // Viettel
  '086': 'Viettel', '096': 'Viettel', '097': 'Viettel', '098': 'Viettel',
  '032': 'Viettel', '033': 'Viettel', '034': 'Viettel', '035': 'Viettel',
  '036': 'Viettel', '037': 'Viettel', '038': 'Viettel', '039': 'Viettel',
  // Vinaphone
  '088': 'Vinaphone', '091': 'Vinaphone', '094': 'Vinaphone',
  '081': 'Vinaphone', '082': 'Vinaphone', '083': 'Vinaphone', '084': 'Vinaphone', '085': 'Vinaphone',
  // MobiFone
  '089': 'MobiFone', '090': 'MobiFone', '093': 'MobiFone',
  '070': 'MobiFone', '076': 'MobiFone', '077': 'MobiFone', '078': 'MobiFone', '079': 'MobiFone',
  // Vietnamobile & Gmobile & ITelecom/Wintel
  '092': 'Vietnamobile', '056': 'Vietnamobile', '058': 'Vietnamobile',
  '099': 'Gmobile', '059': 'Gmobile',
  '087': 'iTelecom', '055': 'Wintel',
};

const PHONE_CANDIDATE_REGEX = /(?:\+?84|0)(?:[\s.\-()]*\d){8,10}|\b1[89]00(?:[\s.\-]*\d){4,6}\b/g;

/**
 * Return true if the normalized number is a Vietnamese 1800/1900 hotline.
 */
export function isVnHotline(normalized) {
  return Boolean(normalized && /^1[89]00\d{4,6}$/.test(normalized));
}

/**
 * Normalize a single raw phone string to canonical Vietnamese format.
 * Returns null if the input is not a valid Vietnamese phone/hotline number.
 */
export function normalizeVnPhone(raw) {
  if (!raw || typeof raw !== 'string') return null;

  let digits = raw.replace(/[^\d+]/g, '');
  if (digits.startsWith('+84')) {
    digits = '0' + digits.slice(3);
  } else if (digits.startsWith('84') && digits.length >= 10 && digits.length <= 12) {
    digits = '0' + digits.slice(2);
  } else {
    digits = digits.replace(/\+/g, '');
  }

  // PowerShell unquoted comma-separated numbers (e.g. 0912345678,0987654321) strip leading '0'
  if (/^[35789]\d{8}$/.test(digits)) {
    digits = '0' + digits;
  }

  // Reject repeated-digit placeholders like 0000000000 or 0999999999 (8+ same digits)
  if (/(\d)\1{7,}/.test(digits)) {
    return null;
  }

  // Hotlines: 1800xxxx / 1900xxxx (8-10 digits)
  if (/^1[89]00\d{4,6}$/.test(digits)) {
    return digits;
  }

  // Mobile: 10 digits starting with known prefix
  if (/^0[35789]\d{8}$/.test(digits)) {
    return digits;
  }

  // Landline: 02x + 8 digits (10-11 digits total)
  if (/^02\d{8,9}$/.test(digits)) {
    return digits;
  }

  return null;
}

/**
 * Format a normalized Vietnamese phone number for human display.
 */
export function formatDisplayPhone(normalized) {
  if (!normalized) return '';
  if (/^1[89]00\d{4}$/.test(normalized)) {
    return `${normalized.slice(0, 4)} ${normalized.slice(4)}`;
  }
  if (/^1[89]00\d{6}$/.test(normalized)) {
    return `${normalized.slice(0, 4)} ${normalized.slice(4, 7)} ${normalized.slice(7)}`;
  }
  if (normalized.length === 10) {
    return `${normalized.slice(0, 4)} ${normalized.slice(4, 7)} ${normalized.slice(7)}`;
  }
  if (normalized.length === 11) {
    return `${normalized.slice(0, 4)} ${normalized.slice(4, 7)} ${normalized.slice(7)}`;
  }
  return normalized;
}

/**
 * Detect carrier or phone type from a normalized Vietnamese number.
 */
export function detectCarrier(normalized) {
  if (!normalized) return 'Unknown';
  if (normalized.startsWith('1800') || normalized.startsWith('1900')) {
    return 'Hotline';
  }
  if (normalized.startsWith('02')) {
    return 'Landline';
  }
  const prefix = normalized.slice(0, 3);
  return MOBILE_PREFIXES[prefix] ?? 'Unknown';
}

/**
 * Extract all unique normalized Vietnamese phone numbers from free-form text.
 */
export function extractVnPhonesFromText(text) {
  if (!text || typeof text !== 'string') return [];
  const matches = text.match(PHONE_CANDIDATE_REGEX) ?? [];
  const unique = new Set();
  for (const match of matches) {
    const normalized = normalizeVnPhone(match);
    if (normalized) {
      unique.add(normalized);
    }
  }
  return [...unique];
}
