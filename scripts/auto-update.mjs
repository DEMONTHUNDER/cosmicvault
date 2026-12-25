import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  mergeCatalog,
  validateAndCanonUrl
} from './fmhy-core.mjs';
import {
  fetchOfficialFmhy,
  createBackup,
  rollbackLatest,
  MIN_EXPECTED_FMHY
} from './sync-fmhy.mjs';
import { refreshTrafficRanks } from './refresh-traffic.mjs';
import { runPriorityHealthChecks } from './check-health.mjs';
import { runAiEvaluations } from './ai-evaluator.mjs';
import { runCurationBuild } from './build-curation.mjs';
import { runUpdatesBuild } from './build-updates.mjs';
import { buildSimpleTop50 } from './build-simple-top50.mjs';
import { buildArtifacts, ROOT } from './build.mjs';

const DATA_DIR = path.join(ROOT, 'data');
const BOOKMARKS_PATH = path.join(DATA_DIR, 'bookmarks.json');
const CURATED_PATH = path.join(DATA_DIR, 'curated.json');
const OVERRIDES_PATH = path.join(DATA_DIR, 'overrides.json');
const RANKS_PATH = path.join(DATA_DIR, 'domain-ranks.json');
const TREE_PATH = path.join(DATA_DIR, 'fmhy-tree.json');
const STATUS_PATH = path.join(DATA_DIR, 'sync-status.json');
const HEALTH_PATH = path.join(DATA_DIR, 'health-checks.json');

const RAW_HTML_RE = /<(script|iframe|object|embed|svg|img|style)\b/i;

function readJson(file, fallback) {
  if (!fs.existsSync(file)) return fallback;
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}

/**
 * Strict quality gate ensuring synced FMHY lists & curated additions satisfy
 * every structural, safety, ordering, and deduplication invariant before commit.
 */
export function auditCatalogQuality(bookmarks, { curated = [], minFmhy = MIN_EXPECTED_FMHY } = {}) {
  if (!Array.isArray(bookmarks) || bookmarks.length === 0) {
    throw new Error('QUALITY_GATE_EMPTY_CATALOG');
  }
  const seenCanons = new Set();
  let fmhyCount = 0;
  let additionalCount = 0;
  let lastOrder = -1;
  let sawAdditional = false;

  for (let i = 0; i < bookmarks.length; i++) {
    const b = bookmarks[i];
    if (!b || typeof b.name !== 'string' || b.name.trim().length < 1) {
      throw new Error(`QUALITY_GATE_INVALID_NAME_AT_${i}`);
    }
    if (RAW_HTML_RE.test(b.name) || RAW_HTML_RE.test(b.tweetHook || '')) {
      throw new Error(`QUALITY_GATE_UNSANITIZED_HTML_AT_${b.id || i}`);
    }
    const v = validateAndCanonUrl(b.url);
    if (!v) {
      throw new Error(`QUALITY_GATE_INVALID_URL_AT_${b.id || i}`);
    }
    if (seenCanons.has(v.canon)) {
      throw new Error(`QUALITY_GATE_DUPLICATE_URL_${v.canon}`);
    }
    seenCanons.add(v.canon);

    if (b.origin === 'fmhy') {
      if (sawAdditional) {
        throw new Error('QUALITY_GATE_FMHY_AFTER_ADDITIONAL');
      }
      if (typeof b.fmhyOrder !== 'number' || b.fmhyOrder <= lastOrder) {
        throw new Error(`QUALITY_GATE_FMHY_ORDER_BROKEN_AT_${b.id}`);
      }
      lastOrder = b.fmhyOrder;
      fmhyCount++;
    } else if (b.origin === 'additional') {
      sawAdditional = true;
      additionalCount++;
    }
  }

  if (fmhyCount < minFmhy) {
    throw new Error(`QUALITY_GATE_FMHY_BELOW_MIN_${fmhyCount}`);
  }

  // Ensure every valid curated resource is represented in the final catalog
  for (const c of curated) {
    const v = validateAndCanonUrl(c.url);
    if (v && !seenCanons.has(v.canon)) {
      throw new Error(`QUALITY_GATE_MISSING_CURATED_${v.canon}`);
    }
  }

  return {
    passed: true,
    totalCount: bookmarks.length,
    fmhyCount,
    additionalCount
  };
}

export async function runAutoUpdate({
  dryRun = false,
  skipNetwork = false,
  maxHealthProbes = 180
} = {}) {
  const t0 = Date.now();
  const nowIso = new Date().toISOString();
  const existing = readJson(BOOKMARKS_PATH, []);
  const curated = readJson(CURATED_PATH, []);
  const overrides = readJson(OVERRIDES_PATH, {});
  const prevRanks = readJson(RANKS_PATH, {});
  const prevStatus = readJson(STATUS_PATH, {});

  let bookmarks = existing;
  let tree = readJson(TREE_PATH, { pages: [] });
  let upstreamMeta = {
    sourceName: prevStatus.sourceName || 'Official FMHY Per-Page Repository',
    sourceUrl: prevStatus.upstreamEndpoint || 'https://raw.githubusercontent.com/fmhy/edit/main/docs',
    hash: prevStatus.upstreamHash || null,
    skippedUnsafe: prevStatus.skippedUnsafe || 0
  };
  let mergeStats = {
    curatedCount: curated.length,
    modifiedCount: 0,
    fmhyCount: existing.filter(b => b.origin === 'fmhy').length,
    added: 0,
    updated: 0,
    removed: 0,
    relocated: 0
  };

  const prevCanons = new Set(existing.map(b => validateAndCanonUrl(b.url)?.canon).filter(Boolean));
  const addedIds = new Set();
  let backupId = null;

  try {
    // 1. Sync latest FMHY upstream lists cleanly while protecting additional curated entries
    if (!skipNetwork) {
      const upstream = await fetchOfficialFmhy();
      const merged = mergeCatalog({
        existing,
        curated,
        overrides,
        fmhyItems: upstream.items,
        domainRanks: prevRanks,
        nowIso
      });
      bookmarks = merged.bookmarks;
      mergeStats = merged.stats;
      tree = upstream.tree;
      upstreamMeta = {
        sourceName: upstream.sourceName,
        sourceUrl: upstream.sourceUrl,
        hash: upstream.hash,
        skippedUnsafe: upstream.skippedUnsafe
      };
      for (const b of bookmarks) {
        const c = validateAndCanonUrl(b.url)?.canon;
        if (c && !prevCanons.has(c)) addedIds.add(b.id);
      }
    }

    // 2. Enforce strict catalog quality gate BEFORE persisting any mutation
    const qualityAudit = auditCatalogQuality(bookmarks, { curated });

    if (dryRun) {
      return {
        dryRun: true,
        qualityAudit,
        mergeStats,
        addedIdsCount: addedIds.size,
        durationMs: Date.now() - t0
      };
    }

    // 3. Atomic snapshot backup before writes
    backupId = existing.length ? createBackup() : null;

    if (!skipNetwork) {
      const tmpBm = `${BOOKMARKS_PATH}.tmp`;
      const tmpTr = `${TREE_PATH}.tmp`;
      fs.writeFileSync(tmpBm, JSON.stringify(bookmarks));
      fs.writeFileSync(tmpTr, JSON.stringify(tree));
      fs.renameSync(tmpBm, BOOKMARKS_PATH);
      fs.renameSync(tmpTr, TREE_PATH);
    }

    // 4. Daily Tranco Top 1M traffic refresh (resilient fallback on network error)
    const trafficRes = skipNetwork
      ? { ok: true, skippedNetwork: true, matchedDomains: 0, refreshedAt: prevStatus.autoUpdate?.trafficRefreshedAt || nowIso }
      : await refreshTrafficRanks({ bookmarksPath: BOOKMARKS_PATH, ranksPath: RANKS_PATH });

    // 5. Daily bounded HTTP health & latency checkmarks + logo availability check for priority + newly added sites
    const healthMeta = skipNetwork
      ? (readJson(HEALTH_PATH, { _meta: {} })._meta || {})
      : await runPriorityHealthChecks({
          bookmarksPath: BOOKMARKS_PATH,
          healthPath: HEALTH_PATH,
          addedIds,
          maxProbes: maxHealthProbes
        });

    const aiMeta = skipNetwork
      ? { evaluatedCount: 0, totalTracked: 0 }
      : await runAiEvaluations(bookmarks, DATA_DIR);

    // Streaming quality gate: keep FMHY-starred/superstar, curated additions, or verified high-quality unstarred sites
    const healthMap = readJson(HEALTH_PATH, {});
    const aiMap = readJson(path.join(DATA_DIR, 'ai-evaluations.json'), {});
    const HQ_STREAMING_RE = /\b(4k|hdr|1080p|uhd|ad-free|no ads|no sign-?up|open source)\b/i;
    bookmarks = bookmarks.filter(b => {
      if (b.topic !== 'streaming') return true;
      if (b.fmhyRecommended || b.fmhySuperstar || b.source === 'curated') return true;
      const h = healthMap[b.id];
      if (h && h.status === 'down') return false;
      const ai = aiMap[b.id];
      if (ai && typeof ai.contentQuality === 'number' && ai.contentQuality >= 70 && !ai.isGimmick) return true;
      const text = `${b.tweetHook || ''} ${(b.tags || []).join(' ')}`;
      return HQ_STREAMING_RE.test(text);
    });

    let logoVerifiedCount = 0;
    if (!skipNetwork) {
      const sampleHosts = Array.from(new Set(
        bookmarks.slice(0, 40).map(b => {
          try { return new URL(b.url).hostname.replace(/^www\./, ''); } catch { return ''; }
        }).filter(Boolean)
      )).slice(0, 20);
      await Promise.all(sampleHosts.map(async host => {
        try {
          const r = await fetch(`https://icon.horse/icon/${encodeURIComponent(host)}`, { method: 'HEAD', signal: AbortSignal.timeout(3500) });
          if (r.ok) logoVerifiedCount++;
        } catch {}
      }));
    }

    // 6. Re-evaluate ALL sites cleanly through the 9-criterion priority ranking engine
    const curationLayer = runCurationBuild();

    // 6b. Update factual What's New ledger (never fabricates dates)
    runUpdatesBuild({ addedIds });
    buildSimpleTop50(DATA_DIR);

    // 7. Rebuild compact client catalog, fast BOOT_PAYLOAD, index.html & standalone megathread.html
    const buildPayload = buildArtifacts();

    const nextStatus = {
      status: 'ok',
      sourceName: upstreamMeta.sourceName,
      creditName: 'FMHY',
      sourceUrl: 'https://fmhy.net/',
      upstreamEndpoint: upstreamMeta.sourceUrl,
      upstreamHash: upstreamMeta.hash,
      schedule: 'Daily at 04:00 UTC (GitHub Actions)',
      lastSyncAt: nowIso,
      lastAttemptAt: nowIso,
      durationMs: Date.now() - t0,
      totalBookmarks: buildPayload.totalBookmarks,
      curatedCount: mergeStats.curatedCount,
      modifiedCount: mergeStats.modifiedCount,
      fmhyCount: mergeStats.fmhyCount,
      added: mergeStats.added,
      updated: mergeStats.updated,
      removed: mergeStats.removed,
      relocated: mergeStats.relocated,
      skippedUnsafe: upstreamMeta.skippedUnsafe,
      lastErrorCode: null,
      backupId,
      autoUpdate: {
        lastRunAt: nowIso,
        qualityGatePassed: true,
        trafficStatus: trafficRes.ok ? 'ok' : (trafficRes.errorCode || 'fallback'),
        trafficRefreshedAt: trafficRes.ok ? trafficRes.refreshedAt : (prevStatus.autoUpdate?.trafficRefreshedAt || null),
        trafficMatchedDomains: trafficRes.matchedDomains || 0,
        healthCheckedAt: healthMeta.checkedAt || nowIso,
        healthTracked: healthMeta.totalTracked || 0,
        healthUpCount: healthMeta.upCount || 0,
        healthBotGatedCount: healthMeta.botGatedCount || 0,
        healthDownCount: healthMeta.downCount || 0,
        logoVerifiedCount,
        topPicksCategories: curationLayer.summary?.categoriesWithTopPicks || 0,
        topPicksSubsections: curationLayer.summary?.subsectionsWithTopPicks || 0
      }
    };

    const tmpSt = `${STATUS_PATH}.tmp`;
    fs.writeFileSync(tmpSt, JSON.stringify(nextStatus, null, 2));
    fs.renameSync(tmpSt, STATUS_PATH);

    return nextStatus;
  } catch (err) {
    const safeErrorCode = String(err.message || 'AUTO_UPDATE_FAILED').replace(/[^A-Z0-9_]/gi, '_').slice(0, 64);
    if (!dryRun && backupId && fs.existsSync(BOOKMARKS_PATH)) {
      try {
        const current = JSON.parse(fs.readFileSync(BOOKMARKS_PATH, 'utf8'));
        auditCatalogQuality(current, { curated });
      } catch {
        rollbackLatest();
      }
    }
    if (!dryRun) {
      fs.writeFileSync(STATUS_PATH, JSON.stringify({
        ...prevStatus,
        status: 'error',
        lastAttemptAt: nowIso,
        lastErrorCode: safeErrorCode
      }, null, 2));
    }
    console.error(`Auto-update failed safely (${safeErrorCode}). Previous dataset preserved.`);
    throw err;
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const dryRun = args.includes('--dry-run');
  const skipNetwork = args.includes('--skip-network');
  const maxArg = args.find(a => a.startsWith('--max-health='));
  const maxHealthProbes = maxArg ? parseInt(maxArg.split('=')[1], 10) || 180 : 180;

  runAutoUpdate({ dryRun, skipNetwork, maxHealthProbes })
    .then(res => {
      console.log('Auto-update complete:', JSON.stringify(res, null, 2));
    })
    .catch(() => {
      process.exitCode = 1;
    });
}
