import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';

import {
  detectCarrier,
  extractVnPhonesFromText,
  formatDisplayPhone,
  isVnHotline,
  normalizeVnPhone,
} from '../src/cleaner/phone-normalizer.mjs';
import { classifyVnScamContext } from '../src/cleaner/vn-scam-classifier.mjs';
import { cleanAndAggregateRecords } from '../src/cleaner/aggregator.mjs';
import { exportCleanedData } from '../src/exporter/scamshield-exporter.mjs';
import { crawlVnScamWeb } from '../src/crawlers/vn-scam-web-crawler.mjs';

test('normalizeVnPhone normalizes +84, 84, 0xxx, landline, PowerShell-stripped 0, and rejects placeholders', () => {
  assert.equal(normalizeVnPhone('+84 912 345 678'), '0912345678');
  assert.equal(normalizeVnPhone('84-987-654-321'), '0987654321');
  assert.equal(normalizeVnPhone('912345678'), '0912345678');
  assert.equal(normalizeVnPhone('(028) 3812 3456'), '02838123456');
  assert.equal(normalizeVnPhone('1900 1234'), '19001234');
  assert.equal(normalizeVnPhone('0000000000'), null);
  assert.equal(normalizeVnPhone('12345'), null);
});

test('formatDisplayPhone and detectCarrier format and detect Vietnamese carriers', () => {
  assert.equal(formatDisplayPhone('0987654321'), '0987 654 321');
  assert.equal(detectCarrier('0987654321'), 'Viettel');
  assert.equal(detectCarrier('0912345678'), 'Vinaphone');
  assert.equal(detectCarrier('0901234567'), 'MobiFone');
  assert.equal(detectCarrier('19001234'), 'Hotline');
});

test('extractVnPhonesFromText extracts unique phones from messy Vietnamese post text', () => {
  const post = 'Cảnh báo số +84 912.345.678 và 0987-654-321 giả danh công an VNeID, gọi lại 0912345678';
  assert.deepEqual(extractVnPhonesFromText(post), ['0912345678', '0987654321']);
});

test('classifyVnScamContext maps Vietnamese scam tactics to ScamShield categories', () => {
  const cqcn = classifyVnScamContext('Số này giả danh công an yêu cầu cài app VNeID để định danh');
  assert.equal(cqcn.categoryCode, 'GIA_DANH_CQCN');
  assert.equal(cqcn.isVietnameseContext, true);

  const bank = classifyVnScamContext('Gọi điện mạo danh ngân hàng Vietcombank báo khóa thẻ cần OTP');
  assert.equal(bank.categoryCode, 'GIA_DANH_NGAN_HANG');

  const job = classifyVnScamContext('Tuyển CTV chốt đơn Shopee việc nhẹ lương cao');
  assert.equal(job.categoryCode, 'VIEC_LAM');

  const foreignNoise = classifyVnScamContext('Hello sir your IRS tax refund is ready');
  assert.equal(foreignNoise.isVietnameseContext, false);
});

test('cleanAndAggregateRecords deduplicates multi-source records and exports JSON/CSV/SQL', async () => {
  const raw = [
    {
      source: 'truecaller',
      sourceUrl: 'https://www.truecaller.com/search/vn/0912345678',
      phone: '+84 912 345 678',
      callerName: 'Lừa đảo giả danh công an',
      isSpam: true,
      spamReports: 12,
      description: 'Giả danh công an dọa bắt giam',
      collectedAt: '2026-12-10T10:00:00Z',
    },
    {
      source: 'facebook_group',
      sourceUrl: 'https://www.facebook.com/groups/demo/posts/123',
      phone: null,
      isSpam: true,
      spamReports: 1,
      postText: 'Mọi người né số 0912.345.678 ra nhé, nó gọi giả danh công an lừa cài VNeID',
      collectedAt: '2026-12-12T09:00:00Z',
    },
    {
      source: 'truecaller',
      phone: '0000000000',
      description: 'invalid placeholder',
    },
  ];

  const { records, stats } = cleanAndAggregateRecords(raw, { requireVnContext: true, minSignalScore: 20 });
  assert.equal(stats.uniquePhones, 1);
  assert.equal(stats.rejectedInvalidPhone, 1);
  assert.equal(records[0].normalizedPhone, '0912345678');
  assert.equal(records[0].primaryCategory, 'GIA_DANH_CQCN');
  assert.equal(records[0].totalReports, 13);
  assert.deepEqual(records[0].sources, ['truecaller', 'facebook_group']);
  assert.equal(records[0].verdict, 'SCAM');

  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'scamshield-export-'));
  try {
    const exported = await exportCleanedData(records, tmpDir);
    const jsonContent = JSON.parse(await fs.readFile(exported.jsonPath, 'utf8'));
    const csvContent = await fs.readFile(exported.csvPath, 'utf8');
    const sqlContent = await fs.readFile(exported.sqlPath, 'utf8');

    assert.equal(jsonContent.length, 1);
    assert.ok(csvContent.startsWith('\uFEFFindicatorType,normalizedPhone,'));
    assert.match(sqlContent, /INSERT INTO indicators/);
    assert.match(sqlContent, /INSERT INTO confirmed_indicators/);
    assert.match(sqlContent, /0912345678/);
  } finally {
    await fs.rm(tmpDir, { recursive: true, force: true });
  }
});

test('cleanAndAggregateRecords with onlyNew skips previously fetched keys and prioritizes newest', () => {
  const raw = [
    {
      source: 'tinnhiemmang',
      phone: '0912345678',
      description: 'Số đã lấy lần trước giả danh công an',
      reportedAt: '2026-12-01T00:00:00.000Z',
      isSpam: true,
    },
    {
      source: 'tinnhiemmang',
      phone: '0987654321',
      description: 'Số mới hôm nay giả mạo ngân hàng Vietcombank',
      reportedAt: '2026-12-12T00:00:00.000Z',
      isSpam: true,
    },
  ];
  const previousKeys = new Set(['PHONE:0912345678']);
  const { records, stats } = cleanAndAggregateRecords(raw, {
    previousKeys,
    onlyNew: true,
    now: new Date('2026-12-13T00:00:00.000Z'),
  });
  assert.equal(stats.skippedSeenBefore, 1);
  assert.equal(records.length, 1);
  assert.equal(records[0].normalizedPhone, '0987654321');
  assert.equal(records[0].crawlStatus, 'NEW');
  assert.equal(records[0].freshness, 'FRESH');
});

test('Playwright crawlVnScamWeb extracts phone numbers from a live local HTML page', async () => {
  const html = `<!doctype html>
    <html lang="vi">
      <body>
        <article class="scam-item">
          <a href="/report/1">Cảnh báo</a>
          <p>Số 0987 654 321 giả mạo nhà mạng Viettel dọa khóa SIM 2 chiều.</p>
        </article>
      </body>
    </html>`;

  const server = http.createServer((req, res) => {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end(html);
  });

  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();

  try {
    const crawled = await crawlVnScamWeb({
      site: 'custom',
      urls: [`http://127.0.0.1:${port}/`],
      headed: false,
      maxScrolls: 1,
    });
    assert.equal(crawled.length, 1);
    assert.equal(crawled[0].phone, '0987654321');
    assert.equal(crawled[0].isSpam, false);
    assert.match(crawled[0].description, /Viettel/i);
  } finally {
    server.close();
  }
});

test('extractVnPhonesFromText consistently matches spaced 1800/1900 hotlines and detects them via isVnHotline', () => {
  const text = 'Liên hệ tổng đài 1900 545 413 hoặc 1800 588 822 và 1900 1234';
  assert.deepEqual(extractVnPhonesFromText(text), ['1900545413', '1800588822', '19001234']);
  assert.equal(isVnHotline('1900545413'), true);
  assert.equal(isVnHotline('1800588822'), true);
  assert.equal(isVnHotline('0987654321'), false);
});

test('P0 guards: reject official 1800/1900 hotline references, enforce minSignalScore, and guard SQL against whitelist_entries', async () => {
  const raw = [
    {
      source: 'facebook_group',
      sourceUrl: 'https://facebook.com/groups/demo/posts/1',
      phone: null,
      isSpam: false,
      spamReports: 1,
      postText:
        'Cảnh báo số 0987.654.321 giả danh ngân hàng Vietcombank đòi OTP. Gọi tổng đài chính thức 1900 545 413 hoặc 1800 588 822 để xác minh!',
      collectedAt: '2026-12-13T10:00:00Z',
    },
    {
      source: 'tinnhiemmang.vn',
      sourceUrl: 'https://tinnhiemmang.vn/canh-bao-1',
      phone: null,
      isSpam: false,
      spamReports: 1,
      description: 'Cảnh báo mạo danh ngân hàng Vietcombank từ số 0987654321 đòi mã OTP. Chỉ liên hệ tổng đài 1900 545413.',
      collectedAt: '2026-12-13T11:00:00Z',
    },
    {
      source: 'facebook_group',
      sourceUrl: 'https://facebook.com/groups/demo/posts/2',
      phone: '18001061',
      isSpam: false,
      spamReports: 1,
      postText: 'Cho em hỏi số tổng đài bảo hành điện máy 1800 1061 có làm việc cuối tuần không ạ?',
      collectedAt: '2026-12-13T12:00:00Z',
    },
    {
      source: 'facebook_group',
      sourceUrl: 'https://facebook.com/groups/demo/posts/3',
      phone: '19009998',
      isSpam: false,
      spamReports: 5,
      postText: 'Cảnh báo lừa đảo 1900 9998 gọi mạo danh ngân hàng Vietcombank đòi mã OTP!',
      collectedAt: '2026-12-13T13:00:00Z',
    },
  ];

  const { records, stats } = cleanAndAggregateRecords(raw, {
    requireVnContext: true,
    minSignalScore: 20,
  });

  // Official hotline mentions (1900545413 x2 + 1800588822 x1) are rejected; benign post (18001061) is rejected by minSignalScore
  assert.equal(stats.rejectedLowSignal, 1);
  assert.equal(stats.rejectedOfficialHotline, 3);

  const phones = records.map((r) => r.normalizedPhone);
  assert.ok(phones.includes('0987654321'));
  assert.ok(!phones.includes('1900545413'));
  assert.ok(!phones.includes('1800588822'));
  assert.ok(!phones.includes('18001061'));

  // Bare 1900 hotline without "tổng đài/hotline" context is kept ONLY as NEEDS_MANUAL_VERIFY
  const bareHotline = records.find((r) => r.normalizedPhone === '19009998');
  assert.ok(bareHotline);
  assert.equal(bareHotline.isHotline, true);
  assert.equal(bareHotline.requiresManualReview, true);
  assert.equal(bareHotline.verdict, 'NEEDS_MANUAL_VERIFY');

  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'scamshield-p0-export-'));
  try {
    const exported = await exportCleanedData(records, tmpDir);
    const sqlContent = await fs.readFile(exported.sqlPath, 'utf8');

    // Scammer mobile number gets confirmed_indicators INSERT with VERIFIED whitelist guard
    assert.match(sqlContent, /INSERT INTO confirmed_indicators[\s\S]*0987654321/);
    assert.match(sqlContent, /NOT EXISTS \(SELECT 1 FROM whitelist_entries we WHERE we\.indicator_id = i\.id AND we\.verification_status = 'VERIFIED'\)/);

    // 19009998 hotline is NEVER auto-inserted into confirmed_indicators
    assert.doesNotMatch(sqlContent, /INSERT INTO confirmed_indicators[\s\S]*normalized_value = '19009998'/);
  } finally {
    await fs.rm(tmpDir, { recursive: true, force: true });
  }
});
