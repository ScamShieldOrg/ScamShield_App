import { handleInteractiveGate, openBrowserSession, randomDelay } from './base-crawler.mjs';
import { normalizeVnPhone } from '../cleaner/phone-normalizer.mjs';

/**
 * Crawl phone number reputation & spam reports from Truecaller (https://www.truecaller.com/search/vn/<phone>).
 * Note: Truecaller usually requires a signed-in Google/Microsoft session via `--headed --profile`.
 */
export async function crawlTruecaller({ phones = [], headed = false, profileDir = './.pw-profile', country = 'vn' } = {}) {
  const normalizedTargets = [...new Set(phones.map((p) => normalizeVnPhone(p)).filter(Boolean))];
  if (normalizedTargets.length === 0) {
    throw new Error('No valid Vietnamese phone numbers provided for Truecaller crawl.');
  }

  const session = await openBrowserSession({ headed, profileDir });
  const results = [];

  try {
    for (const phone of normalizedTargets) {
      const url = `https://www.truecaller.com/search/${country}/${encodeURIComponent(phone)}`;
      console.log(`[truecaller] Checking ${phone} -> ${url}`);

      await session.page.goto(url, { waitUntil: 'domcontentloaded', timeout: 45000 });
      await randomDelay(1500, 2600);

      await handleInteractiveGate(session.page, {
        headed,
        sourceName: 'truecaller',
        isBlockedFn: async (page) => {
          const currentUrl = page.url();
          if (currentUrl.includes('/auth/sign-in') || currentUrl.includes('accounts.google.com')) {
            return true;
          }
          const bodyText = await page.locator('body').innerText().catch(() => '');
          return /sign in to view|captcha|verify you are human|unusual traffic/i.test(bodyText);
        },
      });

      const extracted = await session.page.evaluate(() => {
        const bodyText = document.body?.innerText || '';
        const h1 = document.querySelector('h1')?.textContent?.trim() || '';
        const spamMatch = bodyText.match(/(\d+)\s*(?:spam\s*reports?|báo cáo spam|người báo cáo)/i);
        const isSpam = /spam|scam|fraud|telemarketer|lừa đảo|làm phiền/i.test(bodyText);

        // Attempt to read structured profile fields if present
        const carrierEl = document.querySelector('[data-testid="carrier"], .carrier, [class*="Carrier"]');
        const locationEl = document.querySelector('[data-testid="location"], .location, [class*="Address"]');
        const tagEls = [...document.querySelectorAll('[class*="tag"], [class*="Tag"], [class*="badge"]')];
        const tags = tagEls
          .map((el) => el.textContent?.trim())
          .filter((t) => t && t.length > 1 && t.length < 60);

        return {
          callerName: h1,
          isSpam,
          spamReports: spamMatch ? Number(spamMatch[1]) : isSpam ? 1 : 0,
          carrier: carrierEl?.textContent?.trim() || '',
          location: locationEl?.textContent?.trim() || '',
          tags: [...new Set(tags)].slice(0, 10),
          snippet: bodyText.replace(/\s+/g, ' ').trim().slice(0, 500),
        };
      });

      results.push({
        source: 'truecaller',
        sourceUrl: url,
        phone,
        callerName: extracted.callerName,
        isSpam: extracted.isSpam,
        spamReports: extracted.spamReports,
        carrier: extracted.carrier,
        location: extracted.location,
        tags: extracted.tags,
        description: extracted.snippet,
        collectedAt: new Date().toISOString(),
      });

      await randomDelay(1800, 3500);
    }
  } finally {
    await session.close();
  }

  return results;
}
