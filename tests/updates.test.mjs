import test from 'node:test';
import assert from 'node:assert/strict';
import { buildUpdatesLedger } from '../scripts/build-updates.mjs';

test('buildUpdatesLedger records factual additions, updates, and live verifications without fabrication', () => {
  const now = new Date().toISOString();
  const bookmarks = [
    { id: 'bv_1', name: 'Site One', url: 'https://one.example/', topic: 'ai', sub: 'Official Model Sites', origin: 'fmhy', updatedAt: now },
    { id: 'bv_2', name: 'Site Two', url: 'https://two.example/', topic: 'dev', sub: 'Developer Tools', origin: 'additional', updatedAt: now }
  ];
  const healthChecks = {
    byId: {
      bv_1: { status: 'up', httpStatus: 200, latencyMs: 145, checkedAt: now },
      bv_missing: { status: 'up', httpStatus: 200, latencyMs: 100, checkedAt: now }
    }
  };

  const ledger = buildUpdatesLedger({
    bookmarks,
    healthChecks,
    addedIds: new Set(['bv_2']),
    updatedIds: new Set(['bv_1']),
    nowIso: now
  });

  // 3 distinct events: bv_2 added, bv_1 updated, bv_1 verified (bv_missing ignored because not in bookmarks)
  assert.equal(ledger.length, 3);
  assert.ok(ledger.some(e => e.resourceId === 'bv_2' && e.type === 'added'));
  assert.ok(ledger.some(e => e.resourceId === 'bv_1' && e.type === 'updated'));
  assert.ok(ledger.some(e => e.resourceId === 'bv_1' && e.type === 'verified' && e.description.includes('145ms')));
  assert.ok(!ledger.some(e => e.resourceId === 'bv_missing'));

  // Deduplicates same resourceId + type across repeated runs
  const secondRun = buildUpdatesLedger({
    bookmarks,
    healthChecks,
    existingUpdates: ledger,
    addedIds: new Set(['bv_2']),
    nowIso: now
  });
  assert.equal(secondRun.filter(e => e.resourceId === 'bv_2' && e.type === 'added').length, 1);
});
