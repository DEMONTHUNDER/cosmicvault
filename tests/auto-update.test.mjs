import test from 'node:test';
import assert from 'node:assert/strict';
import { auditCatalogQuality, runAutoUpdate } from '../scripts/auto-update.mjs';
import { evaluateResource, buildCuratedLayer } from '../scripts/ranking-engine.mjs';
import { selectPriorityTargets } from '../scripts/check-health.mjs';

test('auditCatalogQuality enforces clean URLs, monotonic FMHY order, deduplication & HTML sanitization', () => {
  const validItems = Array.from({ length: 5000 }, (_, i) => ({
    id: `bv_fmhy_${i}`,
    name: `Site ${i}`,
    url: `https://site${i}.example/`,
    topic: 'dev',
    sub: 'Developer Tools',
    tweetHook: 'Clean developer utility',
    origin: 'fmhy',
    fmhyOrder: i
  }));
  const curated = [{ id: 'bv_add_1', name: 'Curated Tool', url: 'https://curated.example/' }];
  const allValid = [...validItems, { ...curated[0], topic: 'dev', sub: 'Developer Tools', tweetHook: 'Extra tool', origin: 'additional' }];

  const res = auditCatalogQuality(allValid, { curated, minFmhy: 5000 });
  assert.equal(res.passed, true);
  assert.equal(res.fmhyCount, 5000);
  assert.equal(res.additionalCount, 1);

  // Rejects XSS HTML payloads
  const withHtml = [...allValid];
  withHtml[10] = { ...withHtml[10], tweetHook: '<script>alert(1)</script>' };
  assert.throws(() => auditCatalogQuality(withHtml, { curated, minFmhy: 5000 }), /QUALITY_GATE_UNSANITIZED_HTML/);

  // Rejects duplicate URLs
  const withDup = [...allValid];
  withDup[12] = { ...withDup[12], url: 'https://site0.example/' };
  assert.throws(() => auditCatalogQuality(withDup, { curated, minFmhy: 5000 }), /QUALITY_GATE_DUPLICATE_URL/);

  // Rejects broken FMHY order
  const badOrder = [...allValid];
  badOrder[20] = { ...badOrder[20], fmhyOrder: 5 };
  assert.throws(() => auditCatalogQuality(badOrder, { curated, minFmhy: 5000 }), /QUALITY_GATE_FMHY_ORDER_BROKEN/);
});

test('health checks elevate verified live fast sites and exclude confirmed down endpoints from Top Picks', () => {
  const domainRanks = { 'healthy.example': 1500, 'dead.example': 1500 };
  const healthChecks = {
    byId: {
      bv_healthy: { ok: true, status: 'up', httpStatus: 200, latencyMs: 280, checkedAt: new Date().toISOString() },
      bv_dead: { ok: false, status: 'down', httpStatus: 404, latencyMs: 120, checkedAt: new Date().toISOString() }
    }
  };
  const base = {
    topic: 'streaming',
    sub: 'Stream Aggregators',
    tweetHook: '4K HDR streaming with Dual Audio, External Subs, Free.',
    tags: ['4K HDR', 'Dual Audio', 'Free'],
    origin: 'fmhy',
    fmhyRecommended: true
  };

  const items = [
    { ...base, id: 'bv_healthy', name: 'Healthy Stream', url: 'https://healthy.example/', fmhyOrder: 0 },
    { ...base, id: 'bv_dead', name: 'Dead Stream', url: 'https://dead.example/', fmhyOrder: 1 }
  ];

  const evalHealthy = evaluateResource(items[0], { domainRanks, healthChecks });
  const evalDead = evaluateResource(items[1], { domainRanks, healthChecks });
  assert.ok(evalHealthy.breakdown.reliability > evalDead.breakdown.reliability);
  assert.ok(evalHealthy.breakdown.performanceSpeed > evalDead.breakdown.performanceSpeed);
  assert.equal(evalDead.technicalDetails.healthStatus, 'down');

  const layer = buildCuratedLayer(items, { domainRanks, healthChecks });
  const topCat = layer.topPicksByCategory.streaming || [];
  assert.ok(topCat.includes('bv_healthy'), 'Healthy live HTTPS site must qualify for Top Picks');
  assert.ok(!topCat.includes('bv_dead'), 'Confirmed down 404 site must be excluded from Top Picks');
  assert.ok(!layer.aiCandidateIds.includes('bv_dead'), 'Confirmed down site must not be AI-suggested');
});

test('selectPriorityTargets prioritizes picks, added entries & skips recently probed URLs', () => {
  const recentIso = new Date().toISOString();
  const bookmarks = [
    { id: 'bv_added', name: 'Added', url: 'https://added.example/', origin: 'fmhy', fmhyRecommended: false },
    { id: 'bv_pick', name: 'Pick', url: 'https://pick.example/', origin: 'additional', featured: true },
    { id: 'bv_cached', name: 'Cached', url: 'https://cached.example/', origin: 'additional', featured: true }
  ];
  const targets = selectPriorityTargets(bookmarks, {
    addedIds: new Set(['bv_added']),
    existingChecks: { byId: { bv_cached: { ok: true, checkedAt: recentIso } } },
    maxProbes: 10
  });
  const ids = targets.map(t => t.id);
  assert.equal(ids[0], 'bv_added');
  assert.ok(ids.includes('bv_pick'));
  assert.ok(!ids.includes('bv_cached'));
});

test('runAutoUpdate dry-run validates live production catalog quality gate', async () => {
  const res = await runAutoUpdate({ dryRun: true, skipNetwork: true });
  assert.equal(res.dryRun, true);
  assert.equal(res.qualityAudit.passed, true);
  assert.ok(res.qualityAudit.fmhyCount >= 20000);
  assert.ok(res.qualityAudit.additionalCount >= 100);
});
