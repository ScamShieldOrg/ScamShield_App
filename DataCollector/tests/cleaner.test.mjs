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
    assert.match(crawled[0].description, /Viettel/i);
  } finally {
    server.close();
  }
});
