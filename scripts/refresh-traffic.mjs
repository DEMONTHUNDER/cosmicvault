import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const ROOT = path.resolve(__dirname, '..');
const DATA_DIR = path.join(ROOT, 'data');

const TRANCO_ZIP_URL = 'https://tranco-list.eu/top-1m.csv.zip';
const MIN_EXPECTED_ROWS = 100000;

function extractCsvFromZipBuffer(zipBuf, tmpZipPath) {
  fs.writeFileSync(tmpZipPath, zipBuf);
  try {
    return execFileSync('unzip', ['-p', tmpZipPath], {
      encoding: 'utf8',
      maxBuffer: 80 * 1024 * 1024
    });
  } finally {
    if (fs.existsSync(tmpZipPath)) fs.unlinkSync(tmpZipPath);
  }
}

function normalizeHost(urlStr) {
  try {
    return new URL(urlStr).hostname.replace(/^www\./, '').toLowerCase();
  } catch {
    return '';
  }
}

function getRootDomain(host) {
  const parts = host.split('.').filter(Boolean);
  if (parts.length <= 2) return host;
  const sld = parts[parts.length - 2];
  if (['co', 'com', 'org', 'net', 'gov', 'edu', 'ac'].includes(sld) && parts.length >= 3) {
    return parts.slice(-3).join('.');
  }
  return parts.slice(-2).join('.');
}

export async function refreshTrafficRanks({
  bookmarksPath = path.join(DATA_DIR, 'bookmarks.json'),
  ranksPath = path.join(DATA_DIR, 'domain-ranks.json'),
  dryRun = false,
  timeoutMs = 25000
} = {}) {
  const bookmarks = fs.existsSync(bookmarksPath) ? JSON.parse(fs.readFileSync(bookmarksPath, 'utf8')) : [];
  const existingRanks = fs.existsSync(ranksPath) ? JSON.parse(fs.readFileSync(ranksPath, 'utf8')) : {};

  const targetHosts = new Set();
  for (const b of bookmarks) {
    const h = normalizeHost(b.url);
    if (!h) continue;
    targetHosts.add(h);
    targetHosts.add(getRootDomain(h));
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const tmpZip = path.join(DATA_DIR, `.tranco-${Date.now()}.zip`);

  try {
    const res = await fetch(TRANCO_ZIP_URL, {
      signal: controller.signal,
      headers: { 'User-Agent': 'BookmarkVault-AutoUpdate/2.0' }
    });
    if (!res.ok) throw new Error(`TRANCO_HTTP_${res.status}`);
    const zipBuf = Buffer.from(await res.arrayBuffer());
    if (zipBuf.length < 1000 || zipBuf[0] !== 0x50 || zipBuf[1] !== 0x4b) {
      throw new Error('TRANCO_INVALID_ZIP');
    }

    const csv = extractCsvFromZipBuffer(zipBuf, tmpZip);
    const lines = csv.split(/\r?\n/);
    if (lines.length < MIN_EXPECTED_ROWS) {
      throw new Error(`TRANCO_TOO_SMALL_${lines.length}`);
    }

    const refreshed = { ...existingRanks };
    let matchedDomains = 0;
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      if (!line) continue;
      const comma = line.indexOf(',');
      if (comma <= 0) continue;
      const rank = parseInt(line.slice(0, comma), 10);
      const dom = line.slice(comma + 1).trim().toLowerCase();
      if (!rank || !dom) continue;
      if (targetHosts.has(dom)) {
        refreshed[dom] = rank;
        matchedDomains++;
      }
    }

    if (!dryRun) {
      const tmpOut = `${ranksPath}.tmp`;
      fs.writeFileSync(tmpOut, JSON.stringify(refreshed, null, 2));
      fs.renameSync(tmpOut, ranksPath);
    }

    return {
      ok: true,
      source: TRANCO_ZIP_URL,
      totalCsvRows: lines.length,
      matchedDomains,
      totalStoredRanks: Object.keys(refreshed).length,
      refreshedAt: new Date().toISOString()
    };
  } catch (err) {
    return {
      ok: false,
      errorCode: String(err.message || 'TRANCO_FAILED').replace(/[^A-Z0-9_]/gi, '_').slice(0, 64),
      totalStoredRanks: Object.keys(existingRanks).length
    };
  } finally {
    clearTimeout(timer);
    if (fs.existsSync(tmpZip)) fs.unlinkSync(tmpZip);
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const dryRun = process.argv.includes('--dry-run');
  refreshTrafficRanks({ dryRun }).then(res => {
    console.log('Traffic rank refresh:', JSON.stringify(res, null, 2));
  });
}
