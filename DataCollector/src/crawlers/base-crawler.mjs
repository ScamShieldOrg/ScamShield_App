import fsSync from 'node:fs';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { chromium } from 'playwright';

function resolveChromiumExecutable(headed) {
  const defaultPath = chromium.executablePath();
  if (defaultPath && fsSync.existsSync(defaultPath)) {
    return undefined;
  }

  const cacheDir =
    process.env.PLAYWRIGHT_BROWSERS_PATH ||
    path.join(os.homedir(), 'AppData', 'Local', 'ms-playwright');

  if (!fsSync.existsSync(cacheDir)) return undefined;

  const entries = fsSync.readdirSync(cacheDir);
  const prefixes = headed ? ['chromium-', 'chromium_headless_shell-'] : ['chromium_headless_shell-', 'chromium-'];
  for (const prefix of prefixes) {
    const match = entries.find((e) => e.startsWith(prefix));
    if (!match) continue;
    const candidates = [
      path.join(cacheDir, match, 'chrome-win64', 'chrome.exe'),
      path.join(cacheDir, match, 'chrome-headless-shell-win64', 'chrome-headless-shell.exe'),
      path.join(cacheDir, match, 'chrome-linux', 'chrome'),
    ];
    for (const candidate of candidates) {
      if (fsSync.existsSync(candidate)) return candidate;
    }
  }
  return undefined;
}

/**
 * Sleep for a randomized duration to mimic natural browsing cadence.
 */
export async function randomDelay(minMs = 1200, maxMs = 2800) {
  const ms = Math.floor(Math.random() * (maxMs - minMs + 1)) + minMs;
  await new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Launch a Playwright Chromium browser context.
 * When `profileDir` is provided, uses a persistent context so user logins (e.g. Truecaller, Facebook) are preserved.
 */
export async function openBrowserSession({ headed = false, profileDir = null, slowMo = 0 } = {}) {
  const executablePath = resolveChromiumExecutable(headed);
  const launchOptions = {
    headless: !headed,
    ...(executablePath ? { executablePath } : {}),
    slowMo,
    locale: 'vi-VN',
    timezoneId: 'Asia/Ho_Chi_Minh',
    viewport: { width: 1366, height: 900 },
    args: [
      '--disable-blink-features=AutomationControlled',
      '--no-sandbox',
      '--disable-setuid-sandbox',
      '--disable-dev-shm-usage',
    ],
  };

  if (profileDir) {
    const resolvedDir = path.resolve(profileDir);
    await fs.mkdir(resolvedDir, { recursive: true });
    const context = await chromium.launchPersistentContext(resolvedDir, launchOptions);
    const page = context.pages()[0] || (await context.newPage());
    return {
      context,
      page,
      close: async () => context.close(),
    };
  }

  const browser = await chromium.launch(launchOptions);
  const context = await browser.newContext({
    locale: 'vi-VN',
    timezoneId: 'Asia/Ho_Chi_Minh',
    viewport: { width: 1366, height: 900 },
  });
  const page = await context.newPage();
  return {
    context,
    page,
    close: async () => {
      await context.close();
      await browser.close();
    },
  };
}

/**
 * Detect login walls or anti-bot challenges.
 * In headed mode, pauses to let the user log in or complete verification manually.
 * In headless mode, fails fast with clear instructions.
 */
export async function handleInteractiveGate(page, { headed, sourceName, isBlockedFn, waitTimeoutMs = 120000 }) {
  const blocked = await isBlockedFn(page);
  if (!blocked) return;

  if (!headed) {
    throw new Error(
      `[${sourceName}] Page requires login or human verification. Re-run with --headed --profile ./.pw-profile to sign in once.`
    );
  }

  console.log(
    `[${sourceName}] Login or verification detected in browser. Please complete it in the open window (waiting up to ${Math.round(waitTimeoutMs / 1000)}s)...`
  );

  const startedAt = Date.now();
  while (Date.now() - startedAt < waitTimeoutMs) {
    await new Promise((r) => setTimeout(r, 2500));
    const stillBlocked = await isBlockedFn(page);
    if (!stillBlocked) {
      console.log(`[${sourceName}] Gate cleared, continuing crawl.`);
      return;
    }
  }

  throw new Error(`[${sourceName}] Timed out waiting for manual login/verification.`);
}

/**
 * Persist raw crawled items to a timestamped JSON file.
 */
export async function saveRawOutput(records, outputDir, sourceName) {
  await fs.mkdir(outputDir, { recursive: true });
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const filePath = path.join(outputDir, `raw_${sourceName}_${stamp}.json`);
  await fs.writeFile(filePath, JSON.stringify(records, null, 2), 'utf8');
  return filePath;
}
