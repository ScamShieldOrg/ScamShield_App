import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';

import { classifyPhoneRoleInText } from '../src/cleaner/phone-role-classifier.mjs';
import { extractTextFromImages } from '../src/cleaner/ocr-client.mjs';
import { cleanAndAggregateRecords } from '../src/cleaner/aggregator.mjs';
import { exportCleanedData } from '../src/exporter/scamshield-exporter.mjs';
import { importCleanedToScamShield } from '../src/exporter/api-importer.mjs';
import {
  attemptCredentialLogin,
  crawlFacebookGroup,
  isTrustedFacebookOrigin,
} from '../src/crawlers/facebook-group-crawler.mjs';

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
      source: 'facebook_group',
      sourceUrl: 'https://facebook.com/groups/demo/posts/10',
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

test('Playwright E2E: crawlFacebookGroup expands posts/comments, runs image OCR, and filters 1800/1900 + victim phones', async () => {
  const mockFbHtml = `<!doctype html>
  <html lang="vi">
  <head><meta charset="utf-8"><title>Hội Cảnh Báo Lừa Đảo VN (Mock)</title></head>
  <body>
    <div role="main">
      <div role="feed">
        <!-- Post 1: Collapsed post with "Xem thêm", scammer + victim + 1800/1900 hotlines + expandable comment -->
        <div class="post-card">
          <a role="link" href="#" data-real-href="/groups/canhbaoluadao/posts/1001/"
             onmouseover="this.href=this.dataset.realHref">10 Tháng 12, 2026</a>
          <div class="post-body">
            CẢNH BÁO LỪA ĐẢO: Số 0987.654.321 giả danh nhân viên ngân hàng Vietcombank gọi vào số của em là 0911.222.333 đòi đọc mã OTP.
            <span class="hidden-more" style="display:none"> Mọi người cần xác minh hãy gọi tổng đài chính thức 1900 545 413 hoặc 1800 588 822 nhé!</span>
            <div role="button" onclick="this.previousElementSibling.style.display='inline'; this.remove();">Xem thêm</div>
          </div>
          <div class="comments-section">
            <div role="button" onclick="document.getElementById('hidden-c1').style.display='block'; this.remove();">Xem thêm bình luận</div>
            <div id="hidden-c1" role="article" aria-label="Bình luận bởi Nguyễn Văn B" style="display:none">
              <a href="/groups/canhbaoluadao/posts/1001/?comment_id=9001">2 giờ</a>
              Số 0977.888.999 này hôm qua cũng gọi mạo danh ngân hàng Vietcombank đòi mã OTP y hệt!
            </div>
          </div>
        </div>

        <!-- Post 2: Benign non-scam question mentioning 1800 hotline -->
        <div class="post-card">
          <a role="link" href="#" data-real-href="/groups/canhbaoluadao/posts/1002/"
             onmouseover="this.href=this.dataset.realHref">12 Tháng 12, 2026</a>
          <div class="post-body">
            Cho em hỏi số tổng đài bảo hành điện máy 1800 1061 có làm việc ngày chủ nhật không ạ? Cảm ơn cả nhà.
          </div>
        </div>

        <!-- Post 3: Image-only scam post (phone number only appears inside the screenshot) -->
        <div class="post-card">
          <a role="link" href="#" data-real-href="/groups/canhbaoluadao/posts/1003/"
             onmouseover="this.href=this.dataset.realHref">13 Tháng 12, 2026</a>
          <div class="post-body">
            Mọi người tránh xa thằng này ra nhé, lừa đảo tuyển CTV chốt đơn Shopee việc nhẹ lương cao, số điện thoại nó mình chụp trong ảnh!
            <img src="/images/scam-proof.png" width="400" height="300" alt="Bằng chứng lừa đảo" />
          </div>
        </div>
      </div>
    </div>
  </body>
  </html>`;

  // 1x1 PNG buffer served at /images/scam-proof.png
  const fakePng = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aK1cAAAAASUVORK5CYII=',
    'base64'
  );

  const server = http.createServer((req, res) => {
    if (req.url === '/images/scam-proof.png') {
      res.writeHead(200, { 'Content-Type': 'image/png' });
      res.end(fakePng);
      return;
    }
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end(mockFbHtml);
  });

  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'scamshield-fb-e2e-'));
  const tmpProfile = path.join(tmpDir, 'profile');
  const tmpOut = path.join(tmpDir, 'cleaned');

  try {
    const raw = await crawlFacebookGroup({
      groupUrls: [`http://127.0.0.1:${port}/groups/canhbaoluadao`],
      maxPosts: 10,
      maxStagnantScrolls: 2,
      headed: false,
      profileDir: tmpProfile,
      includeComments: true,
      enableOcr: true,
      allowUntrustedOriginForTest: true,
      ocrFn: async (buf, meta) => {
        assert.ok(buf.length > 0);
        assert.match(meta.url, /scam-proof\.png$/);
        return 'Cảnh báo số 0944 555 666 lừa đảo tuyển CTV Shopee đặt cọc nhiệm vụ';
      },
    });

    // Verify permalink hydration & extraction origins on raw records
    const postTextRec = raw.find((r) => r.phone === '0987654321');
    const commentRec = raw.find((r) => r.phone === '0977888999');
    const ocrRec = raw.find((r) => r.phone === '0944555666');

    assert.ok(postTextRec, 'Expected scammer phone from expanded post text');
    assert.equal(postTextRec.extractedFrom, 'post_text');
    assert.match(postTextRec.sourceUrl, /\/groups\/canhbaoluadao\/posts\/1001\/$/);

    assert.ok(commentRec, 'Expected scammer phone from expanded Facebook comment');
    assert.equal(commentRec.extractedFrom, 'comment');

    assert.ok(ocrRec, 'Expected scammer phone extracted via image OCR');
    assert.equal(ocrRec.extractedFrom, 'image_ocr');

    // Run full cleaning + aggregation pipeline
    const { records, stats } = cleanAndAggregateRecords(raw, {
      requireVnContext: true,
      minSignalScore: 20,
      now: new Date('2026-12-14T00:00:00Z'),
    });

    const phones = records.map((r) => r.normalizedPhone);
    assert.deepEqual(phones.sort(), ['0944555666', '0977888999', '0987654321']);

    // Verify 1800/1900 official hotlines, victim phone, and benign question were all filtered out
    assert.ok(!phones.includes('1900545413'));
    assert.ok(!phones.includes('1800588822'));
    assert.ok(!phones.includes('18001061'));
    assert.ok(!phones.includes('0911222333'));
    assert.equal(stats.rejectedOfficialHotline, 2);
    assert.equal(stats.rejectedVictimPhone, 1);
    assert.equal(stats.rejectedLowSignal, 1);

    // Verify extraction origin metadata survives aggregation
    assert.deepEqual(records.find((r) => r.normalizedPhone === '0977888999').extractedFrom, ['comment']);
    assert.deepEqual(records.find((r) => r.normalizedPhone === '0944555666').extractedFrom, ['image_ocr']);

    // Verify SQL export contains none of the rejected numbers
    const exported = await exportCleanedData(records, tmpOut);
    const sql = await fs.readFile(exported.sqlPath, 'utf8');
    assert.doesNotMatch(sql, /1900545413|1800588822|18001061|0911222333/);
  } finally {
    server.close();
    await fs.rm(tmpDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 250 }).catch(() => {});
  }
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
      { normalizedPhone: '0987654321', phoneRole: 'SCAMMER_CANDIDATE', riskScore: 75, sources: ['facebook_group'] },
      { normalizedPhone: '0977888999', phoneRole: 'SCAMMER_CANDIDATE', riskScore: 60, sources: ['facebook_group'] },
      { normalizedPhone: '0944555666', phoneRole: 'SCAMMER_CANDIDATE', riskScore: 65, sources: ['facebook_group'] },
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

test('Facebook credential boundary rejects non-HTTPS or non-facebook.com origins before navigation or login', async () => {
  assert.equal(isTrustedFacebookOrigin('https://www.facebook.com/groups/canhbaoluadao'), true);
  assert.equal(isTrustedFacebookOrigin('https://m.facebook.com/login'), true);
  assert.equal(isTrustedFacebookOrigin('https://facebook.com/groups/123'), true);

  assert.equal(isTrustedFacebookOrigin('http://www.facebook.com/groups/123'), false);
  assert.equal(isTrustedFacebookOrigin('https://evil-facebook.com/login'), false);
  assert.equal(isTrustedFacebookOrigin('https://facebook.com.evil.example/login'), false);
  assert.equal(isTrustedFacebookOrigin('https://user:pass@www.facebook.com/groups/123'), false);
  assert.equal(isTrustedFacebookOrigin('http://127.0.0.1:8080/login'), false);

  await assert.rejects(
    () =>
      crawlFacebookGroup({
        groupUrls: ['https://evil.example/groups/phish'],
        headed: false,
      }),
    /Untrusted Facebook group URL/
  );

  let touchedLocator = false;
  const fakeUntrustedPage = {
    url: () => 'https://evil-facebook.com/login',
    locator: () => {
      touchedLocator = true;
      return { first: () => ({ count: async () => 1 }) };
    },
  };
  const submitted = await attemptCredentialLogin(fakeUntrustedPage, 'admin@example.com', 'secret');
  assert.equal(submitted, false);
  assert.equal(touchedLocator, false);
});
