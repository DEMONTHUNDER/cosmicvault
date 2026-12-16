import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { FMHY_PAGES, parseFmhyMarkdown, mergeCatalog } from './fmhy-core.mjs';
import { buildArtifacts, ROOT } from './build.mjs';

const DATA_DIR = path.join(ROOT, 'data');
const BACKUP_DIR = path.join(DATA_DIR, 'backups');
const BOOKMARKS_PATH = path.join(DATA_DIR, 'bookmarks.json');
const CURATED_PATH = path.join(DATA_DIR, 'curated.json');
const OVERRIDES_PATH = path.join(DATA_DIR, 'overrides.json');
const RANKS_PATH = path.join(DATA_DIR, 'domain-ranks.json');
const TREE_PATH = path.join(DATA_DIR, 'fmhy-tree.json');
const STATUS_PATH = path.join(DATA_DIR, 'sync-status.json');

const DOCS_BASE = 'https://raw.githubusercontent.com/fmhy/edit/main/docs';
const FALLBACK_SINGLE_PAGE = 'https://api.fmhy.net/single-page';
export const MIN_EXPECTED_FMHY = 5000;
const MAX_BACKUPS = 10;

function readJson(file, fallback) {
  if (!fs.existsSync(file)) return fallback;
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}

async function fetchText(url, timeoutMs = 25000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: {
        'User-Agent': 'curl/8.5.0',
        'Accept': 'text/plain, text/markdown, */*'
      }
    });
    if (!res.ok) throw new Error(`HTTP_${res.status}`);
    return await res.text();
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Fetch EVERY official FMHY page directly from fmhy/edit/main/docs/*.md in exact sidebar order
 * so every Category, Section, Subsection, Note, Superstar (🌟), Star (⭐), Mirror, and Line matches verbatim.
 */
export async function fetchOfficialFmhy() {
  try {
    const pageTexts = await Promise.all(
      FMHY_PAGES.map(async page => ({
        page,
        text: await fetchText(`${DOCS_BASE}/${page.doc}`, 25000)
      }))
    );

    const combined = [];
    const seen = new Set();
    const pagesTree = [];
    let skippedUnsafe = 0;
    let skippedInternal = 0;
    const combinedHash = crypto.createHash('sha256');

    for (const { page, text } of pageTexts) {
      combinedHash.update(text);
      const res = parseFmhyMarkdown(text, {
        docHint: page.doc,
        pageMeta: page,
        startOrder: combined.length
      });
      skippedUnsafe += res.skippedUnsafe;
      skippedInternal += res.skippedInternal;

      for (const item of res.items) {
        if (!seen.has(item._canon)) {
          seen.add(item._canon);
          item.fmhyOrder = combined.length;
          combined.push(item);
        }
      }

      pagesTree.push({
        id: page.id,
        title: page.title,
        path: page.path,
        group: page.group,
        topic: page.topic,
        sections: res.sections,
        totalLinks: res.sections.reduce((acc, s) => acc + s.subsections.reduce((a, sub) => a + sub.itemIds.length, 0), 0)
      });
    }

    if (combined.length < MIN_EXPECTED_FMHY) {
      throw new Error(`PER_PAGE_TOO_SMALL_${combined.length}`);
    }

    return {
      sourceName: 'Official FMHY Per-Page Repository',
      sourceUrl: DOCS_BASE,
      hash: combinedHash.digest('hex').slice(0, 16),
      items: combined,
      tree: {
        generatedAt: new Date().toISOString(),
        sourceUrl: 'https://fmhy.net/',
        pageCount: pagesTree.length,
        pages: pagesTree
      },
      skippedUnsafe,
      skippedInternal
    };
  } catch (perPageErr) {
    // Emergency fallback to single-page endpoint if GitHub raw docs fail
    const md = await fetchText(FALLBACK_SINGLE_PAGE, 25000);
    const res = parseFmhyMarkdown(md);
    if (res.items.length < MIN_EXPECTED_FMHY) {
      throw new Error(`FALLBACK_TOO_SMALL_${res.items.length} (perPage: ${perPageErr.message})`);
    }
    return {
      sourceName: 'FMHY Single-Page Index (Fallback)',
      sourceUrl: FALLBACK_SINGLE_PAGE,
      hash: crypto.createHash('sha256').update(md).digest('hex').slice(0, 16),
      items: res.items,
      tree: {
        generatedAt: new Date().toISOString(),
        sourceUrl: 'https://fmhy.net/',
        pageCount: 1,
        pages: [{ id: 'single-page', title: 'All Resources', path: '/', group: 'Wiki', topic: 'gems', sections: res.sections }]
      },
      skippedUnsafe: res.skippedUnsafe,
      skippedInternal: res.skippedInternal
    };
  }
}

export function createBackup() {
  fs.mkdirSync(BACKUP_DIR, { recursive: true });
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const backupId = `backup-${stamp}`;
  const target = path.join(BACKUP_DIR, `${backupId}.json`);
  const payload = {
    backupId,
    createdAt: new Date().toISOString(),
    bookmarks: readJson(BOOKMARKS_PATH, []),
    syncStatus: readJson(STATUS_PATH, {})
  };
  fs.writeFileSync(target, JSON.stringify(payload));

  const files = fs.readdirSync(BACKUP_DIR)
    .filter(f => f.startsWith('backup-') && f.endsWith('.json'))
    .sort();
  while (files.length > MAX_BACKUPS) {
    const oldest = files.shift();
    fs.unlinkSync(path.join(BACKUP_DIR, oldest));
  }
  return backupId;
}

export function rollbackLatest() {
  if (!fs.existsSync(BACKUP_DIR)) throw new Error('NO_BACKUP_DIR');
  const files = fs.readdirSync(BACKUP_DIR)
    .filter(f => f.startsWith('backup-') && f.endsWith('.json'))
    .sort();
  if (!files.length) throw new Error('NO_BACKUPS_AVAILABLE');
  const latest = files[files.length - 1];
  const snap = JSON.parse(fs.readFileSync(path.join(BACKUP_DIR, latest), 'utf8'));
  if (!Array.isArray(snap.bookmarks)) {
    throw new Error('CORRUPT_BACKUP_SNAPSHOT');
  }
  fs.writeFileSync(BOOKMARKS_PATH, JSON.stringify(snap.bookmarks));
  const restoredStatus = {
    ...(snap.syncStatus || {}),
    status: 'rolled_back',
    rolledBackFrom: snap.backupId,
    rolledBackAt: new Date().toISOString(),
    totalBookmarks: snap.bookmarks.length
  };
  fs.writeFileSync(STATUS_PATH, JSON.stringify(restoredStatus, null, 2));
  buildArtifacts();
  return { backupId: snap.backupId, total: snap.bookmarks.length };
}

async function run() {
  const args = new Set(process.argv.slice(2));
  if (args.has('--rollback')) {
    const res = rollbackLatest();
    console.log(`Rolled back cleanly to ${res.backupId} (${res.total} bookmarks).`);
    return;
  }

  const dryRun = args.has('--dry-run');
  const t0 = Date.now();
  const nowIso = new Date().toISOString();

  const existing = readJson(BOOKMARKS_PATH, []);
  const curated = readJson(CURATED_PATH, []);
  const overrides = readJson(OVERRIDES_PATH, {});
  const domainRanks = readJson(RANKS_PATH, {});
  const prevStatus = readJson(STATUS_PATH, {});

  try {
    const upstream = await fetchOfficialFmhy();
    const { bookmarks, rankings, stats } = mergeCatalog({
      existing,
      curated,
      overrides,
      fmhyItems: upstream.items,
      domainRanks,
      nowIso
    });

    if (bookmarks.length < curated.length + MIN_EXPECTED_FMHY) {
      throw new Error(`MERGED_COUNT_BELOW_THRESHOLD_${bookmarks.length}`);
    }

    const nextStatus = {
      status: 'ok',
      sourceName: upstream.sourceName,
      creditName: 'FMHY',
      sourceUrl: 'https://fmhy.net/',
      upstreamEndpoint: upstream.sourceUrl,
      upstreamHash: upstream.hash,
      schedule: 'Daily at 04:00 UTC (GitHub Actions)',
      lastSyncAt: nowIso,
      lastAttemptAt: nowIso,
      durationMs: Date.now() - t0,
      totalBookmarks: bookmarks.length,
      curatedCount: stats.curatedCount,
      modifiedCount: stats.modifiedCount,
      fmhyCount: stats.fmhyCount,
      added: stats.added,
      updated: stats.updated,
      removed: stats.removed,
      relocated: stats.relocated,
      skippedUnsafe: upstream.skippedUnsafe,
      lastErrorCode: null
    };

    if (dryRun) {
      console.log('DRY RUN — no files modified:');
      console.log(JSON.stringify(nextStatus, null, 2));
      return;
    }

    const backupId = existing.length ? createBackup() : null;
    nextStatus.backupId = backupId;

    const tmpBm = `${BOOKMARKS_PATH}.tmp`;
    const tmpRk = `${path.join(DATA_DIR, 'rankings.json')}.tmp`;
    const tmpTr = `${TREE_PATH}.tmp`;
    const tmpSt = `${STATUS_PATH}.tmp`;
    fs.writeFileSync(tmpBm, JSON.stringify(bookmarks));
    fs.writeFileSync(tmpRk, JSON.stringify(rankings));
    fs.writeFileSync(tmpTr, JSON.stringify(upstream.tree));
    fs.writeFileSync(tmpSt, JSON.stringify(nextStatus, null, 2));
    fs.renameSync(tmpBm, BOOKMARKS_PATH);
    fs.renameSync(tmpRk, path.join(DATA_DIR, 'rankings.json'));
    fs.renameSync(tmpTr, TREE_PATH);
    fs.renameSync(tmpSt, STATUS_PATH);

    buildArtifacts();
    console.log(
      `FMHY per-page sync complete in ${nextStatus.durationMs}ms: ${bookmarks.length} total ` +
      `(fmhy=${stats.fmhyCount}, additional=${stats.curatedCount}, pages=${upstream.tree.pageCount}, +${stats.added} added).`
    );
  } catch (err) {
    const safeErrorCode = String(err.message || 'SYNC_FAILED').replace(/[^A-Z0-9_]/gi, '_').slice(0, 64);
    const errStatus = {
      ...prevStatus,
      status: 'error',
      lastAttemptAt: nowIso,
      lastErrorCode: safeErrorCode
    };
    if (!dryRun) {
      fs.writeFileSync(STATUS_PATH, JSON.stringify(errStatus, null, 2));
    }
    console.error(`FMHY sync failed cleanly (${safeErrorCode}). Previous dataset preserved.`);
    process.exitCode = 1;
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  run();
}
