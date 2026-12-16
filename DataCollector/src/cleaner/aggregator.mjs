import {
  detectCarrier,
  extractVnPhonesFromText,
  formatDisplayPhone,
  isVnHotline,
  normalizeVnPhone,
} from './phone-normalizer.mjs';
import { classifyPhoneRoleInText } from './phone-role-classifier.mjs';
import { classifyVnScamContext } from './vn-scam-classifier.mjs';

/**
 * Clean, filter, deduplicate, and aggregate raw crawled records into canonical Vietnamese scam phone entries.
 */
export function cleanAndAggregateRecords(rawRecords, options = {}) {
  const {
    requireVnContext = false,
    minSignalScore = 0,
    minSpamReports = 0,
    excludeOfficialHotlines = true,
    excludeVictimPhones = true,
    previousKeys = null,
    onlyNew = false,
    now = new Date(),
  } = options;

  const byPhone = new Map();
  const stats = {
    rawCount: rawRecords.length,
    extractedRecords: 0,
    rejectedInvalidPhone: 0,
    rejectedNonVnContext: 0,
    rejectedLowSignal: 0,
    rejectedOfficialHotline: 0,
    rejectedVictimPhone: 0,
    skippedSeenBefore: 0,
    uniquePhones: 0,
  };

  for (const raw of rawRecords) {
    const combinedText = [
      raw.callerName,
      raw.label,
      raw.category,
      raw.description,
      raw.postText,
      raw.ocrText,
      ...(Array.isArray(raw.comments) ? raw.comments : []),
      ...(Array.isArray(raw.tags) ? raw.tags : []),
    ]
      .filter(Boolean)
      .join(' | ');

    // Resolve candidate indicators: URL or PHONE
    const candidates = [];
    if (raw.indicatorType === 'URL' && raw.url) {
      const normalizedUrl = String(raw.url).trim().toLowerCase();
      if (normalizedUrl) {
        candidates.push({
          key: `URL:${normalizedUrl}`,
          indicatorType: 'URL',
          normalizedValue: normalizedUrl,
          displayValue: normalizedUrl,
          carrier: 'Domain/URL',
          isHotline: false,
        });
      }
    } else {
      const candidatePhones = new Set();
      if (raw.phone) {
        const normalized = normalizeVnPhone(String(raw.phone));
        if (normalized) candidatePhones.add(normalized);
      }
      if (candidatePhones.size === 0) {
        for (const p of extractVnPhonesFromText(combinedText)) {
          candidatePhones.add(p);
        }
      }
      for (const phone of candidatePhones) {
        candidates.push({
          key: `PHONE:${phone}`,
          indicatorType: 'PHONE',
          normalizedValue: phone,
          displayValue: formatDisplayPhone(phone),
          carrier: detectCarrier(phone),
          isHotline: isVnHotline(phone),
        });
      }
    }

    if (candidates.length === 0) {
      stats.rejectedInvalidPhone++;
      continue;
    }

    const classification = classifyVnScamContext(combinedText);
    const spamReportCount = Number(raw.spamReports ?? raw.reportCount ?? 1) || 1;
    const isExplicitSpam = Boolean(raw.isSpam) || spamReportCount >= 2;

    if (requireVnContext && !classification.isVietnameseContext) {
      stats.rejectedNonVnContext++;
      continue;
    }

    if (!isExplicitSpam && classification.scamSignalScore < minSignalScore) {
      stats.rejectedLowSignal++;
      continue;
    }

    if (spamReportCount < minSpamReports) {
      stats.rejectedLowSignal++;
      continue;
    }

    const seenAt = raw.collectedAt || raw.postedAt || now.toISOString();
    const reportedAt = raw.reportedAt || raw.postedAt || extractVnDateFromText(combinedText) || null;

    // Count distinct phone numbers actually mentioned in text to detect multi-phone ambiguity
    const phonesMentionedInText = extractVnPhonesFromText(combinedText);
    const isMultiPhoneText = phonesMentionedInText.length > 1;

    // Evaluate per-phone role before inserting into aggregated map
    const evaluatedCandidates = candidates.map((candidate) => {
      if (candidate.indicatorType === 'URL') {
        return { candidate, role: 'SCAMMER_CANDIDATE', roleReason: 'url_indicator' };
      }

      // For comment-extracted records, inspect the comment text first so post-body clauses don't bleed in
      let roleResult;
      if (raw.extractedFrom === 'comment' && raw.description) {
        roleResult = classifyPhoneRoleInText(candidate.normalizedValue, raw.description, {
          isHotline: candidate.isHotline,
        });
        if (roleResult.reason === 'phone_not_in_text') {
          roleResult = classifyPhoneRoleInText(candidate.normalizedValue, combinedText, {
            isHotline: candidate.isHotline,
          });
        }
      } else {
        roleResult = classifyPhoneRoleInText(candidate.normalizedValue, combinedText, {
          isHotline: candidate.isHotline,
        });
      }

      let resolvedRole = roleResult.role;
      // Structured single-phone records (e.g. Truecaller lookup where phone is in `raw.phone`, not repeated in text)
      if (roleResult.reason === 'phone_not_in_text' && candidates.length === 1 && !isMultiPhoneText) {
        resolvedRole = isExplicitSpam || classification.scamSignalScore >= 20 ? 'SCAMMER_CANDIDATE' : 'UNCLEAR';
      }

      return { candidate, role: resolvedRole, roleReason: roleResult.reason };
    });

    const hasExplicitScammerInRecord = evaluatedCandidates.some((item) => item.role === 'SCAMMER_CANDIDATE');

    for (const { candidate, role } of evaluatedCandidates) {
      if (excludeOfficialHotlines && role === 'OFFICIAL_HOTLINE') {
        stats.rejectedOfficialHotline++;
        continue;
      }

      if (excludeVictimPhones && role === 'VICTIM') {
        stats.rejectedVictimPhone++;
        continue;
      }

      stats.extractedRecords++;
      const existing = byPhone.get(candidate.key);
      const snippet = buildEvidenceSnippet(raw, combinedText);
      const ambiguousInMultiPhone = isMultiPhoneText && role === 'UNCLEAR' && hasExplicitScammerInRecord;
      const extractionOrigin = raw.extractedFrom || 'record';

      if (!existing) {
        byPhone.set(candidate.key, {
          key: candidate.key,
          indicatorType: candidate.indicatorType,
          normalizedPhone: candidate.normalizedValue,
          displayPhone: candidate.displayValue,
          carrier: candidate.carrier,
          isHotline: candidate.isHotline,
          roles: new Set([role]),
          hadAmbiguousMultiPhoneContext: ambiguousInMultiPhone,
          extractedFrom: new Set([extractionOrigin]),
          sources: new Set([raw.source || 'unknown']),
          sourceUrls: new Set(raw.sourceUrl ? [raw.sourceUrl] : []),
          labels: new Set(raw.callerName || raw.label ? [raw.callerName || raw.label] : []),
          categoryVotes: { [classification.categoryCode]: 1 },
          matchedKeywords: new Set(classification.matchedKeywords),
          totalReports: spamReportCount,
          evidenceSnippets: snippet ? [snippet] : [],
          firstSeenAt: seenAt,
          lastSeenAt: seenAt,
          latestReportedAt: reportedAt,
          maxSignalScore: classification.scamSignalScore,
        });
      } else {
        existing.roles.add(role);
        existing.extractedFrom.add(extractionOrigin);
        if (ambiguousInMultiPhone) existing.hadAmbiguousMultiPhoneContext = true;
        existing.sources.add(raw.source || 'unknown');
        if (raw.sourceUrl) existing.sourceUrls.add(raw.sourceUrl);
        if (raw.callerName || raw.label) existing.labels.add(raw.callerName || raw.label);
        existing.categoryVotes[classification.categoryCode] =
          (existing.categoryVotes[classification.categoryCode] || 0) + 1;
        for (const kw of classification.matchedKeywords) existing.matchedKeywords.add(kw);
        existing.totalReports += spamReportCount;
        if (snippet && existing.evidenceSnippets.length < 5 && !existing.evidenceSnippets.includes(snippet)) {
          existing.evidenceSnippets.push(snippet);
        }
        if (seenAt < existing.firstSeenAt) existing.firstSeenAt = seenAt;
        if (seenAt > existing.lastSeenAt) existing.lastSeenAt = seenAt;
        if (reportedAt && (!existing.latestReportedAt || reportedAt > existing.latestReportedAt)) {
          existing.latestReportedAt = reportedAt;
        }
        existing.maxSignalScore = Math.max(existing.maxSignalScore, classification.scamSignalScore);
      }
    }
  }

  const cleaned = [];
  for (const entry of byPhone.values()) {
    const primaryCategory = pickPrimaryCategory(entry.categoryVotes);
    const riskScore = computeRiskScore(entry);
    const { ageDays, freshness } = computeFreshness(entry.latestReportedAt, now);
    const crawlStatus =
      previousKeys instanceof Set ? (previousKeys.has(entry.key) ? 'SEEN_BEFORE' : 'NEW') : 'NEW';

    if (onlyNew && crawlStatus !== 'NEW') {
      stats.skippedSeenBefore++;
      continue;
    }

    const isHotline = Boolean(entry.isHotline);
    const phoneRole = entry.roles.has('SCAMMER_CANDIDATE') ? 'SCAMMER_CANDIDATE' : 'UNCLEAR';
    const requiresManualReview =
      isHotline || (entry.indicatorType !== 'URL' && phoneRole === 'UNCLEAR' && entry.hadAmbiguousMultiPhoneContext);

    const verdict = requiresManualReview
      ? 'NEEDS_MANUAL_VERIFY'
      : riskScore >= 70
        ? 'SCAM'
        : riskScore >= 40
          ? 'SUSPICIOUS'
          : 'SPAM';

    cleaned.push({
      indicatorType: entry.indicatorType || 'PHONE',
      normalizedPhone: entry.normalizedPhone,
      displayPhone: entry.displayPhone,
      carrier: entry.carrier,
      isHotline,
      phoneRole,
      requiresManualReview,
      primaryCategory,
      riskScore,
      verdict,
      freshness,
      ageDays,
      crawlStatus,
      reportedAt: entry.latestReportedAt,
      totalReports: entry.totalReports,
      sources: [...entry.sources],
      extractedFrom: [...entry.extractedFrom],
      sourceUrls: [...entry.sourceUrls],
      labels: [...entry.labels],
      matchedKeywords: [...entry.matchedKeywords],
      evidenceSummary: entry.evidenceSnippets.join(' || '),
      firstSeenAt: entry.firstSeenAt,
      lastSeenAt: entry.lastSeenAt,
    });
  }

  cleaned.sort((a, b) => {
    const aTime = a.reportedAt ? Date.parse(a.reportedAt) : 0;
    const bTime = b.reportedAt ? Date.parse(b.reportedAt) : 0;
    return bTime - aTime || b.riskScore - a.riskScore || b.totalReports - a.totalReports;
  });
  stats.uniquePhones = cleaned.length;

  return { records: cleaned, stats };
}

function buildEvidenceSnippet(raw, combinedText) {
  const text = (raw.description || raw.postText || combinedText || '')
    .replace(/(?:Facebook\s+){2,}/gi, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (!text) return '';
  return text.length > 240 ? text.slice(0, 237) + '...' : text;
}

function pickPrimaryCategory(votes) {
  const entries = Object.entries(votes);
  // Prefer specific Vietnamese scam categories over OTHER_SPAM when tied
  entries.sort((a, b) => {
    if (b[1] !== a[1]) return b[1] - a[1];
    if (a[0] === 'OTHER_SPAM') return 1;
    if (b[0] === 'OTHER_SPAM') return -1;
    return 0;
  });
  return entries[0]?.[0] ?? 'OTHER_SPAM';
}

function extractVnDateFromText(text) {
  const slashMatch = (text || '').match(/\b(0?[1-9]|[12]\d|3[01])\/(0?[1-9]|1[0-2])\/(20\d{2})\b/);
  if (slashMatch) {
    const [, dd, mm, yyyy] = slashMatch;
    return `${yyyy}-${mm.padStart(2, '0')}-${dd.padStart(2, '0')}T00:00:00.000Z`;
  }
  const fbMatch = (text || '').match(/\b(0?[1-9]|[12]\d|3[01])\s+Tháng\s+(0?[1-9]|1[0-2]),?\s+(20\d{2})\b/i);
  if (fbMatch) {
    const [, dd, mm, yyyy] = fbMatch;
    return `${yyyy}-${mm.padStart(2, '0')}-${dd.padStart(2, '0')}T00:00:00.000Z`;
  }
  return null;
}

function computeFreshness(reportedAt, now) {
  if (!reportedAt) return { ageDays: null, freshness: 'UNKNOWN' };
  const parsed = new Date(reportedAt);
  if (Number.isNaN(parsed.getTime())) return { ageDays: null, freshness: 'UNKNOWN' };
  const ageDays = Math.max(0, Math.floor((now.getTime() - parsed.getTime()) / (1000 * 60 * 60 * 24)));
  if (ageDays <= 30) return { ageDays, freshness: 'FRESH' };
  if (ageDays <= 180) return { ageDays, freshness: 'RECENT' };
  return { ageDays, freshness: 'OLD' };
}

function computeRiskScore(entry) {
  const reportBonus = Math.min(40, entry.totalReports * 5);
  const sourceBonus = Math.min(20, entry.sources.size * 10);
  const signalBonus = Math.round(entry.maxSignalScore * 0.4);
  return Math.min(100, reportBonus + sourceBonus + signalBonus);
}
