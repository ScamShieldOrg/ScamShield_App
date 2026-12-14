import fs from 'node:fs/promises';
import path from 'node:path';
import { saveRawOutput } from './crawlers/base-crawler.mjs';
import { crawlTruecaller } from './crawlers/truecaller-crawler.mjs';
import { crawlVnScamWeb } from './crawlers/vn-scam-web-crawler.mjs';
import { crawlFacebookGroup } from './crawlers/facebook-group-crawler.mjs';
import { cleanAndAggregateRecords } from './cleaner/aggregator.mjs';
import { exportCleanedData } from './exporter/scamshield-exporter.mjs';
import { importCleanedToScamShield } from './exporter/api-importer.mjs';

function parseArgs(argv) {
  const positionals = [];
  const flags = {};
  for (let i = 0; i < argv.length; i++) {
    const token = argv[i];
    if (token.startsWith('--')) {
      const key = token.slice(2);
      const next = argv[i + 1];
      if (!next || next.startsWith('--')) {
        flags[key] = true;
      } else {
        flags[key] = next;
        i++;
      }
    } else {
      positionals.push(token);
    }
  }
  return { positionals, flags };
}

async function readListArg(inlineValue, filePath) {
  const items = [];
  if (inlineValue) {
    items.push(
      ...String(inlineValue)
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)
    );
  }
  if (filePath) {
    const raw = await fs.readFile(filePath, 'utf8');
    items.push(
      ...raw
        .split(/\r?\n/)
        .map((s) => s.trim())
        .filter((s) => s && !s.startsWith('#'))
    );
  }
  return items;
}

async function loadRawRecordsFromPath(inputPath) {
  const stat = await fs.stat(inputPath);
  const files = [];
  if (stat.isDirectory()) {
    const entries = await fs.readdir(inputPath);
    for (const entry of entries) {
      if (entry.endsWith('.json')) {
        files.push(path.join(inputPath, entry));
      }
    }
  } else {
    files.push(inputPath);
  }

  const all = [];
  for (const file of files) {
    const content = await fs.readFile(file, 'utf8');
    const parsed = JSON.parse(content);
    if (Array.isArray(parsed)) {
      all.push(...parsed);
    }
  }
  return all;
}

async function loadSeenKeys(stateFile, cleanedJsonPath) {
  const keys = new Set();
  for (const file of [stateFile, cleanedJsonPath]) {
    try {
      const parsed = JSON.parse(await fs.readFile(file, 'utf8'));
      if (Array.isArray(parsed)) {
        for (const item of parsed) {
          if (typeof item === 'string') {
            keys.add(item);
          } else if (item?.normalizedPhone) {
            keys.add(`${item.indicatorType || 'PHONE'}:${item.normalizedPhone}`);
          }
        }
      }
    } catch {
      // Ignore missing state file on first run
    }
  }
  return keys;
}

async function saveSeenKeys(stateFile, existingKeys, newRecords) {
  const merged = new Set(existingKeys);
  for (const r of newRecords) {
    merged.add(`${r.indicatorType || 'PHONE'}:${r.normalizedPhone}`);
  }
  await fs.mkdir(path.dirname(stateFile), { recursive: true });
  await fs.writeFile(stateFile, JSON.stringify([...merged], null, 2), 'utf8');
}

async function loadFacebookConfig(configPath = 'config/facebook.local.json') {
  try {
    return JSON.parse(await fs.readFile(configPath, 'utf8'));
  } catch {
    return {};
  }
}

function printUsage() {
  console.log(`
ScamShield DataCollector CLI (Playwright + Vietnamese Scam Cleaner)

Commands:
  crawl truecaller --phones <list> [--phones-file <path>] [--headed] [--profile ./.pw-profile] [--out output/raw]
  crawl vn-web [--site chongluadao|tinnhiemmang|checkscam|sodienthoai] [--url <url>] [--queries <list>] [--headed] [--out output/raw]
  crawl facebook --group-url <url> [--max-posts 25] [--headed] [--no-comments] [--max-comments 10] [--no-ocr] [--ocr-all] [--max-images 3] [--profile ./.pw-profile] [--out output/raw]
  clean --input <rawDirOrFile> [--out output/cleaned] [--require-vn] [--min-signal 20] [--keep-victims] [--only-new]
  import --input <cleanedJsonPath> [--api-url http://localhost:8080] [--token <adminJwt>] [--mode STAGING_QUEUE|DIRECT_CONFIRM] [--reason "..."]
  pipeline --config <sources.json> [--out output] [--only-new]

Examples:
  node src/cli.mjs crawl truecaller --phones 0912345678,0987654321 --headed
  node src/cli.mjs crawl vn-web --site checkscam --queries 0912345678
  node src/cli.mjs crawl facebook --group-url https://www.facebook.com/groups/canhbaoluadao --max-posts 30 --headed
  node src/cli.mjs clean --input output/raw --out output/cleaned --require-vn
`);
}

async function main() {
  const { positionals, flags } = parseArgs(process.argv.slice(2));
  const [command, subcommand] = positionals;

  if (!command || flags.help) {
    printUsage();
    return;
  }

  const headed = Boolean(flags.headed);
  const profileDir = flags.profile || './.pw-profile';

  if (command === 'crawl') {
    const outDir = flags.out || 'output/raw';
    let records = [];

    if (subcommand === 'truecaller') {
      const phones = await readListArg(flags.phones, flags['phones-file']);
      records = await crawlTruecaller({ phones, headed, profileDir });
    } else if (subcommand === 'vn-web') {
      const urls = await readListArg(flags.url || flags.urls, flags['urls-file']);
      const queries = await readListArg(flags.queries || flags.query, flags['queries-file']);
      records = await crawlVnScamWeb({
        site: flags.site || (urls.length > 0 ? 'custom' : 'checkscam'),
        urls,
        queries,
        headed,
        profileDir: flags.profile || null,
      });
    } else if (subcommand === 'facebook') {
      const fbConfigPath = flags.config || 'config/facebook.local.json';
      const fbConfig = await loadFacebookConfig(fbConfigPath);
      const cliGroupUrls = await readListArg(flags['group-url'], flags['groups-file']);
      const groupUrls = cliGroupUrls.length > 0 ? cliGroupUrls : fbConfig.groupUrls || [];
      const maxPosts = Number(flags['max-posts'] || fbConfig.maxPosts || 25);
      records = await crawlFacebookGroup({
        groupUrls,
        maxPosts,
        headed: flags.headless ? false : (fbConfig.headed ?? true),
        profileDir,
        email: process.env.FB_EMAIL || fbConfig.email || '',
        password: process.env.FB_PASSWORD || fbConfig.password || '',
        autoRequestJoin: fbConfig.autoRequestJoin ?? true,
        includeComments: flags['no-comments'] ? false : (fbConfig.includeComments ?? true),
        maxCommentsPerPost: Number(flags['max-comments'] || fbConfig.maxCommentsPerPost || 10),
        enableOcr: flags['no-ocr'] ? false : (fbConfig.enableOcr ?? true),
        ocrAllImages: Boolean(flags['ocr-all'] ?? fbConfig.ocrAllImages ?? false),
        maxImagesPerPost: Number(flags['max-images'] || fbConfig.maxImagesPerPost || 3),
      });
    } else {
      throw new Error(`Unknown crawl target: ${subcommand}`);
    }

    const savedPath = await saveRawOutput(records, outDir, subcommand);
    console.log(`[done] Saved ${records.length} raw records to ${savedPath}`);
    return;
  }

  if (command === 'clean') {
    const inputPath = flags.input || 'output/raw';
    const outDir = flags.out || 'output/cleaned';
    const stateFile = flags.state || 'output/state/seen_keys.json';
    const requireVnContext = Boolean(flags['require-vn']);
    const minSignalScore = Number(flags['min-signal'] || 0);
    const onlyNew = Boolean(flags['only-new']);

    const previousKeys = await loadSeenKeys(stateFile, path.join(outDir, 'cleaned_scam_phones.json'));

    const rawRecords = await loadRawRecordsFromPath(inputPath);
    const { records: allRecords, stats } = cleanAndAggregateRecords(rawRecords, {
      requireVnContext,
      minSignalScore,
      excludeVictimPhones: !flags['keep-victims'],
      previousKeys: previousKeys.size > 0 ? previousKeys : null,
      onlyNew: false,
    });
    const newOnlyRecords = allRecords.filter((r) => r.crawlStatus === 'NEW');
    const exported = await exportCleanedData(allRecords, outDir);
    if (onlyNew) {
      await exportCleanedData(newOnlyRecords, outDir, 'cleaned_scam_phones_new');
    }
    await saveSeenKeys(stateFile, previousKeys, allRecords);

    const activeCount = onlyNew ? newOnlyRecords.length : allRecords.length;
    console.log('[clean] Stats:', JSON.stringify({ ...stats, newOnlyCount: newOnlyRecords.length }));
    console.log(`[done] Exported ${activeCount} cleaned records (total store: ${allRecords.length}):`);
    console.log(`  JSON: ${exported.jsonPath}`);
    console.log(`  CSV : ${exported.csvPath}`);
    console.log(`  SQL : ${exported.sqlPath}`);
    return;
  }

  if (command === 'import') {
    const inputFile = flags.input || 'output/cleaned/cleaned_scam_phones.json';
    const rawJson = JSON.parse(await fs.readFile(inputFile, 'utf8'));
    if (!Array.isArray(rawJson)) {
      throw new Error(`Expected JSON array in ${inputFile}`);
    }
    const mode = String(flags.mode || 'STAGING_QUEUE').toUpperCase();
    const result = await importCleanedToScamShield({
      records: rawJson,
      apiUrl: flags['api-url'] || process.env.SCAMSHIELD_API_URL || 'http://localhost:8080',
      token: flags.token || process.env.SCAMSHIELD_ADMIN_TOKEN || '',
      mode,
      importReason: flags.reason || '',
      batchSize: Number(flags['batch-size'] || 100),
    });
    console.log(
      '[import] Summary:',
      JSON.stringify({
        mode: result.mode,
        batches: result.batches,
        totalReceived: result.totalReceived,
        queuedForReview: result.queuedForReview,
        confirmedDirectly: result.confirmedDirectly,
        skippedWhitelisted: result.skippedWhitelisted,
        skippedAlreadyConfirmed: result.skippedAlreadyConfirmed,
        skippedDuplicatePending: result.skippedDuplicatePending,
        skippedInvalidOrRejectedRole: result.skippedInvalidOrRejectedRole,
      })
    );
    return;
  }

  if (command === 'pipeline') {
    const configPath = flags.config || 'config/sources.example.json';
    const outRoot = flags.out || 'output';
    const rawDir = path.join(outRoot, 'raw');
    const cleanDir = path.join(outRoot, 'cleaned');

    const config = JSON.parse(await fs.readFile(configPath, 'utf8'));
    const allRaw = [];

    if (config.truecaller?.phones?.length) {
      const tc = await crawlTruecaller({
        phones: config.truecaller.phones,
        headed: config.truecaller.headed ?? headed,
        profileDir,
      });
      await saveRawOutput(tc, rawDir, 'truecaller');
      allRaw.push(...tc);
    }

    if (Array.isArray(config.vnWeb)) {
      for (const job of config.vnWeb) {
        const webRows = await crawlVnScamWeb({
          site: job.site,
          urls: job.urls || [],
          queries: job.queries || [],
          headed: job.headed ?? headed,
        });
        await saveRawOutput(webRows, rawDir, job.site || 'vn-web');
        allRaw.push(...webRows);
      }
    }

    const fbLocalConfig = await loadFacebookConfig(flags['fb-config'] || 'config/facebook.local.json');
    const fbGroupUrls = config.facebook?.groupUrls?.length ? config.facebook.groupUrls : fbLocalConfig.groupUrls || [];
    if (fbGroupUrls.length) {
      const fb = await crawlFacebookGroup({
        groupUrls: fbGroupUrls,
        maxPosts: config.facebook?.maxPosts || fbLocalConfig.maxPosts || 25,
        headed: flags.headless ? false : (config.facebook?.headed ?? fbLocalConfig.headed ?? true),
        profileDir,
        email: process.env.FB_EMAIL || config.facebook?.email || fbLocalConfig.email || '',
        password: process.env.FB_PASSWORD || config.facebook?.password || fbLocalConfig.password || '',
        autoRequestJoin: config.facebook?.autoRequestJoin ?? fbLocalConfig.autoRequestJoin ?? true,
        includeComments: flags['no-comments']
          ? false
          : (config.facebook?.includeComments ?? fbLocalConfig.includeComments ?? true),
        maxCommentsPerPost: Number(
          flags['max-comments'] || config.facebook?.maxCommentsPerPost || fbLocalConfig.maxCommentsPerPost || 10
        ),
        enableOcr: flags['no-ocr'] ? false : (config.facebook?.enableOcr ?? fbLocalConfig.enableOcr ?? true),
        ocrAllImages: Boolean(flags['ocr-all'] ?? config.facebook?.ocrAllImages ?? fbLocalConfig.ocrAllImages ?? false),
        maxImagesPerPost: Number(
          flags['max-images'] || config.facebook?.maxImagesPerPost || fbLocalConfig.maxImagesPerPost || 3
        ),
      });
      await saveRawOutput(fb, rawDir, 'facebook');
      allRaw.push(...fb);
    }

    const stateFile = flags.state || path.join(outRoot, 'state', 'seen_keys.json');
    const previousKeys = await loadSeenKeys(stateFile, path.join(cleanDir, 'cleaned_scam_phones.json'));
    const onlyNew = Boolean(flags['only-new']);
    const { records, stats } = cleanAndAggregateRecords(allRaw, {
      ...(config.cleaner || {}),
      previousKeys: previousKeys.size > 0 ? previousKeys : null,
      onlyNew: false,
    });
    const exported = await exportCleanedData(records, cleanDir);
    if (onlyNew) {
      const newOnlyRecords = records.filter((r) => r.crawlStatus === 'NEW');
      await exportCleanedData(newOnlyRecords, cleanDir, 'cleaned_scam_phones_new');
    }
    await saveSeenKeys(stateFile, previousKeys, records);
    console.log('[pipeline] Stats:', JSON.stringify(stats));
    console.log('[pipeline] Exported:', exported);
    return;
  }

  printUsage();
}

main().catch((err) => {
  console.error('[error]', err.message);
  process.exitCode = 1;
});
