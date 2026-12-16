import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { TOPIC_SUBSECTIONS, mapSubSection, sanitizeNativeDescription } from './fmhy-core.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const ROOT = path.resolve(__dirname, '..');
const DATA_DIR = path.join(ROOT, 'data');

const DROP_SET = new Set([
  'https://www.photopea.com/', 'https://10015.io/', 'https://asoftmurmur.com/', 'https://neal.fun/',
  'https://annas-archive.org/', 'https://www.khanacademy.org/', 'https://www.geoguessr.com/',
  'https://radio.garden/', 'https://www.music-map.com/', 'https://www.flightradar24.com/',
  'https://www.window-swap.com/', 'https://pointerpointer.com/', 'https://samplette.io/',
  'https://www.my90stv.com/', 'https://everysecond.io/', 'https://www.desmos.com/calculator'
]);

const TOPICS = [
  { id: 'ai', label: 'AI & Uncensored Tools', shortLabel: 'AI Tools', description: 'Local runners, vibe-coding builders, open-weight LLMs, MCP registries, and benchmarks.' },
  { id: 'streaming', label: 'Free Movies, TV & Anime', shortLabel: 'Streaming', description: '4K aggregators, anime players, live sports, Smart TV apps, subtitles, and trackers.' },
  { id: 'design', label: 'Design, UI & Motion', shortLabel: 'Design', description: 'React/Tailwind motion libraries, WebGL shaders, free studio fonts, icons, and 4K stock.' },
  { id: 'dev', label: 'Dev & Free Hosting', shortLabel: 'Dev & Cloud', description: 'Unlimited static hosting, serverless Postgres/SQLite, self-host PaaS, and CLI helpers.' },
  { id: 'gaming', label: 'Games, Deals & Emulation', shortLabel: 'Gaming', description: 'Historical price trackers, PC fixes, mods, retro achievements, and 4K emulators.' },
  { id: 'utilities', label: 'No-BS Utilities', shortLabel: 'Utilities', description: 'Ad-free downloaders, bulk PC installers, PDF editors, local AirDrop, and resume tools.' },
  { id: 'privacy', label: 'Privacy, Adblock & OSINT', shortLabel: 'Privacy & OSINT', description: 'DNS adblockers, audited VPNs, ToS graders, malware sandboxes, and OSINT toolkits.' },
  { id: 'learning', label: 'Books, Papers & Courses', shortLabel: 'Learning', description: 'Open libraries, legal paper unlockers, research graphs, MIT/Harvard courses, and STEM.' },
  { id: 'audio', label: 'Music, Radio & Audio', shortLabel: 'Audio', description: 'Global radio globes, beatmaker crate-diggers, AI stem splitters, and focus soundscapes.' },
  { id: 'money', label: 'Money, Markets & SaaS', shortLabel: 'Money & SaaS', description: 'Verified tech salaries, MRR leaderboards, trend radars, stock heatmaps, and open macro data.' },
  { id: 'gems', label: 'Internet Rabbit-Holes', shortLabel: 'Web Gems', description: 'Interactive playgrounds, live flight/wind maps, time-travel street maps, and daily games.' },
  { id: 'adult', label: 'Adult / 18+ Vault', shortLabel: '18+ Adult', description: 'Opt-in NSFW directory covering 4K tubes, hentai, boorus, uncensored AI, and adult games.', nsfw: true }
];

export function buildArtifacts({ syncStandalone = true } = {}) {
  const bookmarksPath = path.join(DATA_DIR, 'bookmarks.json');
  const statusPath = path.join(DATA_DIR, 'sync-status.json');
  const featuredPath = path.join(DATA_DIR, 'featured.json');

  const bookmarks = JSON.parse(fs.readFileSync(bookmarksPath, 'utf8'));
  const curationPath = path.join(DATA_DIR, 'curation-layer.json');
  const treePath = path.join(DATA_DIR, 'fmhy-tree.json');
  const curation = fs.existsSync(curationPath)
    ? JSON.parse(fs.readFileSync(curationPath, 'utf8'))
    : { editorsPickIds: [], topPicksByCategory: {}, topPicksBySubsection: {}, popularIds: [], highQualityIds: [], summary: {} };
  const fmhyTree = fs.existsSync(treePath)
    ? JSON.parse(fs.readFileSync(treePath, 'utf8'))
    : { pages: [] };
  const editorSet = new Set(curation.editorsPickIds || []);
  const topPickSet = new Set([
    ...Object.values(curation.topPicksByCategory || {}).flat(),
    ...Object.values(curation.topPicksBySubsection || {}).flat()
  ]);
  const popularSet = new Set(curation.popularIds || []);
  const hqSet = new Set(curation.highQualityIds || []);
  const syncStatus = fs.existsSync(statusPath)
    ? JSON.parse(fs.readFileSync(statusPath, 'utf8'))
    : { status: 'ok', lastSyncAt: new Date().toISOString(), totalBookmarks: bookmarks.length };
  const updatesPath = path.join(DATA_DIR, 'updates.json');
  const rawUpdates = fs.existsSync(updatesPath)
    ? JSON.parse(fs.readFileSync(updatesPath, 'utf8'))
    : [];

  // Build exact Section -> Subsection outline per topic directly from fmhy-tree.json
  const topicOutline = {};
  const subOrderLookup = {};
  const byId = new Map(bookmarks.map(b => [b.id, b]));
  for (const page of (fmhyTree.pages || [])) {
    for (const sec of (page.sections || [])) {
      const subsByTopic = {};
      for (const sub of (sec.subsections || [])) {
        if (!sub.itemIds || !sub.itemIds.length) continue;
        // Infer topic cleanly from first resolved item in subsection, fallback to page.topic
        const firstItem = sub.itemIds.map(id => byId.get(id)).find(Boolean);
        const tid = firstItem ? firstItem.topic : (page.topic || 'gems');
        if (!subsByTopic[tid]) subsByTopic[tid] = [];
        subsByTopic[tid].push([sub.title, sub.itemIds.length, (sub.superstarIds?.length || 0) + (sub.starIds?.length || 0)]);
        if (!subOrderLookup[tid]) subOrderLookup[tid] = [];
        if (!subOrderLookup[tid].includes(sub.title)) subOrderLookup[tid].push(sub.title);
      }
      for (const [tid, subArr] of Object.entries(subsByTopic)) {
        if (!topicOutline[tid]) topicOutline[tid] = [];
        topicOutline[tid].push([sec.title, subArr]);
      }
    }
  }

  // Append subsections present on additional/curated entries (such as 18+ Adult collections) without altering FMHY tree sections
  const additionalOutlineSubs = {};
  for (const b of bookmarks) {
    if (b.origin !== 'additional') continue;
    const tid = b.topic || 'gems';
    const sub = b.sub || mapSubSection(tid, b.section || '', '', b.name, b.tweetHook, b.tags);
    if (!subOrderLookup[tid]) subOrderLookup[tid] = [];
    if (!subOrderLookup[tid].includes(sub)) {
      if (!additionalOutlineSubs[tid]) additionalOutlineSubs[tid] = new Map();
      if (!additionalOutlineSubs[tid].has(sub)) additionalOutlineSubs[tid].set(sub, [0, 0]);
      const pair = additionalOutlineSubs[tid].get(sub);
      pair[0] += 1;
      if (b.featured || b.topPick) pair[1] += 1;
    } else if (additionalOutlineSubs[tid]?.has(sub)) {
      const pair = additionalOutlineSubs[tid].get(sub);
      pair[0] += 1;
    }
  }
  for (const [tid, subMap] of Object.entries(additionalOutlineSubs)) {
    if (!topicOutline[tid]) topicOutline[tid] = [];
    const arr = Array.from(subMap.entries()).map(([title, [cnt, stars]]) => [title, cnt, stars]);
    topicOutline[tid].push(['Curated Collections', arr]);
    for (const [title] of arr) {
      if (!subOrderLookup[tid].includes(title)) subOrderLookup[tid].push(title);
    }
  }

  const topicCountsAll = {};
  const topicCountsSfw = {};
  let sfwTotal = 0;
  let featuredCount = 0;
  for (const t of TOPICS) {
    topicCountsAll[t.id] = 0;
    topicCountsSfw[t.id] = 0;
  }

  const featured = [];
  const drops = [];
  const preview = [];
  const topPicksPreview = [];
  const popularPreview = [];
  const highQualityPreview = [];
  const topPickPreviewSeen = new Set();
  const compactCatalog = [];

  for (const b of bookmarks) {
    topicCountsAll[b.topic] = (topicCountsAll[b.topic] || 0) + 1;
    if (!b.nsfw) {
      topicCountsSfw[b.topic] = (topicCountsSfw[b.topic] || 0) + 1;
      sfwTotal++;
    }
    const sub = b.sub || mapSubSection(b.topic, b.section || '', '', b.name, b.tweetHook, b.tags);
    const topicLabel = (TOPICS.find(t => t.id === b.topic) || {}).shortLabel || b.topic;
    const cleanHook = sanitizeNativeDescription(b.tweetHook, sub, topicLabel);
    const cleanTags = (b.tags || []).filter(t => !/^fmhy|auto-synced$/i.test(t)).slice(0, 6);
    const isEditor = Boolean(b.featured || b.editorsPick || editorSet.has(b.id));
    const isFmhyRec = Boolean(b.fmhyRecommended || b._starred);
    const isSuperstar = Boolean(b.fmhyTier === 'superstar' || b._superstar);
    const isTop = topPickSet.has(b.id);
    const normalized = {
      ...b,
      sub,
      tweetHook: cleanHook,
      tags: cleanTags,
      featured: isEditor,
      editorsPick: isEditor,
      fmhyRecommended: isFmhyRec,
      fmhySuperstar: isSuperstar,
      topPick: isTop
    };

    const flags =
      (isEditor ? 1 : 0) |
      (b.nsfw ? 2 : 0) |
      (b.origin === 'additional' || b.source === 'curated' ? 4 : b.source === 'modified' ? 8 : 0) |
      (isFmhyRec ? 16 : 0) |
      (isTop ? 32 : 0) |
      (isSuperstar ? 64 : 0);
    const origSec = b.section || (b.originalSubSection ? `${b.originalSection || ''} · ${b.originalSubSection}` : (b.originalSection || ''));
    const tuple = [b.name, b.url, b.topic, sub, cleanHook, cleanTags, flags, `${b.id}|${origSec}`];
    compactCatalog.push(tuple);

    if (isEditor) {
      featuredCount++;
      featured.push(tuple);
    }
    if (isTop && !topPickPreviewSeen.has(b.id) && topPicksPreview.length < 36) {
      topPickPreviewSeen.add(b.id);
      topPicksPreview.push(tuple);
    }
    if (popularSet.has(b.id) && popularPreview.length < 14) {
      popularPreview.push(tuple);
    }
    if (hqSet.has(b.id) && highQualityPreview.length < 14) {
      highQualityPreview.push(tuple);
    }
    if (DROP_SET.has(b.url)) {
      drops.push(tuple);
    }
  }

  // Fallback top picks from curation order if few matched early
  if (!topPicksPreview.length) {
    for (const id of Array.from(topPickSet).slice(0, 28)) {
      const idx = bookmarks.findIndex(x => x.id === id);
      if (idx !== -1) topPicksPreview.push(compactCatalog[idx]);
    }
  }

  // First 6 SFW entries for topic 1, 3 for others in compact 8-tuple format
  const perTopicSeen = {};
  for (let i = 0; i < bookmarks.length; i++) {
    const b = bookmarks[i];
    if (b.nsfw) continue;
    const limit = b.topic === 'ai' ? 6 : 3;
    const c = perTopicSeen[b.topic] || 0;
    if (c < limit) {
      preview.push(compactCatalog[i]);
      perTopicSeen[b.topic] = c + 1;
    }
  }

  const catalogPath = path.join(DATA_DIR, 'catalog.json');
  fs.writeFileSync(catalogPath, JSON.stringify(compactCatalog));

  const whatsNew = rawUpdates
    .map(u => {
      const b = byId.get(u.resourceId);
      if (!b || b.nsfw) return null;
      return {
        updateId: u.updateId,
        resourceId: u.resourceId,
        type: u.type,
        description: u.description,
        date: u.date,
        name: b.name,
        url: b.url,
        topic: b.topic,
        sub: b.sub || ''
      };
    })
    .filter(Boolean)
    .slice(0, 36);

  const fastPayload = {
    totalBookmarks: bookmarks.length,
    sfwTotal,
    featuredCount,
    topicCountsAll,
    topicCountsSfw,
    topicOutline,
    topPicksByCategory: curation.topPicksByCategory || {},
    topPicksBySubsection: curation.topPicksBySubsection || {},
    curationSummary: curation.summary || {},
    featured,
    topPicksPreview,
    popularPreview,
    highQualityPreview,
    drops: drops.length ? drops : featured.slice(0, 12),
    preview,
    whatsNew,
    syncStatus
  };

  fs.writeFileSync(featuredPath, JSON.stringify(fastPayload));

  // Sync fast bootstrap into index.html AND generate self-contained standalone megathread.html
  const indexHtmlPath = path.join(ROOT, 'index.html');
  if (fs.existsSync(indexHtmlPath)) {
    let html = fs.readFileSync(indexHtmlPath, 'utf8');
    html = replaceBootBlock(html, 'BOOT_PAYLOAD', fastPayload);
    fs.writeFileSync(indexHtmlPath, html);

    const standalonePath = path.resolve(ROOT, '..', '..', 'megathread.html');
    if (syncStandalone) {
      const standaloneHtml = html.replace(
        '/*__STANDALONE_BOOKMARKS_PLACEHOLDER__*/',
        `const INLINE_BOOKMARKS = ${JSON.stringify(compactCatalog)};`
      );
      fs.writeFileSync(standalonePath, standaloneHtml);
    }
  }

  return fastPayload;
}

function replaceBootBlock(html, name, payload) {
  const start = `/*__${name}_START__*/`;
  const end = `/*__${name}_END__*/`;
  if (!html.includes(start) || !html.includes(end)) return html;
  return replaceMarkerBlock(html, start, end, `const ${name} = ${JSON.stringify(payload)};`);
}

function replaceMarkerBlock(src, start, end, inner) {
  const i = src.indexOf(start);
  const j = src.indexOf(end);
  if (i === -1 || j === -1 || j < i) return src;
  return src.slice(0, i + start.length) + '\n' + inner + '\n' + src.slice(j);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const payload = buildArtifacts();
  console.log(`Built data/featured.json (${payload.totalBookmarks} total, ${payload.sfwTotal} SFW, ${payload.featuredCount} picks).`);
}
