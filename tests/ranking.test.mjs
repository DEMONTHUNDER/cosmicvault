import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_RANKING_CONFIG,
  evaluateResource,
  buildCuratedLayer
} from '../scripts/ranking-engine.mjs';

test('priority weights enforce exact 9-criterion descending hierarchy', () => {
  const w = DEFAULT_RANKING_CONFIG.weights;
  const order = [
    w.contentQuality,
    w.features,
    w.reliability,
    w.popularityTraffic,
    w.safetyTrust,
    w.freeValue,
    w.performanceSpeed,
    w.uniqueness,
    w.uxEase
  ];
  for (let i = 0; i < order.length - 1; i++) {
    assert.ok(order[i] > order[i + 1], `Weight at index ${i} (${order[i]}) must exceed ${order[i + 1]}`);
  }
});

test('exceptional verified 4K quality resource outranks higher-traffic inferior site', () => {
  const domainRanks = {
    'popular-ads.example': 500,     // Very high traffic
    'exceptional-4k.example': 90000 // Moderate traffic
  };

  const popularInferior = {
    id: 'bv_pop_lowq',
    name: 'Popular Inferior',
    url: 'https://popular-ads.example/',
    topic: 'streaming',
    sub: 'Movies & TV Streams',
    tweetHook: 'Video links.',
    tags: [],
    origin: 'fmhy',
    fmhyRecommended: false
  };

  const exceptionalQuality = {
    id: 'bv_exc_4k',
    name: 'Exceptional 4K Hub',
    url: 'https://exceptional-4k.example/',
    topic: 'streaming',
    sub: 'Movies & TV Streams',
    tweetHook: '4K HDR streaming with Dual Audio, External Subs, Ad-Toggle, Open Source, No Sign-Up.',
    tags: ['4K HDR', 'Dual Audio', 'External Subs', 'Open Source'],
    origin: 'fmhy',
    fmhyRecommended: true
  };

  const resInferior = evaluateResource(popularInferior, { domainRanks });
  const resExceptional = evaluateResource(exceptionalQuality, { domainRanks });

  assert.ok(
    resExceptional.score > resInferior.score,
    `Exceptional quality (${resExceptional.score}) must outrank traffic-only site (${resInferior.score})`
  );
  assert.ok(resExceptional.breakdown.contentQuality > resInferior.breakdown.popularityTraffic);
});

test('never fabricates missing traffic or security data and distinguishes evidence from estimates', () => {
  const obscure = {
    id: 'bv_obscure',
    name: 'Obscure Unranked Tool',
    url: 'https://unranked-obscure.example/',
    topic: 'utilities',
    sub: 'PDF, Text & File Tools',
    tweetHook: 'Simple converter.',
    tags: [],
    origin: 'fmhy',
    fmhyRecommended: false
  };

  const res = evaluateResource(obscure, { domainRanks: {} });
  assert.equal(res.trancoRank, null);
  assert.ok(res.missingEvidence.includes('traffic-unavailable'));
  assert.ok(res.missingEvidence.includes('content-quality-unverified'));
  assert.ok(res.missingEvidence.includes('security-audit-unverified'));
  assert.equal(res.confidence, 'low');
});

test('editorial picks, FMHY stars, AI candidates stay separated & AI suggestions are NOT auto-approved', () => {
  const domainRanks = {
    'approved.example': 1000,
    'candidate.example': 800,
    'rejected.example': 700,
    'ordinary.example': 0
  };

  const items = [
    {
      id: 'bv_fmhy_star',
      name: 'FMHY Starred Original',
      url: 'https://fmhy-star.example/',
      topic: 'privacy',
      sub: 'Adblocking & DNS',
      tweetHook: '4K / Open Source adblocker.',
      tags: ['Open Source', 'Free'],
      origin: 'fmhy',
      fmhyOrder: 0,
      fmhyRecommended: true
    },
    {
      id: 'bv_ai_cand',
      name: 'High Scoring AI Candidate',
      url: 'https://candidate.example/',
      topic: 'streaming',
      sub: 'Movies & TV Streams',
      tweetHook: '4K HDR streaming with Dual Audio, External Subs, Ad-Toggle, Free.',
      tags: ['4K HDR', 'Dual Audio', 'Free', 'No Sign-Up'],
      origin: 'fmhy',
      fmhyOrder: 1,
      fmhyRecommended: false
    },
    {
      id: 'bv_rejected_cand',
      name: 'Editor Rejected Candidate',
      url: 'https://rejected.example/',
      topic: 'streaming',
      sub: 'Movies & TV Streams',
      tweetHook: '4K HDR streaming with Dual Audio, Open Source.',
      tags: ['4K HDR', 'Dual Audio', 'Open Source'],
      origin: 'fmhy',
      fmhyOrder: 2,
      fmhyRecommended: false
    },
    {
      id: 'bv_low_sparse',
      name: 'Irrelevant Sparse Entry',
      url: 'https://ordinary.example/',
      topic: 'gems',
      sub: 'Empty Niche Bucket',
      tweetHook: 'Plain page.',
      tags: [],
      origin: 'fmhy',
      fmhyOrder: 3,
      fmhyRecommended: false
    },
    {
      id: 'bv_editor_approved',
      name: 'Approved Editor Pick',
      url: 'https://approved.example/',
      topic: 'design',
      sub: 'UI & Web Inspiration',
      tweetHook: '4K high-res design system with Free Tier.',
      tags: ['Free Tier', 'Open Source'],
      origin: 'additional',
      source: 'curated',
      fmhyOrder: null,
      editorsPick: true
    }
  ];

  const editorial = {
    approvedIds: ['bv_editor_approved'],
    rejectedCandidateIds: ['bv_rejected_cand']
  };

  const beforeOrders = items.map(x => x.fmhyOrder);
  const layer = buildCuratedLayer(items, { domainRanks, editorial });

  // Original array & FMHY ordering remain untouched
  assert.deepEqual(items.map(x => x.fmhyOrder), beforeOrders);

  // FMHY star preserved
  assert.ok(layer.fmhyRecommendedIds.includes('bv_fmhy_star'));

  // Approved editor pick is in editorsPickIds
  assert.ok(layer.editorsPickIds.includes('bv_editor_approved'));

  // AI candidate is flagged ONLY as candidate and NEVER auto-promoted to editorsPickIds
  assert.ok(layer.aiCandidateIds.includes('bv_ai_cand'));
  assert.ok(!layer.editorsPickIds.includes('bv_ai_cand'));

  // Rejected candidate stays out of both aiCandidateIds and editorsPickIds
  assert.ok(!layer.aiCandidateIds.includes('bv_rejected_cand'));
  assert.ok(!layer.editorsPickIds.includes('bv_rejected_cand'));

  // Sparse low-quality subsection is NOT padded with irrelevant picks
  assert.equal(layer.topPicksBySubsection['gems::Empty Niche Bucket'], undefined);
  assert.ok(layer.topPicksBySubsection['streaming::Movies & TV Streams'].includes('bv_ai_cand'));
});

test('supports FMHY Superstar tier, mirrors/status reliability evidence, and Layer A collections', () => {
  const superstarItem = {
    id: 'bv_super',
    name: 'Superstar Streaming',
    url: 'https://superstar.example/',
    topic: 'streaming',
    sub: 'Stream Aggregators',
    fmhyPage: 'video',
    originalSection: 'Streaming Sites',
    originalSubSection: 'Stream Aggregators',
    origin: 'fmhy',
    fmhyOrder: 0,
    fmhyTier: 'superstar',
    fmhyRecommended: true,
    tweetHook: '4K / Dual Audio / External Subs / Ad-Toggle',
    tags: ['4K', 'Dual Audio', 'External Subs', 'Ad-Toggle'],
    mirrors: [{ label: '2', url: 'https://superstar-backup.example/' }],
    metaLinks: [{ label: 'Status', url: 'https://status.superstar.example/' }]
  };

  const layer = buildCuratedLayer([superstarItem], {
    domainRanks: { 'superstar.example': 15000 }
  });

  const rk = layer.rankingsById.bv_super;
  assert.equal(rk.editorialStatus.fmhySuperstar, true);
  assert.ok(rk.breakdown.reliability >= 300);
  assert.ok(layer.popularIds.includes('bv_super'));
  assert.ok(layer.highQualityIds.includes('bv_super'));
  assert.ok(layer.topPicksByFmhySubsection['video::Streaming Sites::Stream Aggregators'].includes('bv_super'));
});
