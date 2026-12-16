import { handleInteractiveGate, openBrowserSession, randomDelay } from './base-crawler.mjs';
import { extractVnPhonesFromText } from '../cleaner/phone-normalizer.mjs';

/**
 * Built-in presets for Vietnamese community anti-scam & phone lookup websites.
 * Users can also pass any custom URL via `--url <url>`.
 */
export const VN_WEB_PRESETS = {
  chongluadao: {
    name: 'chongluadao.vn',
    buildUrl: (query) =>
      query ? `https://chongluadao.vn/?s=${encodeURIComponent(query)}` : 'https://chongluadao.vn/posts',
    itemSelector: 'article, .post, .scam-item, .entry, table tr',
    detailLinkSelector: 'article a[href*="chongluadao.vn"], .post a[href], h2 a, h3 a',
  },
  tinnhiemmang: {
    name: 'tinnhiemmang.vn',
    buildUrl: (query) =>
      query
        ? `https://tinnhiemmang.vn/tim-kiem?q=${encodeURIComponent(query)}`
        : 'https://tinnhiemmang.vn/canh-bao-lua-dao',
    itemSelector: 'article, .news-item, .card, .list-item, table tr',
    detailLinkSelector: 'a[href*="/canh-bao-"], a[href*="/tin-tuc/"], article a, .card a',
  },
  'tinnhiemmang-blacklist': {
    name: 'tinnhiemmang.vn/website-lua-dao',
    buildUrl: (query) =>
      query
        ? `https://tinnhiemmang.vn/website-lua-dao?search=${encodeURIComponent(query)}`
        : 'https://tinnhiemmang.vn/website-lua-dao',
    itemSelector: 'table tr, .list-item, .card, ul li',
    detailLinkSelector: '',
    isBlacklistTable: true,
  },
  checkscam: {
    name: 'checkscam.vn',
    buildUrl: (query) =>
      query ? `https://checkscam.vn/?s=${encodeURIComponent(query)}` : 'https://checkscam.vn/',
    itemSelector: 'article, .post-item, .scam-list-item, .entry, table tr',
    detailLinkSelector: 'article a, .post-item a, h2 a, h3 a',
  },
  sodienthoai: {
    name: 'sodienthoai.org',
    buildUrl: (query) =>
      query ? `https://sodienthoai.org/tim-kiem/${encodeURIComponent(query)}` : 'https://sodienthoai.org/',
    itemSelector: 'article, .comment, .review, .phone-item, .card, table tr',
    detailLinkSelector: 'article a, .phone-item a',
  },
};

function isCloudflareOrBotBlock(title, bodyText) {
  const combined = `${title || ''}\n${bodyText || ''}`;
  return /attention required!\s*\|\s*cloudflare|sorry,\s*you have been blocked|just a moment\.\.\.|verify you are human|cf-challenge/i.test(
    combined
  );
}

/**
 * Crawl Vietnamese scam phone websites / community lookup pages using Playwright.
 */
export async function crawlVnScamWeb({
  site = 'custom',
  urls = [],
  queries = [],
  headed = false,
  profileDir = null,
  maxScrolls = 3,
  followLinks = true,
  maxDetailPages = 8,
  includeArticles = false,
} = {}) {
  const targetUrls = [];

  if (urls.length > 0) {
    targetUrls.push(...urls);
  } else if (VN_WEB_PRESETS[site]) {
    const preset = VN_WEB_PRESETS[site];
    if (queries.length > 0) {
      for (const q of queries) targetUrls.push(preset.buildUrl(q));
    } else {
      targetUrls.push(preset.buildUrl(''));
    }
  } else {
    throw new Error(
      `Unknown site preset "${site}". Use one of: ${Object.keys(VN_WEB_PRESETS).join(', ')} or pass --url.`
    );
  }

  const preset = VN_WEB_PRESETS[site];
  const itemSelector = preset?.itemSelector || 'article, .post, .comment, .review, .card, li, table tr';
  const detailLinkSelector = preset?.detailLinkSelector || 'article a, h2 a, h3 a';
  const sourceName = preset?.name || site;

  const session = await openBrowserSession({ headed, profileDir });
  const results = [];
  const seenPairs = new Set();

  function addPhoneRecords(phones, text, sourceUrl) {
    for (const phone of phones) {
      // Skip numbers that appear next to website contact/footer/tax metadata
      const idx = text.indexOf(phone.slice(-6));
      const windowText = idx >= 0 ? text.slice(Math.max(0, idx - 60), idx + 80).toLowerCase() : '';
      if (/contact@|email:|mã số thuế|mst:|tòa soạn|trụ sở|hotline hỗ trợ/.test(windowText)) {
        continue;
      }

      const key = `${phone}::${text.slice(0, 80)}`;
      if (seenPairs.has(key)) continue;
      seenPairs.add(key);

      results.push({
        source: sourceName,
        sourceUrl,
        phone,
        isSpam: Boolean(preset?.isBlacklistTable),
        spamReports: 1,
        description: text.slice(0, 600),
        collectedAt: new Date().toISOString(),
      });
    }
  }

  try {
    for (const url of targetUrls) {
      console.log(`[vn-web:${sourceName}] Visiting ${url}`);
      await session.page.goto(url, { waitUntil: 'domcontentloaded', timeout: 45000 });
      await randomDelay(1200, 2200);

      await handleInteractiveGate(session.page, {
        headed,
        sourceName: `vn-web:${sourceName}`,
        isBlockedFn: async (page) => {
          const title = await page.title().catch(() => '');
          const text = await page.locator('body').innerText().catch(() => '');
          return isCloudflareOrBotBlock(title, text);
        },
      });

      for (let i = 0; i < maxScrolls; i++) {
        await session.page.evaluate(() => window.scrollBy(0, window.innerHeight * 0.85));
        await randomDelay(600, 1200);
      }

      const pageData = await session.page.evaluate(
        ({ selector, linkSelector }) => {
          const isInChrome = (el) => Boolean(el.closest('header, footer, nav'));
          const nodes = [...document.querySelectorAll(selector)].filter((el) => !isInChrome(el));
          const blocks = nodes
            .map((el) => ({
              text: el.innerText?.replace(/\s+/g, ' ').trim() || '',
              link: el.querySelector('a')?.href || '',
            }))
            .filter((item) => item.text.length >= 15);

          if (blocks.length === 0) {
            const mainEl = document.querySelector('main, article, .content, #content') || document.body;
            if (mainEl?.innerText) {
              blocks.push({ text: mainEl.innerText.replace(/\s+/g, ' ').trim(), link: '' });
            }
          }

          const detailLinks = [...document.querySelectorAll(linkSelector)]
            .map((a) => a.href)
            .filter((href) => href && href.startsWith('http'));

          return {
            blocks: blocks.slice(0, 200),
            detailLinks: [...new Set(detailLinks)],
          };
        },
        { selector: itemSelector, linkSelector: detailLinkSelector }
      );

      for (const block of pageData.blocks) {
        if (preset?.isBlacklistTable) {
          const domainMatch = block.text.match(/^([a-z0-9][a-z0-9.-]+\.[a-z]{2,})\s+Đã phát hiện ngày\s+(\d{2}\/\d{2}\/\d{4})\s+(.+?)\s+(Đang xử lý|Đã xử lý|Đang xác minh|Đang chờ)$/i);
          if (domainMatch) {
            const [, domain, detectedDate, impersonatedOrg, status] = domainMatch;
            const [dd, mm, yyyy] = detectedDate.split('/');
            const reportedAt = `${yyyy}-${mm}-${dd}T00:00:00.000Z`;
            const key = `URL::${domain.toLowerCase()}`;
            if (!seenPairs.has(key)) {
              seenPairs.add(key);
              results.push({
                source: sourceName,
                sourceUrl: url,
                indicatorType: 'URL',
                url: domain.toLowerCase(),
                callerName: `Giả mạo ${impersonatedOrg}`,
                isSpam: true,
                spamReports: 1,
                description: `Domain giả mạo ${impersonatedOrg} (phát hiện ${detectedDate}, trạng thái: ${status})`,
                reportedAt,
                collectedAt: new Date().toISOString(),
              });
            }
          }
        }
        const phones = extractVnPhonesFromText(block.text);
        addPhoneRecords(phones, block.text, block.link || url);
      }

      // If listing page had few/no phone numbers directly, follow top detail article links
      if (followLinks && pageData.detailLinks.length > 0) {
        const origin = new URL(url).origin;
        const candidates = pageData.detailLinks
          .filter((href) => href.startsWith(origin) && href !== url)
          .slice(0, maxDetailPages);

        for (const detailUrl of candidates) {
          try {
            console.log(`[vn-web:${sourceName}] Following detail page ${detailUrl}`);
            await session.page.goto(detailUrl, { waitUntil: 'domcontentloaded', timeout: 30000 });
            await randomDelay(800, 1500);

            const detailText = await session.page.evaluate(() => {
              const main = document.querySelector('article, main, .post-content, .entry-content, #content') || document.body;
              return main?.innerText?.replace(/\s+/g, ' ').trim() || '';
            });

            const phones = extractVnPhonesFromText(detailText);
            addPhoneRecords(phones, detailText, detailUrl);

            if (includeArticles && phones.length === 0 && detailText.length > 80) {
              results.push({
                source: sourceName,
                sourceUrl: detailUrl,
                phone: null,
                isSpam: false,
                spamReports: 1,
                description: detailText.slice(0, 1200),
                collectedAt: new Date().toISOString(),
              });
            }
          } catch (err) {
            console.warn(`[vn-web:${sourceName}] Skipped ${detailUrl}: ${err.message}`);
          }
        }
      }

      await randomDelay(1000, 2000);
    }
  } finally {
    await session.close();
  }

  return results;
}
