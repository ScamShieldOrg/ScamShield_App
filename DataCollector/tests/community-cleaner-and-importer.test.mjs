import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';

import { classifyPhoneRoleInText } from '../src/cleaner/phone-role-classifier.mjs';
import { extractTextFromImages } from '../src/cleaner/ocr-client.mjs';
import { cleanAndAggregateRecords } from '../src/cleaner/aggregator.mjs';
import { exportCleanedData } from '../src/exporter/scamshield-exporter.mjs';
import { importCleanedToScamShield } from '../src/exporter/api-importer.mjs';

test('classifyPhoneRoleInText distinguishes SCAMMER_CANDIDATE, OFFICIAL_HOTLINE (1800/1900 & landline), VICTIM, and UNCLEAR', () => {
  const mixedPost =
    'Cảnh báo số 0987.654.321 giả danh ngân hàng Vietcombank gọi vào số của em là 0911.222.333 đòi mã OTP. ' +
    'Mọi người chỉ gọi lên tổng đài chính thức 1900 545 413 hoặc liên hệ CSKH 024 3824 3524 để xác minh!';

  const scammer = classifyPhoneRoleInText('0987654321', mixedPost, { isHotline: false });
  const victim = classifyPhoneRoleInText('0911222333', mixedPost, { isHotline: false });
  const hotline = classifyPhoneRoleInText('1900545413', mixedPost, { isHotline: true });
  const landlineSupport = classifyPhoneRoleInText('02438243524', mixedPost, { isHotline: false });

  assert.equal(scammer.role, 'SCAMMER_CANDIDATE');
  assert.equal(victim.role, 'VICTIM');
  assert.equal(hotline.role, 'OFFICIAL_HOTLINE');
  assert.equal(landlineSupport.role, 'OFFICIAL_HOTLINE');

  // Hotline mentioned before "lừa đảo" in the same clause ("gọi lên tổng đài ... xác nhận là lừa đảo")
  const verifyPost = 'Mình gọi lên tổng đài Vietcombank 1900 545 413 xác nhận đúng là lừa đảo!';
  assert.equal(classifyPhoneRoleInText('1900545413', verifyPost, { isHotline: true }).role, 'OFFICIAL_HOTLINE');

  // Neutral unrelated mention with no scam/official/victim cue
  const unclearPost = 'Hôm nay gặp số 0909 111 222 ở bảng thông báo chung cư.';
  assert.equal(classifyPhoneRoleInText('0909111222', unclearPost, { isHotline: false }).role, 'UNCLEAR');
});

test('cleanAndAggregateRecords rejects victim & landline CSKH phones and flags ambiguous multi-phone entries for manual review', async () => {
  const raw = [
    {
      source: 'tinnhiemmang',
      sourceUrl: 'https://tinnhiemmang.vn/canh-bao-lua-dao/bai-10',
      phone: null,
      isSpam: false,
      spamReports: 1,
      postText:
        'Cảnh báo số 0987.654.321 giả danh công an gọi vào số của em là 0911.222.333. ' +
        'Liên hệ đường dây nóng 024 3824 3524 để xác minh. Tiện thể cho hỏi số 0909 888 777.',
      collectedAt: '2026-12-14T08:00:00Z',
    },
  ];

  const { records, stats } = cleanAndAggregateRecords(raw, {
    requireVnContext: true,
    minSignalScore: 20,
  });

  assert.equal(stats.rejectedVictimPhone, 1);
  assert.equal(stats.rejectedOfficialHotline, 1);

  const phones = records.map((r) => r.normalizedPhone);
  assert.ok(phones.includes('0987654321'));
  assert.ok(!phones.includes('0911222333'));
  assert.ok(!phones.includes('02438243524'));

  const scammer = records.find((r) => r.normalizedPhone === '0987654321');
  assert.equal(scammer.phoneRole, 'SCAMMER_CANDIDATE');
  assert.equal(scammer.requiresManualReview, false);

  const ambiguous = records.find((r) => r.normalizedPhone === '0909888777');
  assert.ok(ambiguous);
  assert.equal(ambiguous.phoneRole, 'UNCLEAR');
  assert.equal(ambiguous.requiresManualReview, true);
  assert.equal(ambiguous.verdict, 'NEEDS_MANUAL_VERIFY');

  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'scamshield-p1-sql-'));
  try {
    const exported = await exportCleanedData(records, tmpDir);
    const sql = await fs.readFile(exported.sqlPath, 'utf8');
    const csv = await fs.readFile(exported.csvPath, 'utf8');
    assert.match(csv, /phoneRole/);
    assert.match(csv, /extractedFrom/);
    assert.doesNotMatch(sql, /INSERT INTO confirmed_indicators[\s\S]*normalized_value = '0909888777'/);
  } finally {
    await fs.rm(tmpDir, { recursive: true, force: true });
  }
});

test('extractTextFromImages handles data URLs, HTTP fetchers, size caps, and failing images gracefully', async () => {
  const tinyPngBase64 = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aK1cAAAAASUVORK5CYII=';
  const snippets = await extractTextFromImages({
    imageUrls: [
      `data:image/png;base64,${tinyPngBase64}`,
      'http://mock.local/proof-1.png',
      'http://mock.local/too-big.png',
      'http://mock.local/broken.png',
    ],
    maxImages: 4,
    maxBytes: 100,
    fetchBuffer: async (url) => {
      if (url.includes('too-big')) return { buffer: Buffer.alloc(200), contentType: 'image/png' };
      if (url.includes('broken')) throw new Error('network error');
      return { buffer: Buffer.from('mock-img-bytes'), contentType: 'image/png' };
    },
    ocrFn: async (_buf, meta) => {
      if (meta.url.startsWith('data:image/')) return 'Số lừa đảo 0933 111 222';
      return 'Giả danh shipper 0944 555 666';
    },
  });

  assert.deepEqual(snippets, ['Số lừa đảo 0933 111 222', 'Giả danh shipper 0944 555 666']);
});

test('importCleanedToScamShield batches records, sends Bearer auth, and aggregates staging results', async () => {
  const sentRequests = [];
  const mockFetch = async (url, init) => {
    const body = JSON.parse(init.body);
    sentRequests.push({ url, auth: init.headers.Authorization, body });
    return {
      ok: true,
      status: 200,
      json: async () => ({
        isSuccess: true,
        data: {
          totalReceived: body.records.length,
          queuedForReview: body.records.length,
          confirmedDirectly: 0,
          skippedWhitelisted: 0,
          skippedAlreadyConfirmed: 0,
          skippedDuplicatePending: 0,
          skippedInvalidOrRejectedRole: 0,
          items: body.records.map((r) => ({ normalizedValue: r.normalizedPhone, outcome: 'QUEUED_PENDING' })),
        },
      }),
    };
  };

  const result = await importCleanedToScamShield({
    records: [
      { normalizedPhone: '0987654321', phoneRole: 'SCAMMER_CANDIDATE', riskScore: 75, sources: ['tinnhiemmang'] },
      { normalizedPhone: '0977888999', phoneRole: 'SCAMMER_CANDIDATE', riskScore: 60, sources: ['tinnhiemmang'] },
      { normalizedPhone: '0944555666', phoneRole: 'SCAMMER_CANDIDATE', riskScore: 65, sources: ['chongluadao'] },
    ],
    apiUrl: 'http://localhost:8080/',
    token: 'test-admin-jwt',
    mode: 'STAGING_QUEUE',
    batchSize: 2,
    fetchImpl: mockFetch,
  });

  assert.equal(sentRequests.length, 2);
  assert.equal(sentRequests[0].url, 'http://localhost:8080/api/admin/community-imports');
  assert.equal(sentRequests[0].auth, 'Bearer test-admin-jwt');
  assert.equal(sentRequests[0].body.mode, 'STAGING_QUEUE');
  assert.equal(sentRequests[0].body.records.length, 2);
  assert.equal(sentRequests[1].body.records.length, 1);

  assert.equal(result.batches, 2);
  assert.equal(result.totalReceived, 3);
  assert.equal(result.queuedForReview, 3);
  assert.equal(result.items.length, 3);
});
