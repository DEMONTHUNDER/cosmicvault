import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  mapSubSection,
  mergeCatalog,
  validateAndCanonUrl,
  cleanText,
  stableId
} from './fmhy-core.mjs';
import { runCurationBuild } from './build-curation.mjs';
import { buildArtifacts, ROOT } from './build.mjs';

const DATA_DIR = path.join(ROOT, 'data');
const SEED_PATH = path.join(DATA_DIR, 'xviral-seed.json');
const CURATED_PATH = path.join(DATA_DIR, 'curated.json');
const BOOKMARKS_PATH = path.join(DATA_DIR, 'bookmarks.json');
const OVERRIDES_PATH = path.join(DATA_DIR, 'overrides.json');
const RANKS_PATH = path.join(DATA_DIR, 'domain-ranks.json');
const TREE_PATH = path.join(DATA_DIR, 'fmhy-tree.json');
const STATUS_PATH = path.join(DATA_DIR, 'sync-status.json');
const HIGHLIGHTS_PATH = path.join(DATA_DIR, 'xviral-highlights.json');

const INTERNAL_NAME_RE = /\bfmhy\b|freemediaheckyeah/i;

function readJson(file, fallback) {
  if (!fs.existsSync(file)) return fallback;
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}

function resolveOutlineSubsection(item, outlineByTopic) {
  const tid = item.topic || 'gems';
  const name = String(item.name || '');
  const url = String(item.url || '').toLowerCase();
  const hook = String(item.tweetHook || '');
  const tags = Array.isArray(item.tags) ? item.tags : [];
  const blob = `${name} ${url} ${hook} ${tags.join(' ')}`.toLowerCase();

  // Explicit high-precision topic mappings aligned to FMHY outline subsections
  if (tid === 'ai') {
    if (/(lmstudio|pinokio|open-webui|ollama|kobold|sillytavern|jan\.ai|gpt4all)/.test(blob)) return 'Local AI Frontends';
    if (/(heretic|abliterat|model weights|gguf|safetensors)/.test(blob)) return 'Model Weights';
    if (/(kling|runway|lumalabs|dream machine|pika|sora|haiper|video gen)/.test(blob)) return 'Video Generation';
    if (/(udio|suno|music gen|tts|elevenlabs|voice)/.test(blob)) return 'Audio Generation';
    if (/(perchance|flux|midjourney|ideogram|image gen|diffusion)/.test(blob)) return 'Image Generation';
    if (/(lmarena|benchmark|arena|leaderboard)/.test(blob)) return 'AI Benchmarks';
    if (/(mcp\.so|smithery|firecrawl|\bexa\b|agent|scrape|crawl)/.test(blob)) return 'AI Agents';
    if (/(openrouter|groq|replicate|together\.ai|\bpoe\b|multi-model)/.test(blob)) return 'Multiple Model Sites';
    if (/(aistudio\.google|claude\.ai|chatgpt|deepseek|mistral|gemini|qwen)/.test(blob)) return 'Official Model Sites';
    if (/(lovable|context7|v0\.dev|bolt|cursor|copilot)/.test(blob)) return 'AI Tools';
  }

  if (tid === 'audio') {
    if (/(ardour|reaper|ableton|fl studio|audacity|\bdaw\b)/.test(blob)) return 'Audio Editors / DAWs';
    if (/(last\.fm|rateyourmusic|musicbrainz|scrobble)/.test(blob)) return 'Tracking / Databases';
    if (/(bandcamp|lofigirl|lofi girl|soundcloud|spotify|deezer|tidal)/.test(blob)) return 'Streaming Sites';
  }

  if (tid === 'adult') {
    if (/(hanime|hentaihaven|nhentai|e-hentai|hentai|doujin)/.test(blob)) return 'Hentai & Doujin';
    if (/(rule34|gelbooru|danbooru|booru)/.test(blob)) return 'Boorus & Art';
    if (/(spicychat|civitai|janitorai|chub\.ai|ai chat|ai models)/.test(blob)) return 'AI NSFW';
    if (/(f95zone|adult games|visual novel)/.test(blob)) return 'Adult Games';
    if (/(theporndude|kemono|coomer|onlyfans|fansly|motherless|directory|archive)/.test(blob)) return 'Directories & Archives';
    return '4K Tubes & Clips';
  }

  const candidate = mapSubSection(tid, '', '', name, hook, tags);
  const validSubs = outlineByTopic[tid];
  if (validSubs && validSubs.has(candidate)) return candidate;

  // Smart fallback into exact outline subsection for remaining topics
  if (tid === 'design') {
    if (/(reactbits|motion|magicui|aceternity|gsap|lenis|three|webgl|canvas|ui|css|tailwind)/.test(blob)) return 'Frontend / UI Tools';
    if (/(font|type|typography)/.test(blob)) return 'Fonts';
    if (/(icon|svg|lucide|phosphor|heroicons)/.test(blob)) return 'Icons / Avatars';
    if (/(color|palette|gradient)/.test(blob)) return 'Color Schemes';
    if (/(figma|canva|photopea|editor|vector)/.test(blob)) return 'Graphic Design';
    return 'Design Resources / Ideas';
  }
  if (tid === 'dev') {
    if (/(coolify|vercel|netlify|cloudflare|railway|fly\.io|render|supabase|turso|neon)/.test(blob)) return 'Hosting Tools';
    if (/(shadcn|tailwind|radix|chakra|mantine|frontend)/.test(blob)) return 'Frontend / UI Tools';
    if (/(api|rest|graphql|postman|hoppscotch)/.test(blob)) return 'API Tools';
    if (/(github|git|repo)/.test(blob)) return 'GitHub Tools';
    return 'Developer Tools';
  }
  if (tid === 'utilities') {
    if (/(cobalt|yt-dlp|download)/.test(blob)) return 'Download Sites';
    if (/(pdf|convert|ocr|image|compress)/.test(blob)) return 'File Tools';
    return 'Software Sites';
  }
  if (tid === 'privacy') {
    if (/(osint|shodan|dork|recon|sherlock)/.test(blob)) return 'OSINT Collections';
    if (/(ublock|adguard|nextdns|adblock)/.test(blob)) return 'Adblocking';
    if (/(extension|addon)/.test(blob)) return 'Browser Extensions';
    return 'Privacy / Security';
  }
  if (tid === 'learning') {
    if (/(arxiv|paper|scholar|research|semantic|scihub)/.test(blob)) return 'Academic Papers';
    if (/(roadmap|freecodecamp|mdn|odin|code|cs50)/.test(blob)) return 'Developer Learning';
    return 'Courses';
  }
  if (tid === 'money') {
    if (/(levels|job|salary|remote|career|resume)/.test(blob)) return 'Career';
    if (/(crypto|bitcoin|defi|wallet)/.test(blob)) return 'Crypto';
    return 'Investing / Market Research';
  }
  if (tid === 'gaming') {
    if (/(rom|emulator|retro|iso)/.test(blob)) return 'ROM Sites';
    if (/(deal|price|steamdb|isthereanydeal|gg\.deals)/.test(blob)) return 'Download Games';
    return 'Helpful Sites / Tools';
  }
  if (tid === 'gems') {
    if (/(map|flight|earth|radio|wind|street)/.test(blob)) return 'Maps';
    if (/(neal|pointer|everysecond|window|game|play)/.test(blob)) return 'Interactive';
    return 'Useful Sites';
  }

  return candidate;
}

export function ingestXviralCatalog() {
  if (!fs.existsSync(SEED_PATH)) {
    throw new Error(`Missing xviral seed file: ${SEED_PATH}`);
  }
  const seed = readJson(SEED_PATH, []);
  const existingBookmarks = readJson(BOOKMARKS_PATH, []);
  const existingCurated = readJson(CURATED_PATH, []);
  const overrides = readJson(OVERRIDES_PATH, {});
  const domainRanks = readJson(RANKS_PATH, {});
  const tree = readJson(TREE_PATH, { pages: [] });
  const prevStatus = readJson(STATUS_PATH, {});

  const outlineByTopic = {};
  for (const p of (tree.pages || [])) {
    const t = p.topic || 'gems';
    if (!outlineByTopic[t]) outlineByTopic[t] = new Set();
    for (const s of (p.sections || [])) {
      for (const sub of (s.subsections || [])) {
        outlineByTopic[t].add(sub.title);
      }
    }
  }

  const fmhyOnly = existingBookmarks.filter(b => b.origin === 'fmhy' || b.source === 'fmhy');
  const fmhyCanons = new Set(
    fmhyOnly.map(b => validateAndCanonUrl(b.url)?.canon).filter(Boolean)
  );

  // Preserve manual curated entries first (Sakuga VFX, 21st.dev, etc.)
  const curatedMap = new Map();
  for (const c of existingCurated) {
    const v = validateAndCanonUrl(c.url);
    if (!v) continue;
    curatedMap.set(v.canon, { ...c, url: v.url });
  }

  const highlights = {};
  let addedCurated = 0;
  let matchedFmhy = 0;
  let skippedDuplicateCurated = 0;

  for (const x of seed) {
    if (!x || INTERNAL_NAME_RE.test(String(x.name || ''))) continue;
    const v = validateAndCanonUrl(x.url);
    if (!v) continue;

    highlights[v.canon] = {
      name: cleanText(x.name, 90),
      url: v.url,
      topic: x.topic,
      viralFeatured: Boolean(x.featured),
      tags: Array.isArray(x.tags) ? x.tags.slice(0, 4) : [],
      tweetHook: cleanText(x.tweetHook || '', 220)
    };

    if (fmhyCanons.has(v.canon)) {
      matchedFmhy++;
      continue;
    }

    if (curatedMap.has(v.canon)) {
      skippedDuplicateCurated++;
      continue;
    }

    const mappedSub = resolveOutlineSubsection(x, outlineByTopic);
    const id = stableId(v.canon);
    const entry = {
      id,
      name: cleanText(x.name, 90),
      url: v.url,
      topic: x.topic || 'gems',
      section: mappedSub,
      sub: mappedSub,
      tweetHook: cleanText(x.tweetHook || `${x.name} — curated resource`, 220),
      tags: (Array.isArray(x.tags) ? x.tags : []).map(t => cleanText(t, 28)).filter(Boolean).slice(0, 4),
      featured: false,
      editorsPick: false,
      topPick: Boolean(x.featured),
      nsfw: Boolean(x.nsfw || x.topic === 'adult'),
      sourceOrigin: 'xviral'
    };
    curatedMap.set(v.canon, entry);
    addedCurated++;
  }

  const nextCurated = Array.from(curatedMap.values());
  fs.writeFileSync(CURATED_PATH, JSON.stringify(nextCurated, null, 2));
  fs.writeFileSync(HIGHLIGHTS_PATH, JSON.stringify({
    sourceUrl: 'https://xviral-bookmark-vault.vercel.app/',
    totalSourceEntries: seed.length,
    matchedExistingFmhy: matchedFmhy,
    netNewAdditional: addedCurated,
    highlightsByCanon: highlights
  }, null, 2));

  // Merge non-destructively preserving exact FMHY order (0..N-1) strictly ahead of Additional entries
  const nowIso = new Date().toISOString();
  const { bookmarks, rankings, stats } = mergeCatalog({
    existing: existingBookmarks,
    curated: nextCurated,
    overrides,
    fmhyItems: fmhyOnly,
    domainRanks,
    nowIso
  });

  fs.writeFileSync(BOOKMARKS_PATH, JSON.stringify(bookmarks));
  fs.writeFileSync(path.join(DATA_DIR, 'rankings.json'), JSON.stringify(rankings));

  const nextStatus = {
    ...prevStatus,
    totalBookmarks: bookmarks.length,
    curatedCount: stats.curatedCount,
    fmhyCount: stats.fmhyCount,
    modifiedCount: stats.modifiedCount,
    secondarySources: [
      { name: 'Viral X Bookmarks', url: 'https://xviral-bookmark-vault.vercel.app/', total: seed.length, netNew: addedCurated }
    ]
  };
  fs.writeFileSync(STATUS_PATH, JSON.stringify(nextStatus, null, 2));

  runCurationBuild();
  const payload = buildArtifacts();
  return {
    totalBookmarks: payload.totalBookmarks,
    sfwTotal: payload.sfwTotal,
    fmhyCount: stats.fmhyCount,
    additionalCount: stats.curatedCount,
    matchedFmhy,
    addedCurated,
    skippedDuplicateCurated
  };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const res = ingestXviralCatalog();
  console.log('X-Viral ingestion complete:', JSON.stringify(res, null, 2));
}
