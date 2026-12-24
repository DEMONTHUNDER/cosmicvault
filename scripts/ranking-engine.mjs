import { validateAndCanonUrl, cleanText } from './fmhy-core.mjs';

/**
 * Exact 9-criterion priority weights in strictly descending order:
 * 1. Content Quality (2800) > 2. Features (1400) > 3. Reliability (700)
 * > 4. Popularity/Traffic (360) > 5. Safety/Trust (200) > 6. Value/Free (110)
 * > 7. Performance (60) > 8. Uniqueness (32) > 9. UX (16).
 */
export const DEFAULT_RANKING_CONFIG = {
  weights: {
    contentQuality: 2800,
    features: 1400,
    reliability: 700,
    popularityTraffic: 360,
    safetyTrust: 200,
    freeValue: 110,
    performanceSpeed: 60,
    uniqueness: 32,
    uxEase: 16
  },
  thresholds: {
    topPickMinScore: 1550,
    aiCandidateMinScore: 1450,
    highConfidenceMinSignals: 3,
    mediumConfidenceMinSignals: 2,
    maxPicksPerCategory: 12,
    maxPicksPerSubsection: 6
  }
};

const QUALITY_PATTERNS = [
  { re: /\b4k hdr\b/i, score: 1.0, label: '4K HDR capability explicitly stated' },
  { re: /\b4k\b/i, score: 0.92, label: '4K streaming/media capability explicitly stated' },
  { re: /\blossless|flac|24-?bit\b/i, score: 0.9, label: 'Lossless high-resolution audio explicitly stated' },
  { re: /\b(high[- ]?res(olution)?|retina|1080p|ultra[- ]?hd|studio[- ]?grade)\b/i, score: 0.72, label: 'High-resolution/HD quality explicitly stated' },
  { re: /\b(multi[- ]?server|direct|curated|verified)\b/i, score: 0.55, label: 'Curated/multi-source quality signal' }
];

const FEATURE_PATTERNS = [
  { re: /\bdual audio\b/i, label: 'Dual Audio' },
  { re: /\bexternal subs?\b/i, label: 'External Subs' },
  { re: /\bad[- ]?toggle\b/i, label: 'Ad-Toggle' },
  { re: /\bsub\/dub\b/i, label: 'Sub/Dub' },
  { re: /\bauto[- ]?next\b/i, label: 'Auto-Next' },
  { re: /\bopen[- ]?source\b/i, label: 'Open Source' },
  { re: /\bself[- ]?host\b/i, label: 'Self-Host' },
  { re: /\b(api|cli|docker|local ai|offline|webgl)\b/i, label: 'Technical / Power Feature' }
];

function clamp01(n) {
  return Math.max(0, Math.min(1, Number.isFinite(n) ? n : 0));
}

function getHostname(url) {
  const v = validateAndCanonUrl(url);
  if (!v) return '';
  try {
    return new URL(v.canon).hostname.replace(/^www\./, '').toLowerCase();
  } catch {
    return '';
  }
}

/**
 * Evaluate a single resource across the 9 strict priority criteria without
 * fabricating unavailable metrics. Distinguishes verified evidence from estimates.
 */
export function evaluateResource(item, {
  domainRanks = {},
  editorial = {},
  healthChecks = {},
  xviralHighlights = {},
  config = DEFAULT_RANKING_CONFIG,
  nowIso = new Date().toISOString()
} = {}) {
  const weights = { ...DEFAULT_RANKING_CONFIG.weights, ...(config.weights || {}) };
  const approvedSet = new Set(editorial.approvedIds || []);
  const rejectedSet = new Set(editorial.rejectedCandidateIds || []);
  const assessment = (editorial.customAssessments && editorial.customAssessments[item.id]) || {};
  const healthMap = healthChecks.byId || healthChecks || {};
  const health = healthMap[item.id] || null;
  const highlightsMap = xviralHighlights.highlightsByCanon || xviralHighlights || {};
  const canonUrl = validateAndCanonUrl(item.url)?.canon || '';
  const xviral = canonUrl ? (highlightsMap[canonUrl] || null) : null;

  const evidence = [];
  const missingEvidence = [];
  const blob = `${item.name || ''} ${item.tweetHook || ''} ${(item.tags || []).join(' ')} ${item.section || ''}`;
  const tagsLower = new Set((item.tags || []).map(t => String(t).toLowerCase()));
  const host = getHostname(item.url);

  // 1. Content Quality (explicit resolution/quality or verified editorial assessment)
  let qualityRatio = 0;
  if (typeof assessment.qualityRatio === 'number') {
    qualityRatio = clamp01(assessment.qualityRatio);
    evidence.push({
      criterion: 'contentQuality',
      status: 'verified',
      source: 'editorial-assessment',
      detail: cleanText(assessment.qualityNote || 'Verified editorial quality assessment', 140)
    });
  } else {
    for (const qp of QUALITY_PATTERNS) {
      if (qp.re.test(blob)) {
        qualityRatio = Math.max(qualityRatio, qp.score);
        evidence.push({
          criterion: 'contentQuality',
          status: 'explicit',
          source: item.origin === 'additional' ? 'curated-metadata' : 'source-description',
          detail: qp.label
        });
        break;
      }
    }
    if (qualityRatio === 0 && (item.fmhyTier === 'superstar' || item._superstar || item.fmhyRecommended || item._starred || approvedSet.has(item.id))) {
      qualityRatio = (item.fmhyTier === 'superstar' || item._superstar) ? 0.78 : 0.65;
      evidence.push({
        criterion: 'contentQuality',
        status: 'estimated',
        source: approvedSet.has(item.id)
          ? 'editorial-pick'
          : (item.fmhyTier === 'superstar' || item._superstar ? 'fmhy-superstar' : 'fmhy-starred'),
        detail: (item.fmhyTier === 'superstar' || item._superstar)
          ? 'FMHY Superstar (🌟) designation indicates top-tier community quality'
          : 'Recommended status indicates strong vetted quality (media resolution spec unstated)'
      });
    }
    if (qualityRatio === 0) {
      missingEvidence.push('content-quality-unverified');
    }
  }

  // 2. Website Popularity & Estimated Traffic (real Tranco Top 1M rank only — never fabricated)
  let trafficRatio = 0;
  const rawRank = domainRanks[host];
  const isMultiTenant = /^(github\.com|gitlab\.com|codeberg\.org|reddit\.com|docs\.google\.com|drive\.google\.com|huggingface\.co|youtube\.com|t\.me|discord\.gg)$/i.test(host);
  const pathDepth = (() => {
    try { return new URL(item.url).pathname.replace(/\/+$/, ''); } catch { return ''; }
  })();
  if (typeof rawRank === 'number' && rawRank > 0) {
    // Log scale from rank 1 (1.0) down to rank 1,000,000 (~0.08)
    const rawRatio = clamp01(1 - (Math.log10(rawRank) / 6.2));
    // Do not attribute root GitHub/Reddit traffic to a single repo/page
    trafficRatio = (isMultiTenant && pathDepth.length > 0) ? Math.min(0.28, rawRatio * 0.35) : rawRatio;
    evidence.push({
      criterion: 'popularityTraffic',
      status: isMultiTenant && pathDepth.length > 0 ? 'estimated' : 'verified',
      source: 'tranco-top-1m',
      detail: isMultiTenant && pathDepth.length > 0
        ? `Host rank #${rawRank.toLocaleString('en-US')} capped for shared multi-tenant platform`
        : `Tranco global domain rank #${rawRank.toLocaleString('en-US')}`
    });
  } else {
    missingEvidence.push('traffic-unavailable');
  }
  if (xviral?.viralFeatured && trafficRatio < 0.34) {
    trafficRatio = 0.34;
    evidence.push({
      criterion: 'popularityTraffic',
      status: 'explicit',
      source: 'xviral-featured',
      detail: 'Featured in curated Viral X directory'
    });
  }

  // 3. Features & Functionality
  let featureMatches = 0;
  const detectedFeatures = [];
  for (const fp of FEATURE_PATTERNS) {
    if (fp.re.test(blob)) {
      featureMatches++;
      detectedFeatures.push(fp.label);
    }
  }
  const tagRichness = Math.min(1, (item.tags?.length || 0) / 4);
  const featureRatio = clamp01(Math.min(1, featureMatches * 0.28 + tagRichness * 0.2));
  if (detectedFeatures.length) {
    evidence.push({
      criterion: 'features',
      status: 'explicit',
      source: 'parsed-attributes',
      detail: `Verified features: ${detectedFeatures.slice(0, 5).join(', ')}`
    });
  } else {
    missingEvidence.push('explicit-features-unstated');
  }

  // 4. Reliability & Uptime
  let reliabilityRatio = 0;
  const hasMirrors = Array.isArray(item.mirrors) && item.mirrors.length > 0;
  const hasStatusPage = Array.isArray(item.metaLinks) && item.metaLinks.some(m => /status|mirrors?/i.test(m.label || ''));
  if (typeof assessment.reliabilityRatio === 'number') {
    reliabilityRatio = clamp01(assessment.reliabilityRatio);
    evidence.push({
      criterion: 'reliability',
      status: 'verified',
      source: 'editorial-assessment',
      detail: cleanText(assessment.reliabilityNote || 'Editorial reliability assessment', 140)
    });
  } else if (health?.status === 'down') {
    reliabilityRatio = 0.04;
    evidence.push({
      criterion: 'reliability',
      status: 'verified',
      source: 'live-health-check',
      detail: `Live health check failed (${health.httpStatus ? `HTTP ${health.httpStatus}` : (health.reason || 'offline')})`
    });
  } else if (/\bunstable|offline|dead|defunct\b/i.test(blob)) {
    reliabilityRatio = 0.05;
    evidence.push({ criterion: 'reliability', status: 'explicit', source: 'source-warning', detail: 'Stability warning present in source text' });
  } else if (health?.status === 'up') {
    reliabilityRatio = clamp01(0.74 + (hasMirrors ? 0.14 : 0) + (hasStatusPage ? 0.08 : 0) + (item.fmhyTier === 'superstar' ? 0.04 : 0));
    evidence.push({
      criterion: 'reliability',
      status: 'verified',
      source: 'live-health-check',
      detail: `Verified HTTP ${health.httpStatus || 200} live (${health.latencyMs ?? '-'}ms)`
    });
  } else if (hasMirrors || hasStatusPage || approvedSet.has(item.id) || item.fmhyRecommended || item._starred) {
    reliabilityRatio = 0.52 + (hasMirrors ? 0.2 : 0) + (hasStatusPage ? 0.16 : 0) + (item.fmhyTier === 'superstar' ? 0.08 : 0);
    reliabilityRatio = clamp01(reliabilityRatio);
    evidence.push({
      criterion: 'reliability',
      status: (hasMirrors || hasStatusPage) ? 'explicit' : 'estimated',
      source: hasMirrors || hasStatusPage ? 'source-mirrors+status' : 'directory-standing',
      detail: hasMirrors || hasStatusPage
        ? `Fallback ${hasMirrors ? `${item.mirrors.length} mirror(s)` : ''}${hasMirrors && hasStatusPage ? ' + ' : ''}${hasStatusPage ? 'status link' : ''} listed in upstream index`
        : 'Maintained recommended status (live uptime probe not run)'
    });
    missingEvidence.push('live-uptime-unmeasured');
  } else {
    reliabilityRatio = 0.2;
    missingEvidence.push('live-uptime-unmeasured');
  }

  // 5. Safety, Reputation & Trustworthiness
  let safetyRatio = 0;
  const isHttps = /^https:\/\//i.test(item.url || '');
  if (/\b(untrusted|malware|unsafe|scam|spyware)\b/i.test(blob)) {
    safetyRatio = 0;
    evidence.push({ criterion: 'safetyTrust', status: 'explicit', source: 'source-warning', detail: 'Safety warning flagged' });
  } else {
    if (isHttps) safetyRatio += 0.25;
    if (item.fmhyRecommended || item._starred) safetyRatio += 0.45;
    if (approvedSet.has(item.id) || item.source === 'curated') safetyRatio += 0.2;
    if (tagsLower.has('open source') || tagsLower.has('audited')) safetyRatio += 0.1;
    safetyRatio = clamp01(safetyRatio);
    if (safetyRatio >= 0.5) {
      evidence.push({
        criterion: 'safetyTrust',
        status: tagsLower.has('audited') ? 'verified' : 'estimated',
        source: item.fmhyRecommended ? 'fmhy-starred+https' : 'https+curated',
        detail: isHttps ? 'HTTPS verified; community/editorial standing checked' : 'Community standing checked'
      });
    } else {
      missingEvidence.push('security-audit-unverified');
    }
  }

  // 6. Free Features & Value for Money
  let freeRatio = 0;
  if (tagsLower.has('free') || tagsLower.has('open source') || tagsLower.has('unlimited') || /\b100% free|no cost|open[- ]?source\b/i.test(blob)) {
    freeRatio = 1.0;
    evidence.push({ criterion: 'freeValue', status: 'explicit', source: 'pricing-tags', detail: 'Free / open-source tier confirmed' });
  } else if (tagsLower.has('free tier') || /\bfreemium|free tier\b/i.test(blob)) {
    freeRatio = 0.65;
    evidence.push({ criterion: 'freeValue', status: 'explicit', source: 'pricing-tags', detail: 'Free tier / freemium model' });
  } else if (/\bpaid|subscription only\b/i.test(blob)) {
    freeRatio = 0.2;
  } else {
    freeRatio = 0.35;
    missingEvidence.push('pricing-model-unstated');
  }

  // 7. Performance & Loading Speed
  let perfRatio = 0.2;
  if (health?.status === 'up' && typeof health.latencyMs === 'number') {
    perfRatio = health.latencyMs < 600 ? 0.95 : health.latencyMs < 1400 ? 0.78 : health.latencyMs < 3000 ? 0.55 : 0.32;
    evidence.push({
      criterion: 'performanceSpeed',
      status: 'verified',
      source: 'live-latency-check',
      detail: `Measured response latency ${health.latencyMs}ms`
    });
  } else if (/\b(fast|lightweight|instant|static|zero clutter|no ads|ad-free)\b/i.test(blob)) {
    perfRatio = 0.85;
    evidence.push({ criterion: 'performanceSpeed', status: 'estimated', source: 'attribute-match', detail: 'Lightweight/low-clutter architecture noted' });
  }

  // 8. Uniqueness & Advanced Capabilities
  let uniqueRatio = 0.15;
  if (typeof assessment.uniquenessRatio === 'number') {
    uniqueRatio = clamp01(assessment.uniquenessRatio);
  } else if (/\b(unique|interactive|webgl|3d|shader|ai|mcp|all-in-one|unified|meta-search)\b/i.test(blob)) {
    uniqueRatio = 0.85;
  }

  // 9. User Experience & Ease of Use
  let uxRatio = 0.2;
  if (/\b(no sign[- ]?up|no account|clean|ad[- ]?toggle|dark ui|1[- ]?click|modern)\b/i.test(blob)) {
    uxRatio = 0.9;
  }

  const breakdown = {
    contentQuality: Math.round(qualityRatio * weights.contentQuality * 100) / 100,
    popularityTraffic: Math.round(trafficRatio * weights.popularityTraffic * 100) / 100,
    features: Math.round(featureRatio * weights.features * 100) / 100,
    reliability: Math.round(reliabilityRatio * weights.reliability * 100) / 100,
    safetyTrust: Math.round(safetyRatio * weights.safetyTrust * 100) / 100,
    freeValue: Math.round(freeRatio * weights.freeValue * 100) / 100,
    performanceSpeed: Math.round(perfRatio * weights.performanceSpeed * 100) / 100,
    uniqueness: Math.round(uniqueRatio * weights.uniqueness * 100) / 100,
    uxEase: Math.round(uxRatio * weights.uxEase * 100) / 100
  };

  const totalScore = Math.round(Object.values(breakdown).reduce((a, b) => a + b, 0) * 100) / 100;

  const verifiedOrExplicitCount = evidence.filter(e => e.status === 'verified' || e.status === 'explicit').length;
  const confidence = verifiedOrExplicitCount >= (config.thresholds?.highConfidenceMinSignals || 3)
    ? 'high'
    : verifiedOrExplicitCount >= (config.thresholds?.mediumConfidenceMinSignals || 2)
      ? 'medium'
      : 'low';

  const isFmhyRecommended = Boolean(item.fmhyRecommended || item._starred);
  const isApprovedEditorsPick = approvedSet.has(item.id) || Boolean(item.editorsPick && item.source === 'curated');
  const isAiSuggestedCandidate = !isApprovedEditorsPick
    && !rejectedSet.has(item.id)
    && totalScore >= (config.thresholds?.aiCandidateMinScore || 1450)
    && confidence !== 'low';

  return {
    id: item.id,
    name: item.name,
    url: item.url,
    topic: item.topic,
    sub: item.sub || item.originalSubSection || item.section || 'General',
    fmhyPage: item.fmhyPage || '',
    originalSection: item.originalSection || '',
    originalSubSection: item.originalSubSection || '',
    origin: item.origin || (item.source === 'curated' ? 'additional' : 'fmhy'),
    fmhyTier: item.fmhyTier || (item.fmhyRecommended ? 'star' : 'standard'),
    score: totalScore,
    breakdown,
    trancoRank: typeof rawRank === 'number' && rawRank > 0 ? rawRank : null,
    confidence,
    verifiedAt: nowIso,
    evidence,
    missingEvidence,
    editorialStatus: {
      fmhyRecommended: isFmhyRecommended,
      fmhySuperstar: item.fmhyTier === 'superstar' || Boolean(item._superstar),
      approvedEditorsPick: isApprovedEditorsPick,
      aiSuggestedCandidate: isAiSuggestedCandidate,
      editorialNote: assessment.editorialNote ? cleanText(assessment.editorialNote, 200) : null
    },
    technicalDetails: {
      protocol: isHttps ? 'https' : 'http',
      pricingModel: freeRatio >= 0.9 ? 'free' : freeRatio >= 0.6 ? 'freemium' : 'unknown',
      limitations: assessment.limitations ? cleanText(assessment.limitations, 160) : null,
      features: detectedFeatures,
      mirrorsCount: Array.isArray(item.mirrors) ? item.mirrors.length : 0,
      healthStatus: health?.status || 'unmeasured',
      latencyMs: typeof health?.latencyMs === 'number' ? health.latencyMs : null
    }
  };
}

/**
 * Build independent Layer A (Curated Discovery) strictly from evaluated records
 * without mutating Layer B (Complete FMHY Library original ordering).
 */
export function buildCuratedLayer(bookmarks, {
  domainRanks = {},
  editorial = {},
  healthChecks = {},
  xviralHighlights = {},
  config = DEFAULT_RANKING_CONFIG,
  nowIso = new Date().toISOString()
} = {}) {
  const th = { ...DEFAULT_RANKING_CONFIG.thresholds, ...(config.thresholds || {}) };
  const weights = { ...DEFAULT_RANKING_CONFIG.weights, ...(config.weights || {}) };
  const evaluated = bookmarks.map(b => evaluateResource(b, { domainRanks, editorial, healthChecks, xviralHighlights, config, nowIso }));
  const sortedByQualityRank = evaluated.slice().sort((a, b) => b.score - a.score);

  const rankingsById = {};
  for (const r of evaluated) {
    rankingsById[r.id] = {
      popularityScore: r.score,
      trancoRank: r.trancoRank,
      confidence: r.confidence,
      verifiedAt: r.verifiedAt,
      breakdown: r.breakdown,
      evidence: r.evidence,
      missingEvidence: r.missingEvidence,
      editorialStatus: r.editorialStatus,
      technicalDetails: r.technicalDetails
    };
  }

  const editorsPicks = sortedByQualityRank
    .filter(r => r.editorialStatus.approvedEditorsPick);

  const fmhyRecommendations = sortedByQualityRank
    .filter(r => r.editorialStatus.fmhyRecommended);

  // Candidates await human review — never auto-promoted into editorsPicks (exclude confirmed offline endpoints)
  const aiSuggestedCandidates = sortedByQualityRank
    .filter(r => r.editorialStatus.aiSuggestedCandidate && !r.editorialStatus.approvedEditorsPick && r.technicalDetails.healthStatus !== 'down')
    .slice(0, 60);

  const topPicksByCategory = {};
  const topPicksBySubsection = {};
  const topPicksByFmhySubsection = {};

  for (const r of sortedByQualityRank) {
    if (r.score < th.topPickMinScore || r.confidence === 'low') continue;
    if (r.technicalDetails.healthStatus === 'down' || r.technicalDetails.protocol !== 'https') continue;

    if (!topPicksByCategory[r.topic]) topPicksByCategory[r.topic] = [];
    if (topPicksByCategory[r.topic].length < th.maxPicksPerCategory) {
      topPicksByCategory[r.topic].push(r.id);
    }

    const subKey = `${r.topic}::${r.sub}`;
    if (!topPicksBySubsection[subKey]) topPicksBySubsection[subKey] = [];
    if (topPicksBySubsection[subKey].length < th.maxPicksPerSubsection) {
      topPicksBySubsection[subKey].push(r.id);
    }

    if (r.fmhyPage && (r.originalSection || r.sub)) {
      const fmhySubKey = `${r.fmhyPage}::${r.originalSection || ''}::${r.originalSubSection || r.sub}`;
      if (!topPicksByFmhySubsection[fmhySubKey]) topPicksByFmhySubsection[fmhySubKey] = [];
      if (topPicksByFmhySubsection[fmhySubKey].length < th.maxPicksPerSubsection) {
        topPicksByFmhySubsection[fmhySubKey].push(r.id);
      }
    }
  }

  // Layer A Discovery collections (popular, high-quality, exceptional tools — excluding down endpoints)
  const popularIds = evaluated
    .filter(r => r.trancoRank !== null && r.confidence !== 'low' && r.technicalDetails.healthStatus !== 'down')
    .sort((a, b) => (a.trancoRank - b.trancoRank) || (b.score - a.score))
    .slice(0, 60)
    .map(r => r.id);

  const highQualityIds = sortedByQualityRank
    .filter(r => r.breakdown.contentQuality >= weights.contentQuality * 0.65 && r.confidence !== 'low')
    .slice(0, 60)
    .map(r => r.id);

  const exceptionalToolIds = sortedByQualityRank
    .filter(r => r.score >= th.topPickMinScore && r.breakdown.features >= weights.features * 0.4 && r.confidence === 'high')
    .slice(0, 40)
    .map(r => r.id);

  return {
    generatedAt: nowIso,
    criteriaOrder: [
      'contentQuality',
      'features',
      'reliability',
      'popularityTraffic',
      'safetyTrust',
      'freeValue',
      'performanceSpeed',
      'uniqueness',
      'uxEase'
    ],
    summary: {
      totalEvaluated: evaluated.length,
      approvedEditorsPicks: editorsPicks.length,
      fmhyRecommendedPreserved: fmhyRecommendations.length,
      aiSuggestedCandidates: aiSuggestedCandidates.length,
      popularCount: popularIds.length,
      highQualityCount: highQualityIds.length,
      exceptionalToolsCount: exceptionalToolIds.length,
      categoriesWithTopPicks: Object.keys(topPicksByCategory).length,
      subsectionsWithTopPicks: Object.keys(topPicksBySubsection).length
    },
    editorsPickIds: editorsPicks.map(r => r.id),
    fmhyRecommendedIds: fmhyRecommendations.map(r => r.id),
    aiCandidateIds: aiSuggestedCandidates.map(r => r.id),
    popularIds,
    highQualityIds,
    exceptionalToolIds,
    topPicksByCategory,
    topPicksBySubsection,
    topPicksByFmhySubsection,
    rankingsById
  };
}
