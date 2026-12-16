import { handleInteractiveGate, openBrowserSession, randomDelay } from './base-crawler.mjs';
import { extractVnPhonesFromText } from '../cleaner/phone-normalizer.mjs';
import { extractTextFromImages, isTesseractAvailable } from '../cleaner/ocr-client.mjs';

export function isTrustedFacebookOrigin(rawUrl) {
  if (!rawUrl || typeof rawUrl !== 'string') return false;
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol !== 'https:') return false;
    if (parsed.username || parsed.password) return false;
    const host = parsed.hostname.toLowerCase();
    return host === 'facebook.com' || host.endsWith('.facebook.com');
  } catch {
    return false;
  }
}

export async function attemptCredentialLogin(page, email, password) {
  if (!email || !password) return false;
  const currentUrl = typeof page.url === 'function' ? page.url() : '';
  if (!isTrustedFacebookOrigin(currentUrl)) {
    console.warn(`[facebook] Refusing to submit credentials on untrusted origin: ${currentUrl || '<empty>'}`);
    return false;
  }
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
 * Crawl posts, comments, screenshot OCR text, and phone numbers from Vietnamese anti-scam Facebook groups.
 * Supports credentials from `config/facebook.local.json`, auto-requesting private group membership,
 * comment expansion, and optional Tesseract/custom image OCR for image-only scam reports.
 */
export async function crawlFacebookGroup({
  groupUrls = [],
  maxPosts = 25,
  maxStagnantScrolls = 6,
  headed = true,
  profileDir = './.pw-profile',
  email = '',
  password = '',
  autoRequestJoin = true,
  includeComments = true,
  maxCommentsPerPost = 10,
  enableOcr = true,
  ocrAllImages = false,
  maxImagesPerPost = 3,
  ocrFn = null,
  ocrOptions = {},
  allowUntrustedOriginForTest = false,
} = {}) {
  if (groupUrls.length === 0) {
    throw new Error('At least one Facebook group URL is required (--group-url or config/facebook.local.json).');
  }

  if (!allowUntrustedOriginForTest) {
    for (const groupUrl of groupUrls) {
      if (!isTrustedFacebookOrigin(groupUrl)) {
        throw new Error(`Untrusted Facebook group URL (must use https:// and a facebook.com host): ${groupUrl}`);
      }
    }
  }

  let canRunOcr = false;
  if (enableOcr) {
    if (typeof ocrFn === 'function') {
      canRunOcr = true;
    } else {
      canRunOcr = await isTesseractAvailable(ocrOptions.executable);
      if (!canRunOcr) {
        console.warn('[facebook][ocr] Local Tesseract CLI not found; image OCR will be skipped.');
      }
    }
  }

  const session = await openBrowserSession({ headed, profileDir });
  const results = [];

  const fetchImageBuffer = async (imgUrl) => {
    const res = await session.page.request.get(imgUrl, { timeout: 15000 });
    if (!res.ok()) return null;
    const buffer = await res.body();
    const contentType = res.headers()['content-type'] || '';
    return { buffer, contentType };
  };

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

      while (collectedPosts.size < maxPosts && stagnantScrolls < maxStagnantScrolls) {
        // Expand truncated posts ("Xem thêm" / "See more") and optionally expand comments
        await session.page
          .evaluate((expandComments) => {
            const buttons = [...document.querySelectorAll('[role="button"]')];
            let commentClicks = 0;
            for (const btn of buttons) {
              const label = btn.textContent?.trim() || '';
              if (label === 'Xem thêm' || label === 'See more') {
                btn.click();
              } else if (
                expandComments &&
                commentClicks < 8 &&
                /^(?:xem\s+thêm\s+bình\s+luận|xem\s+bình\s+luận\s+trước|xem\s+tất\s+cả\s+\d*\s*bình\s+luận|view\s+more\s+comments|view\s+previous\s+comments|view\s+all\s+\d*\s*comments)/i.test(
                  label
                )
              ) {
                btn.click();
                commentClicks++;
              }
            }
          }, includeComments)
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

        const visiblePosts = await session.page.evaluate(
          ({ extractComments, maxComments, maxImages }) => {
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

            const isCommentNode = (el) => {
              const aria = el.getAttribute('aria-label') || '';
              if (/bình luận|comment|phản hồi|reply/i.test(aria)) return true;
              if (el.hasAttribute('data-comment-id')) return true;
              if (el.querySelector('a[href*="comment_id="]')) return true;
              return false;
            };

            const isContentImage = (img) => {
              const src = img.currentSrc || img.src || '';
              if (!src || src.startsWith('data:image/svg')) return false;
              if (/emoji\.php|images\/emoji|static\.xx\.fbcdn\.net\/rsrc/i.test(src)) return false;
              const rect = img.getBoundingClientRect();
              const w = rect.width || img.width || img.naturalWidth || 0;
              const h = rect.height || img.height || img.naturalHeight || 0;
              if (w > 0 && h > 0 && w < 120 && h < 120) return false;
              return true;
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
                const commentNodes = extractComments
                  ? [...node.querySelectorAll('[role="article"], [data-comment-id], .fb-comment')].filter(
                      (el) => el !== node && isCommentNode(el)
                    )
                  : [];

                const comments = [];
                const seenCommentText = new Set();
                for (const cNode of commentNodes) {
                  const cText = cNode.innerText?.replace(/\s+/g, ' ').trim() || '';
                  if (cText.length >= 10 && !seenCommentText.has(cText)) {
                    seenCommentText.add(cText);
                    comments.push(cText.slice(0, 600));
                  }
                  if (comments.length >= maxComments) break;
                }

                // Build main post text excluding comment nodes so post body stays cleanly separated
                let postText = '';
                if (commentNodes.length > 0) {
                  const clone = node.cloneNode(true);
                  const cloneComments = [
                    ...clone.querySelectorAll('[role="article"], [data-comment-id], .fb-comment'),
                  ].filter((el) => el !== clone && isCommentNode(el));
                  for (const cc of cloneComments) cc.remove();
                  postText = clone.innerText?.replace(/\s+/g, ' ').trim() || clone.textContent?.replace(/\s+/g, ' ').trim() || '';
                } else {
                  postText = node.innerText?.replace(/\s+/g, ' ').trim() || '';
                }

                const postLinks = [
                  ...node.querySelectorAll('a[href*="/posts/"], a[href*="/permalink/"], a[href*="story_fbid"]'),
                ].map((a) => a.href);
                const directPost = postLinks.find((h) => !h.includes('comment_id=')) || postLinks[0] || '';

                const imageUrls = [...node.querySelectorAll('img')]
                  .filter(isContentImage)
                  .map((img) => img.currentSrc || img.src)
                  .filter(Boolean);

                return {
                  text: postText,
                  comments,
                  imageUrls: [...new Set(imageUrls)].slice(0, maxImages),
                  permalink: cleanFbPostUrl(directPost),
                };
              })
              .filter((p) => p.text.length >= 40 || p.comments.length > 0 || p.imageUrls.length > 0);
          },
          { extractComments: includeComments, maxComments: maxCommentsPerPost, maxImages: maxImagesPerPost }
        );

        const beforeCount = collectedPosts.size;
        for (const post of visiblePosts) {
          const key = post.permalink || post.text.slice(0, 120);
          const existing = collectedPosts.get(key);
          if (!existing) {
            collectedPosts.set(key, post);
          } else {
            // Merge any newly expanded comments or longer expanded post text
            if (post.text.length > existing.text.length) existing.text = post.text;
            const mergedComments = new Set([...existing.comments, ...post.comments]);
            existing.comments = [...mergedComments].slice(0, maxCommentsPerPost);
            const mergedImgs = new Set([...existing.imageUrls, ...post.imageUrls]);
            existing.imageUrls = [...mergedImgs].slice(0, maxImagesPerPost);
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
        const postPhones = extractVnPhonesFromText(post.text);
        const commentPhoneEntries = [];
        const seenInPost = new Set(postPhones);

        if (includeComments && Array.isArray(post.comments)) {
          for (const commentText of post.comments) {
            for (const phone of extractVnPhonesFromText(commentText)) {
              if (!seenInPost.has(phone)) {
                seenInPost.add(phone);
                commentPhoneEntries.push({ phone, commentText });
              }
            }
          }
        }

        // Run OCR on post images when enabled (for posts with no text phones, or all images if ocrAllImages=true)
        let ocrSnippets = [];
        const ocrPhones = [];
        if (canRunOcr && post.imageUrls.length > 0 && (ocrAllImages || postPhones.length === 0)) {
          ocrSnippets = await extractTextFromImages({
            imageUrls: post.imageUrls,
            fetchBuffer: fetchImageBuffer,
            ocrFn,
            maxImages: maxImagesPerPost,
            ocrOptions,
          });
          for (const snippet of ocrSnippets) {
            for (const phone of extractVnPhonesFromText(snippet)) {
              if (!seenInPost.has(phone)) {
                seenInPost.add(phone);
                ocrPhones.push({ phone, ocrSnippet: snippet });
              }
            }
          }
        }

        const ocrCombined = ocrSnippets.join(' | ');
        const basePostText = post.text.slice(0, 1500);
        const nowIso = new Date().toISOString();

        for (const phone of postPhones) {
          results.push({
            source: 'facebook_group',
            sourceUrl: post.permalink || groupUrl,
            phone,
            isSpam: false,
            spamReports: 1,
            extractedFrom: 'post_text',
            postText: basePostText,
            comments: post.comments,
            ...(ocrCombined ? { ocrText: ocrCombined.slice(0, 1000) } : {}),
            collectedAt: nowIso,
          });
        }

        for (const { phone, commentText } of commentPhoneEntries) {
          results.push({
            source: 'facebook_group',
            sourceUrl: post.permalink || groupUrl,
            phone,
            isSpam: false,
            spamReports: 1,
            extractedFrom: 'comment',
            postText: basePostText,
            description: commentText,
            comments: [commentText],
            collectedAt: nowIso,
          });
        }

        for (const { phone, ocrSnippet } of ocrPhones) {
          results.push({
            source: 'facebook_group',
            sourceUrl: post.permalink || groupUrl,
            phone,
            isSpam: false,
            spamReports: 1,
            extractedFrom: 'image_ocr',
            postText: `${basePostText} | [OCR] ${ocrSnippet}`.slice(0, 1500),
            ocrText: ocrSnippet.slice(0, 1000),
            comments: post.comments,
            collectedAt: nowIso,
          });
        }

        if (postPhones.length === 0 && commentPhoneEntries.length === 0 && ocrPhones.length === 0) {
          results.push({
            source: 'facebook_group',
            sourceUrl: post.permalink || groupUrl,
            phone: null,
            isSpam: false,
            spamReports: 1,
            postText: basePostText,
            comments: post.comments,
            ...(ocrCombined ? { ocrText: ocrCombined.slice(0, 1000) } : {}),
            collectedAt: nowIso,
          });
        }
      }
    }
  } finally {
    await session.close();
  }

  return results;
}
