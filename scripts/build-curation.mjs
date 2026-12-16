import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildCuratedLayer, DEFAULT_RANKING_CONFIG } from './ranking-engine.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const ROOT = path.resolve(__dirname, '..');
const DATA_DIR = path.join(ROOT, 'data');

export function runCurationBuild({ config = DEFAULT_RANKING_CONFIG } = {}) {
  const bookmarks = JSON.parse(fs.readFileSync(path.join(DATA_DIR, 'bookmarks.json'), 'utf8'));
  const domainRanks = fs.existsSync(path.join(DATA_DIR, 'domain-ranks.json'))
    ? JSON.parse(fs.readFileSync(path.join(DATA_DIR, 'domain-ranks.json'), 'utf8'))
    : {};
  const editorial = fs.existsSync(path.join(DATA_DIR, 'editorial-picks.json'))
    ? JSON.parse(fs.readFileSync(path.join(DATA_DIR, 'editorial-picks.json'), 'utf8'))
    : {};

  const tree = fs.existsSync(path.join(DATA_DIR, 'fmhy-tree.json'))
    ? JSON.parse(fs.readFileSync(path.join(DATA_DIR, 'fmhy-tree.json'), 'utf8'))
    : { pages: [] };
  const healthChecks = fs.existsSync(path.join(DATA_DIR, 'health-checks.json'))
    ? JSON.parse(fs.readFileSync(path.join(DATA_DIR, 'health-checks.json'), 'utf8'))
    : {};
  const xviralHighlights = fs.existsSync(path.join(DATA_DIR, 'xviral-highlights.json'))
    ? JSON.parse(fs.readFileSync(path.join(DATA_DIR, 'xviral-highlights.json'), 'utf8'))
    : {};

  const notesBySection = new Map();
  for (const p of (tree.pages || [])) {
    for (const sec of (p.sections || [])) {
      for (const sub of (sec.subsections || [])) {
        if (sub.notes && sub.notes.length) {
          notesBySection.set(`${p.id}::${sec.title}::${sub.title}`, sub.notes);
        }
      }
    }
  }

  const layer = buildCuratedLayer(bookmarks, {
    domainRanks,
    editorial,
    healthChecks,
    xviralHighlights,
    config,
    nowIso: new Date().toISOString()
  });

  // Store independent curated layer (never mutates bookmarks.json or original fmhyOrder)
  const layerPath = path.join(DATA_DIR, 'curation-layer.json');
  const lightLayer = {
    generatedAt: layer.generatedAt,
    criteriaOrder: layer.criteriaOrder,
    summary: layer.summary,
    editorsPickIds: layer.editorsPickIds,
    fmhyRecommendedIds: layer.fmhyRecommendedIds,
    aiCandidateIds: layer.aiCandidateIds,
    popularIds: layer.popularIds,
    highQualityIds: layer.highQualityIds,
    exceptionalToolIds: layer.exceptionalToolIds,
    topPicksByCategory: layer.topPicksByCategory,
    topPicksBySubsection: layer.topPicksBySubsection,
    topPicksByFmhySubsection: layer.topPicksByFmhySubsection
  };
  fs.writeFileSync(layerPath, JSON.stringify(lightLayer, null, 2));

  // Write compact client-side rankings dictionary for fast lazy Details modal loading (keep full layer in return value)
  const compactRankings = {
    _v: layer.generatedAt,
    _notes: Object.fromEntries(notesBySection)
  };
  for (const b of bookmarks) {
    const rk = layer.rankingsById[b.id];
    if (!rk) continue;
    const entry = {
      popularityScore: rk.popularityScore,
      confidence: rk.confidence
    };
    if (rk.trancoRank) entry.trancoRank = rk.trancoRank;
    if (rk.evidence?.length) entry.evidence = rk.evidence;
    if (rk.editorialStatus?.editorialNote || rk.editorialStatus?.approvedEditorsPick || rk.editorialStatus?.fmhySuperstar) {
      entry.editorialStatus = {};
      if (rk.editorialStatus.editorialNote) entry.editorialStatus.editorialNote = rk.editorialStatus.editorialNote;
      if (rk.editorialStatus.approvedEditorsPick) entry.editorialStatus.approvedEditorsPick = true;
      if (rk.editorialStatus.fmhySuperstar) entry.editorialStatus.fmhySuperstar = true;
    }
    if (rk.technicalDetails?.pricingModel || rk.technicalDetails?.limitations) {
      entry.technicalDetails = { pricingModel: rk.technicalDetails.pricingModel };
      if (rk.technicalDetails.limitations) entry.technicalDetails.limitations = rk.technicalDetails.limitations;
    }
    if (b.mirrors?.length) entry.mirrors = b.mirrors;
    if (b.metaLinks?.length) entry.metaLinks = b.metaLinks;
    if (b.rawDescription && b.rawDescription !== b.tweetHook) entry.rawDescription = b.rawDescription;
    if (b.fmhyPageTitle) entry.fmhyPageTitle = b.fmhyPageTitle;
    if (b.originalSection) entry.originalSection = b.originalSection;
    if (b.originalSubSection) entry.originalSubSection = b.originalSubSection;
    const noteKey = `${b.fmhyPage || ''}::${b.originalSection || ''}::${b.originalSubSection || b.sub || ''}`;
    if (notesBySection.has(noteKey)) entry.noteKey = noteKey;
    compactRankings[b.id] = entry;
  }
  fs.writeFileSync(path.join(DATA_DIR, 'rankings.json'), JSON.stringify(compactRankings));

  return layer;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const layer = runCurationBuild();
  console.log('Curation Layer built cleanly:', JSON.stringify(layer.summary));
}
