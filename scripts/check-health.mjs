import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { validateAndCanonUrl } from './fmhy-core.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const ROOT = path.resolve(__dirname, '..');
const DATA_DIR = path.join(ROOT, 'data');

const PARKED_PAGE_RE = /\b(domain is for sale|buy this domain|this domain may be for sale|domain has expired|account suspended|hugedomains|sedoparking|dan\.com\/buy|parkingcrew)\b/i;

function readJson(file, fallback) {
  if (!fs.existsSync(file)) return fallback;
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}

export function selectPriorityTargets(bookmarks, {
  curation = {},
  editorial = {},
  addedIds = new Set(),
  existingChecks = {},
  maxProbes = 240,
  recheckAfterHours = 20
} = {}) {
  const cutoffMs = Date.now() - recheckAfterHours * 3600 * 1000;
  const approvedSet = new Set(editorial.approvedIds || []);
  const editorsSet = new Set(curation.editorsPickIds || []);
  const topSet = new Set([
    ...Object.values(curation.topPicksByCategory || {}).flat(),
    ...Object.values(curation.topPicksBySubsection || {}).flat()
  ]);
  const aiCandSet = new Set(curation.aiCandidateIds || []);

  const scored = [];
  for (const b of bookmarks) {
    if (!validateAndCanonUrl(b.url)) continue;
    const prev = existingChecks.byId?.[b.id];
    const prevMs = prev?.checkedAt ? Date.parse(prev.checkedAt) : 0;
    if (prevMs && prevMs > cutoffMs) continue;

    let priority = 0;
    if (addedIds.has(b.id)) priority += 2000;
    if (approvedSet.has(b.id) || editorsSet.has(b.id) || b.featured) priority += 800;
    if (topSet.has(b.id) || b.topPick) priority += 600;
    if (b.origin === 'additional') priority += 400;
    if (aiCandSet.has(b.id)) priority += 300;
    if (b.fmhyTier === 'superstar') priority += 200;
    if (b.fmhyRecommended) priority += 100;
    if (priority === 0 && !prev) continue;

    scored.push({ b, priority: priority + (prevMs ? 0 : 50) });
  }

  scored.sort((a, b) => b.priority - a.priority);
  return scored.slice(0, maxProbes).map(x => x.b);
}

export async function probeSingleUrl(url, { timeoutMs = 5500 } = {}) {
  const v = validateAndCanonUrl(url);
  if (!v) return { ok: false, status: 'invalid', httpStatus: null, latencyMs: null };

  const checkedAt = new Date().toISOString();
  const attempt = async (method, useRange = false) => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    const t0 = Date.now();
    try {
      const headers = {
        'User-Agent': 'Mozilla/5.0 (compatible; BookmarkVaultHealth/2.0)',
        'Accept': 'text/html,application/xhtml+xml,*/*;q=0.8'
      };
      if (useRange) headers.Range = 'bytes=0-4095';
      const res = await fetch(v.url, { method, redirect: 'follow', signal: controller.signal, headers });
      const latencyMs = Date.now() - t0;
      const status = res.status;
      let parked = false;
      if (method === 'GET' && status >= 200 && status < 400) {
        const ct = String(res.headers.get('content-type') || '');
        if (ct.includes('text/html')) {
          const text = (await res.text()).slice(0, 4096);
          if (PARKED_PAGE_RE.test(text)) parked = true;
        } else {
          res.body?.cancel?.();
        }
      } else {
        res.body?.cancel?.();
      }
      const cfOrWaf = Boolean(
        res.headers.get('cf-ray') ||
        res.headers.get('cf-mitigated') ||
        /cloudflare|ddos-guard|akamai/i.test(res.headers.get('server') || '')
      );
      return { status, latencyMs, parked, cfOrWaf, finalUrl: res.url || v.url };
    } finally {
      clearTimeout(timer);
    }
  };

  try {
    let r = await attempt('HEAD');
    if (r.status === 405 || r.status === 501 || r.status === 400 || r.status === 403) {
      try {
        r = await attempt('GET', true);
      } catch {
        // Keep HEAD result if GET failed
      }
    }
    if (r.parked) {
      return { ok: false, status: 'down', reason: 'parked-domain', httpStatus: r.status, latencyMs: r.latencyMs, checkedAt };
    }
    if (r.status >= 200 && r.status < 400) {
      return { ok: true, status: 'up', httpStatus: r.status, latencyMs: r.latencyMs, finalUrl: r.finalUrl, checkedAt };
    }
    if ((r.status === 403 || r.status === 429) && r.cfOrWaf) {
      return { ok: null, status: 'bot-gated', httpStatus: r.status, latencyMs: r.latencyMs, checkedAt };
    }
    if (r.status === 404 || r.status === 410 || r.status >= 500) {
      return { ok: false, status: 'down', httpStatus: r.status, latencyMs: r.latencyMs, checkedAt };
    }
    return { ok: null, status: 'bot-gated', httpStatus: r.status, latencyMs: r.latencyMs, checkedAt };
  } catch (err) {
    const reason = err?.name === 'AbortError' ? 'timeout' : 'network-error';
    return { ok: null, status: 'unreachable', reason, httpStatus: null, latencyMs: null, checkedAt };
  }
}

export async function runPriorityHealthChecks({
  bookmarksPath = path.join(DATA_DIR, 'bookmarks.json'),
  curationPath = path.join(DATA_DIR, 'curation-layer.json'),
  editorialPath = path.join(DATA_DIR, 'editorial-picks.json'),
  healthPath = path.join(DATA_DIR, 'health-checks.json'),
  addedIds = new Set(),
  maxProbes = 200,
  concurrency = 12,
  dryRun = false
} = {}) {
  const bookmarks = readJson(bookmarksPath, []);
  const curation = readJson(curationPath, {});
  const editorial = readJson(editorialPath, {});
  const existing = readJson(healthPath, { _meta: {}, byId: {} });

  const targets = selectPriorityTargets(bookmarks, {
    curation,
    editorial,
    addedIds,
    existingChecks: existing,
    maxProbes
  });

  const nextById = { ...(existing.byId || {}) };
  let cursor = 0;
  async function worker() {
    while (cursor < targets.length) {
      const idx = cursor++;
      const item = targets[idx];
      nextById[item.id] = await probeSingleUrl(item.url);
    }
  }
  await Promise.all(Array.from({ length: Math.min(concurrency, Math.max(1, targets.length)) }, () => worker()));

  const validIds = new Set(bookmarks.map(b => b.id));
  const pruned = {};
  let upCount = 0, downCount = 0, gatedCount = 0;
  for (const [id, rec] of Object.entries(nextById)) {
    if (!validIds.has(id)) continue;
    pruned[id] = rec;
    if (rec.status === 'up') upCount++;
    else if (rec.status === 'down') downCount++;
    else gatedCount++;
  }

  const out = {
    _meta: {
      checkedAt: new Date().toISOString(),
      probedThisRun: targets.length,
      totalTracked: Object.keys(pruned).length,
      upCount,
      botGatedCount: gatedCount,
      downCount
    },
    byId: pruned
  };

  if (!dryRun) {
    const tmpOut = `${healthPath}.tmp`;
    fs.writeFileSync(tmpOut, JSON.stringify(out, null, 2));
    fs.renameSync(tmpOut, healthPath);
  }
  return out._meta;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const dryRun = process.argv.includes('--dry-run');
  runPriorityHealthChecks({ dryRun, maxProbes: 80 }).then(meta => {
    console.log('Health checkmark audit:', JSON.stringify(meta, null, 2));
  });
}
