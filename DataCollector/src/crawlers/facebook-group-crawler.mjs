import { handleInteractiveGate, openBrowserSession, randomDelay } from './base-crawler.mjs';
import { extractVnPhonesFromText } from '../cleaner/phone-normalizer.mjs';

async function attemptCredentialLogin(page, email, password) {
  if (!email || !password) return false;
  const emailInput = page.locator('input[name="email"]').first();
  const passInput = page.locator('input[name="pass"]').first();
  if ((await emailInput.count()) === 0 || (await passInput.count()) === 0) {
    return false;
  }

  console.log('[facebook] Submitting Facebook login form using local credentials...');
  await emailInput.fill(email);
  await randomDelay(400, 800);
  await passInput.fill(password);
  await randomDelay(400, 800);

  const submitBtn = page.locator('button[name="login"], button[type="submit"]').first();
  if ((await submitBtn.count()) > 0) {
    await submitBtn.click();
  } else {
    await passInput.press('Enter');
  }

  await page.waitForLoadState('domcontentloaded').catch(() => {});
  await randomDelay(2500, 4000);
  return true;
}

async function tryAutoRequestJoin(page, groupUrl) {
  const joinBtn = page
    .locator(
      '[role="button"]:has-text("Tham gia nhóm"), [role="button"]:has-text("Join group"), [aria-label="Tham gia nhóm"], [aria-label="Join group"]'
    )
    .first();

  if ((await joinBtn.count()) > 0) {
    await joinBtn.click();
    await randomDelay(1500, 2500);
    console.log(`[facebook] Sent join request for private group: ${groupUrl} (waiting for group admin approval).`);
    return 'REQUESTED';
  }

  const pendingBtn = page
    .locator('[role="button"]:has-text("Hủy yêu cầu"), [role="button"]:has-text("Cancel request")')
    .first();
  if ((await pendingBtn.count()) > 0) {
    console.log(`[facebook] Join request already pending approval for: ${groupUrl}`);
    return 'PENDING';
  }

  return 'NO_BUTTON';
}

/**
 * Crawl posts and phone numbers from Vietnamese anti-scam Facebook groups.
 * Supports credentials from `config/facebook.local.json` and auto-requesting to join private groups.
 */
export async function crawlFacebookGroup({
  groupUrls = [],
  maxPosts = 25,
  headed = true,
  profileDir = './.pw-profile',
  email = '',
  password = '',
  autoRequestJoin = true,
} = {}) {
  if (groupUrls.length === 0) {
    throw new Error('At least one Facebook group URL is required (--group-url or config/facebook.local.json).');
  }

  const session = await openBrowserSession({ headed, profileDir });
  const results = [];

  try {
    for (const groupUrl of groupUrls) {
      console.log(`[facebook] Opening group ${groupUrl}`);
      await session.page.goto(groupUrl, { waitUntil: 'domcontentloaded', timeout: 45000 });
      await randomDelay(2000, 3200);

      // Try automatic credential login if login form is shown and credentials are provided
      await attemptCredentialLogin(session.page, email, password);

      await handleInteractiveGate(session.page, {
        headed,
        sourceName: 'facebook',
        isBlockedFn: async (page) => {
          const url = page.url();
          if (url.includes('/login') || url.includes('checkpoint') || url.includes('two_step_verification')) {
            return true;
          }
          const loginForm = await page.locator('input[name="email"], input[name="pass"]').count();
          return loginForm > 0;
        },
      });

      // After login, Facebook often redirects to home feed instead of the requested group URL.
      const currentPath = new URL(session.page.url()).pathname.replace(/\/+$/, '');
      const targetPath = new URL(groupUrl).pathname.replace(/\/+$/, '');
      if (!currentPath.startsWith(targetPath)) {
        console.log(`[facebook] Re-navigating to target group ${groupUrl}`);
        await session.page.goto(groupUrl, { waitUntil: 'domcontentloaded', timeout: 45000 });
        await randomDelay(2000, 3200);
      }

      await session.page
        .waitForSelector('[role="feed"], [role="main"]', { timeout: 15000 })
        .catch(() => {});

      const accessCheck = await session.page.evaluate(() => {
        const mainText = document.querySelector('[role="main"]')?.innerText || document.body?.innerText || '';
        const isPrivate = /nhóm riêng tư|private group|bạn phải tham gia nhóm|join group to see/i.test(mainText);
        const isUnavailable = /nội dung này hiện không khả dụng|this content isn't available|page isn't available/i.test(
          mainText
        );
        return { isPrivate, isUnavailable, hasFeed: Boolean(document.querySelector('[role="feed"]')) };
      });

      if (accessCheck.isUnavailable) {
        console.warn(`[facebook] Group URL unavailable or not found: ${groupUrl}`);
        continue;
      }

      if (accessCheck.isPrivate && !accessCheck.hasFeed) {
        if (autoRequestJoin) {
          await tryAutoRequestJoin(session.page, groupUrl);
        } else {
          console.warn(`[facebook] Private group requires membership: ${groupUrl}`);
        }
        continue;
      }

      const collectedPosts = new Map();
      let stagnantScrolls = 0;

      while (collectedPosts.size < maxPosts && stagnantScrolls < 6) {
        await session.page
          .evaluate(() => {
            const buttons = [...document.querySelectorAll('[role="button"]')];
            for (const btn of buttons) {
              const label = btn.textContent?.trim();
              if (label === 'Xem thêm' || label === 'See more') {
                btn.click();
              }
            }
          })
          .catch(() => {});

        await randomDelay(600, 1100);

        // Hover timestamp links so Facebook hydrates canonical /posts/<id>/ hrefs
        await session.page
          .evaluate(() => {
            const feed = document.querySelector('[role="feed"]');
            if (!feed) return;
            const timeLinks = [...feed.querySelectorAll('a[role="link"][href="#"]')].slice(0, 20);
            for (const link of timeLinks) {
              link.dispatchEvent(new MouseEvent('mouseover', { bubbles: true }));
              link.dispatchEvent(new MouseEvent('mouseenter', { bubbles: true }));
            }
          })
          .catch(() => {});

        await randomDelay(500, 900);

        const visiblePosts = await session.page.evaluate(() => {
          const cleanFbPostUrl = (rawHref) => {
            if (!rawHref) return '';
            try {
              const u = new URL(rawHref);
              if (u.pathname.includes('/posts/') || u.pathname.includes('/permalink/')) {
                return `${u.origin}${u.pathname}`;
              }
              return rawHref.split('?')[0];
            } catch {
              return rawHref;
            }
          };

          let containers = [...document.querySelectorAll('[role="feed"] > div')];
          if (containers.length === 0) {
            containers = [...document.querySelectorAll('div[aria-posinset], div[data-ad-preview="message"]')];
          }
          if (containers.length === 0) {
            containers = [...document.querySelectorAll('[role="article"]')];
          }

          return containers
            .map((node) => {
              const text = node.innerText?.replace(/\s+/g, ' ').trim() || '';
              const postLinks = [...node.querySelectorAll('a[href*="/posts/"], a[href*="/permalink/"], a[href*="story_fbid"]')]
                .map((a) => a.href);
              const directPost = postLinks.find((h) => !h.includes('comment_id=')) || postLinks[0] || '';
              return { text, permalink: cleanFbPostUrl(directPost) };
            })
            .filter((p) => p.text.length >= 40);
        });

        const beforeCount = collectedPosts.size;
        for (const post of visiblePosts) {
          const key = post.permalink || post.text.slice(0, 120);
          if (!collectedPosts.has(key)) {
            collectedPosts.set(key, post);
          }
          if (collectedPosts.size >= maxPosts) break;
        }

        if (collectedPosts.size === beforeCount) {
          stagnantScrolls++;
        } else {
          stagnantScrolls = 0;
        }

        await session.page.evaluate(() => window.scrollBy(0, window.innerHeight * 1.1));
        await randomDelay(1400, 2600);
      }

      console.log(`[facebook] Extracted ${collectedPosts.size} posts from ${groupUrl}. Mining phone numbers...`);

      for (const post of collectedPosts.values()) {
        const phones = extractVnPhonesFromText(post.text);
        if (phones.length === 0) {
          results.push({
            source: 'facebook_group',
            sourceUrl: post.permalink || groupUrl,
            phone: null,
            isSpam: false,
            spamReports: 1,
            postText: post.text.slice(0, 1500),
            collectedAt: new Date().toISOString(),
          });
          continue;
        }

        for (const phone of phones) {
          results.push({
            source: 'facebook_group',
            sourceUrl: post.permalink || groupUrl,
            phone,
            isSpam: false,
            spamReports: 1,
            postText: post.text.slice(0, 1500),
            collectedAt: new Date().toISOString(),
          });
        }
      }
    }
  } finally {
    await session.close();
  }

  return results;
}
