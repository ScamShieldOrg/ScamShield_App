/**
 * Push cleaned DataCollector JSON records directly to ScamShield Backend
 * `POST /api/admin/community-imports` (staging queue by default, with Whitelist & AuditLog guards).
 */

export async function importCleanedToScamShield({
  records = [],
  apiUrl = process.env.SCAMSHIELD_API_URL || 'http://localhost:8080',
  token = process.env.SCAMSHIELD_ADMIN_TOKEN || '',
  mode = 'STAGING_QUEUE',
  importReason = '',
  batchSize = 100,
  fetchImpl = globalThis.fetch,
} = {}) {
  if (!Array.isArray(records) || records.length === 0) {
    return {
      mode,
      batches: 0,
      totalReceived: 0,
      queuedForReview: 0,
      confirmedDirectly: 0,
      skippedWhitelisted: 0,
      skippedAlreadyConfirmed: 0,
      skippedDuplicatePending: 0,
      skippedInvalidOrRejectedRole: 0,
      items: [],
    };
  }
  if (!token || !String(token).trim()) {
    throw new Error('Admin JWT token is required (--token or SCAMSHIELD_ADMIN_TOKEN).');
  }
  if (typeof fetchImpl !== 'function') {
    throw new Error('Fetch implementation is unavailable in this Node runtime.');
  }

  const endpoint = `${String(apiUrl).replace(/\/+$/, '')}/api/admin/community-imports`;
  const safeBatchSize = Math.max(1, Math.min(200, Number(batchSize) || 100));
  const summary = {
    mode,
    batches: 0,
    totalReceived: 0,
    queuedForReview: 0,
    confirmedDirectly: 0,
    skippedWhitelisted: 0,
    skippedAlreadyConfirmed: 0,
    skippedDuplicatePending: 0,
    skippedInvalidOrRejectedRole: 0,
    items: [],
  };

  for (let i = 0; i < records.length; i += safeBatchSize) {
    const chunk = records.slice(i, i + safeBatchSize).map((r) => ({
      indicatorType: r.indicatorType || 'PHONE',
      normalizedPhone: r.normalizedPhone,
      displayPhone: r.displayPhone,
      carrier: r.carrier,
      isHotline: Boolean(r.isHotline),
      phoneRole: r.phoneRole,
      requiresManualReview: Boolean(r.requiresManualReview),
      primaryCategory: r.primaryCategory,
      riskScore: r.riskScore,
      verdict: r.verdict,
      totalReports: r.totalReports,
      sources: Array.isArray(r.sources) ? r.sources : [],
      extractedFrom: Array.isArray(r.extractedFrom) ? r.extractedFrom : [],
      sourceUrls: Array.isArray(r.sourceUrls) ? r.sourceUrls : [],
      labels: Array.isArray(r.labels) ? r.labels : [],
      evidenceSummary: r.evidenceSummary,
    }));

    const response = await fetchImpl(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${String(token).trim()}`,
      },
      body: JSON.stringify({
        mode,
        ...(importReason ? { importReason } : {}),
        records: chunk,
      }),
    });

    const payload = await response.json().catch(() => null);
    if (!response.ok || payload?.isSuccess === false || payload?.success === false) {
      const msg = payload?.message || `HTTP ${response.status} ${response.statusText || ''}`.trim();
      throw new Error(`ScamShield import failed on batch ${summary.batches + 1}: ${msg}`);
    }

    const data = payload?.data || {};
    summary.batches++;
    summary.totalReceived += Number(data.totalReceived || chunk.length);
    summary.queuedForReview += Number(data.queuedForReview || 0);
    summary.confirmedDirectly += Number(data.confirmedDirectly || 0);
    summary.skippedWhitelisted += Number(data.skippedWhitelisted || 0);
    summary.skippedAlreadyConfirmed += Number(data.skippedAlreadyConfirmed || 0);
    summary.skippedDuplicatePending += Number(data.skippedDuplicatePending || 0);
    summary.skippedInvalidOrRejectedRole += Number(data.skippedInvalidOrRejectedRole || 0);
    if (Array.isArray(data.items)) {
      summary.items.push(...data.items);
    }
  }

  return summary;
}
