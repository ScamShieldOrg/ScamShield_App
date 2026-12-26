import { execFile } from 'node:child_process';
import fsSync from 'node:fs';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);

/**
 * Resolve local Tesseract executable path following ScamShield backend `TesseractOcrClient` conventions.
 */
export function resolveTesseractExecutable(explicitPath = '') {
  if (explicitPath) return explicitPath;
  if (process.env.TESSERACT_PATH) return process.env.TESSERACT_PATH;

  const programFiles = process.env.ProgramFiles;
  if (programFiles) {
    const winDefault = path.join(programFiles, 'Tesseract-OCR', 'tesseract.exe');
    if (fsSync.existsSync(winDefault)) {
      return winDefault;
    }
  }
  return 'tesseract';
}

/**
 * Resolve optional ScamShield Vietnamese tessdata directory (`%LOCALAPPDATA%\ScamShield\tessdata`).
 */
export function resolveTessdataDir(explicitDir = '') {
  if (explicitDir) return explicitDir;
  if (process.env.TESSDATA_DIR) return process.env.TESSDATA_DIR;

  const localAppData = process.env.LOCALAPPDATA;
  if (localAppData) {
    const candidate = path.join(localAppData, 'ScamShield', 'tessdata');
    if (fsSync.existsSync(path.join(candidate, 'vie.traineddata'))) {
      return candidate;
    }
  }
  return '';
}

/**
 * Check whether the local Tesseract CLI is runnable.
 */
export async function isTesseractAvailable(explicitPath = '') {
  const exe = resolveTesseractExecutable(explicitPath);
  try {
    await execFileAsync(exe, ['--version'], { timeout: 5000, windowsHide: true });
    return true;
  } catch {
    return false;
  }
}

/**
 * Run local Tesseract OCR on an image Buffer and return extracted UTF-8 text.
 */
export async function extractTextFromImageBuffer(
  buffer,
  {
    executable = '',
    tessdataDir = '',
    languages = 'vie+eng',
    timeoutMs = 20000,
    maxChars = 4000,
    extension = '.png',
  } = {}
) {
  if (!Buffer.isBuffer(buffer) || buffer.length === 0) {
    return '';
  }

  const exe = resolveTesseractExecutable(executable);
  const dataDir = resolveTessdataDir(tessdataDir);
  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'scamshield-dc-ocr-'));

  try {
    const safeExt = /^\.[a-z0-9]{2,5}$/i.test(extension) ? extension : '.png';
    const inputFile = path.join(tmpDir, `input${safeExt}`);
    const outputBase = path.join(tmpDir, 'result');
    await fs.writeFile(inputFile, buffer);

    const args = [inputFile, outputBase, '-l', languages, '--oem', '1', '--psm', '3'];
    if (dataDir) {
      args.push('--tessdata-dir', dataDir);
    }

    await execFileAsync(exe, args, {
      timeout: timeoutMs,
      windowsHide: true,
      env: { ...process.env, OMP_THREAD_LIMIT: '1' },
    });

    const rawText = await fs.readFile(`${outputBase}.txt`, 'utf8');
    return rawText.replace(/\s+/g, ' ').trim().slice(0, maxChars);
  } finally {
    await fs.rm(tmpDir, { recursive: true, force: true }).catch(() => {});
  }
}

function decodeDataImageUrl(dataUrl) {
  const match = String(dataUrl).match(/^data:image\/([a-z0-9.+-]+);base64,(.+)$/i);
  if (!match) return null;
  const subtype = match[1].toLowerCase();
  const ext = subtype === 'jpeg' ? '.jpg' : subtype === 'png' ? '.png' : subtype === 'webp' ? '.webp' : '.png';
  return { buffer: Buffer.from(match[2], 'base64'), extension: ext };
}

function guessExtensionFromContentType(contentType, url = '') {
  const ct = String(contentType || '').toLowerCase();
  if (ct.includes('jpeg') || ct.includes('jpg')) return '.jpg';
  if (ct.includes('webp')) return '.webp';
  if (ct.includes('png')) return '.png';
  if (/\.jpe?g(\?|$)/i.test(url)) return '.jpg';
  if (/\.webp(\?|$)/i.test(url)) return '.webp';
  return '.png';
}

/**
 * Download and OCR up to `maxImages` image URLs for a crawled post.
 * Supports injecting a custom `ocrFn(buffer, meta)` for tests or external Vision/AI OCR services.
 */
export async function extractTextFromImages({
  imageUrls = [],
  fetchBuffer,
  ocrFn = null,
  maxImages = 3,
  maxBytes = 5 * 1024 * 1024,
  ocrOptions = {},
} = {}) {
  const snippets = [];
  const targets = [...new Set(imageUrls.filter(Boolean))].slice(0, maxImages);

  for (const imgUrl of targets) {
    try {
      let buffer = null;
      let extension = '.png';

      if (imgUrl.startsWith('data:image/')) {
        const decoded = decodeDataImageUrl(imgUrl);
        if (!decoded) continue;
        buffer = decoded.buffer;
        extension = decoded.extension;
      } else if (typeof fetchBuffer === 'function') {
        const fetched = await fetchBuffer(imgUrl);
        if (!fetched || !Buffer.isBuffer(fetched.buffer) || fetched.buffer.length === 0) continue;
        buffer = fetched.buffer;
        extension = guessExtensionFromContentType(fetched.contentType, imgUrl);
      } else {
        continue;
      }

      if (buffer.length > maxBytes) continue;

      const text = ocrFn
        ? await ocrFn(buffer, { url: imgUrl, extension })
        : await extractTextFromImageBuffer(buffer, { ...ocrOptions, extension });

      const normalized = String(text || '').replace(/\s+/g, ' ').trim();
      if (normalized) {
        snippets.push(normalized);
      }
    } catch {
      // Skip individual corrupted/unreachable images without aborting the post crawl
    }
  }

  return snippets;
}
