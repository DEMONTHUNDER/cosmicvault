import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const ROOT = path.resolve(__dirname, '..');
const DATA_DIR = path.join(ROOT, 'data');

function readJson(file, fallback) {
  if (!fs.existsSync(file)) return fallback;
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}

function stableUpdateId(resourceId, type, dateIso) {
  const day = String(dateIso || '').slice(0, 10);
  const h = crypto.createHash('sha1').update(`${resourceId}|${type}|${day}`).digest('hex').slice(0, 12);
  return `upd_${h}`;
}

/**
 * Build a factual, non-fabricated "What's New" ledger from:
 * 1) Real newly added/updated items recorded during syncs (addedIds / updatedIds)
 * 2) Real live HTTP health verification timestamps from data/health-checks.json
 * 3) Existing persisted updates in data/updates.json (retained up to 90 days)
 */
export function buildUpdatesLedger({
  bookmarks = [],
  healthChecks = {},
  existingUpdates = [],
  addedIds = new Set(),
  updatedIds = new Set(),
  nowIso = new Date().toISOString(),
  maxEntries = 120
} = {}) {
  const byId = new Map(bookmarks.map(b => [b.id, b]));
  const dedup = new Map();
  const cutoffMs = Date.now() - 90 * 24 * 3600 * 1000;

  const pushEvent = (ev) => {
    if (!ev || !ev.resourceId || !ev.type || !ev.date) return;
    if (!byId.has(ev.resourceId)) return;
    const ms = Date.parse(ev.date);
    if (!Number.isFinite(ms) || ms < cutoffMs) return;
    // Deduplicate: one event per resourceId + type
    const key = `${ev.resourceId}::${ev.type}`;
    const prev = dedup.get(key);
    if (!prev || Date.parse(prev.date) < ms) {
      dedup.set(key, ev);
    }
  };

  // 1. Retain existing factual update records
  for (const ev of (Array.isArray(existingUpdates) ? existingUpdates : [])) {
    pushEvent(ev);
  }

  // 2. Record newly added resources from this sync
  for (const id of addedIds) {
    const b = byId.get(id);
    if (!b) continue;
    pushEvent({
      updateId: stableUpdateId(id, 'added', nowIso),
      resourceId: id,
      type: 'added',
      description: `Added to ${b.sub || b.topic || 'directory'}.`,
      date: b.updatedAt || nowIso,
      source: b.origin === 'additional' ? 'curated-addition' : 'fmhy-sync'
    });
  }

  // 3. Record updated resources from this sync
  for (const id of updatedIds) {
    const b = byId.get(id);
    if (!b) continue;
    pushEvent({
      updateId: stableUpdateId(id, 'updated', nowIso),
      resourceId: id,
      type: 'updated',
      description: `Updated listing details in ${b.sub || b.topic || 'directory'}.`,
      date: b.updatedAt || nowIso,
      source: 'fmhy-sync'
    });
  }

  // 4. Record real live health check verifications (status === 'up' with actual checkedAt)
  const healthMap = healthChecks.byId || healthChecks || {};
  for (const [id, hc] of Object.entries(healthMap)) {
    if (!hc || hc.status !== 'up' || !hc.checkedAt) continue;
    const latencyNote = typeof hc.latencyMs === 'number' ? `, ${hc.latencyMs}ms` : '';
    pushEvent({
      updateId: stableUpdateId(id, 'verified', hc.checkedAt),
      resourceId: id,
      type: 'verified',
      description: `Verified live (HTTP ${hc.httpStatus || 200}${latencyNote}).`,
      date: hc.checkedAt,
      source: 'live-health-check'
    });
  }

  return Array.from(dedup.values())
    .sort((a, b) => Date.parse(b.date) - Date.parse(a.date))
    .slice(0, maxEntries);
}

export function runUpdatesBuild({ addedIds = new Set(), updatedIds = new Set() } = {}) {
  const bookmarks = readJson(path.join(DATA_DIR, 'bookmarks.json'), []);
  const healthChecks = readJson(path.join(DATA_DIR, 'health-checks.json'), { byId: {} });
  const updatesPath = path.join(DATA_DIR, 'updates.json');
  const existingUpdates = readJson(updatesPath, []);

  const ledger = buildUpdatesLedger({
    bookmarks,
    healthChecks,
    existingUpdates,
    addedIds,
    updatedIds
  });

  const tmp = `${updatesPath}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(ledger, null, 2));
  fs.renameSync(tmp, updatesPath);
  return ledger;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const ledger = runUpdatesBuild();
  console.log(`Built data/updates.json (${ledger.length} factual update records).`);
}
