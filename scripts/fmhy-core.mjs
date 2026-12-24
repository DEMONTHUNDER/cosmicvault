import crypto from 'node:crypto';

export const VALID_TOPICS = new Set([
  'ai', 'streaming', 'design', 'dev', 'gaming', 'utilities',
  'privacy', 'learning', 'reading', 'audio', 'money', 'gems', 'adult'
]);

/**
 * Official FMHY pages aligned with fmhy/edit/main/docs/.vitepress/shared.ts sidebar order.
 */
export const FMHY_PAGES = [
  { id: 'privacy', doc: 'privacy.md', title: 'Adblocking / Privacy', path: '/privacy', group: 'Wiki', topic: 'privacy' },
  { id: 'ai', doc: 'ai.md', title: 'Artificial Intelligence', path: '/ai', group: 'Wiki', topic: 'ai' },
  { id: 'video', doc: 'video.md', title: 'Movies / TV / Anime', path: '/video', group: 'Wiki', topic: 'streaming' },
  { id: 'audio', doc: 'audio.md', title: 'Music / Podcasts / Radio', path: '/audio', group: 'Wiki', topic: 'audio' },
  { id: 'gaming', doc: 'gaming.md', title: 'Gaming / Emulation', path: '/gaming', group: 'Wiki', topic: 'gaming' },
  { id: 'reading', doc: 'reading.md', title: 'Books / Comics / Manga', path: '/reading', group: 'Wiki', topic: 'reading' },
  { id: 'downloading', doc: 'downloading.md', title: 'Downloading', path: '/downloading', group: 'Wiki', topic: 'utilities' },
  { id: 'torrenting', doc: 'torrenting.md', title: 'Torrenting', path: '/torrenting', group: 'Wiki', topic: 'streaming' },
  { id: 'educational', doc: 'educational.md', title: 'Educational', path: '/educational', group: 'Wiki', topic: 'learning' },
  { id: 'mobile', doc: 'mobile.md', title: 'Android / iOS', path: '/mobile', group: 'Wiki', topic: 'utilities' },
  { id: 'linux-macos', doc: 'linux-macos.md', title: 'Linux / macOS', path: '/linux-macos', group: 'Wiki', topic: 'utilities' },
  { id: 'non-english', doc: 'non-english.md', title: 'Non-English', path: '/non-english', group: 'Wiki', topic: 'gems' },
  { id: 'misc', doc: 'misc.md', title: 'Miscellaneous', path: '/misc', group: 'Wiki', topic: 'gems' },
  { id: 'system-tools', doc: 'system-tools.md', title: 'System Tools', path: '/system-tools', group: 'Tools', topic: 'utilities' },
  { id: 'file-tools', doc: 'file-tools.md', title: 'File Tools', path: '/file-tools', group: 'Tools', topic: 'utilities' },
  { id: 'internet-tools', doc: 'internet-tools.md', title: 'Internet Tools', path: '/internet-tools', group: 'Tools', topic: 'privacy' },
  { id: 'social-media-tools', doc: 'social-media-tools.md', title: 'Social Media Tools', path: '/social-media-tools', group: 'Tools', topic: 'gems' },
  { id: 'text-tools', doc: 'text-tools.md', title: 'Text Tools', path: '/text-tools', group: 'Tools', topic: 'design' },
  { id: 'gaming-tools', doc: 'gaming-tools.md', title: 'Gaming Tools', path: '/gaming-tools', group: 'Tools', topic: 'gaming' },
  { id: 'image-tools', doc: 'image-tools.md', title: 'Image Tools', path: '/image-tools', group: 'Tools', topic: 'design' },
  { id: 'video-tools', doc: 'video-tools.md', title: 'Video Tools', path: '/video-tools', group: 'Tools', topic: 'streaming' },
  { id: 'developer-tools', doc: 'developer-tools.md', title: 'Developer Tools', path: '/developer-tools', group: 'Tools', topic: 'dev' },
  { id: 'storage', doc: 'storage.md', title: 'Storage', path: '/storage', group: 'More', topic: 'utilities' }
];

const PRIVATE_HOST_RE = /^(localhost$|127\.|10\.|192\.168\.|169\.254\.|0\.0\.0\.0|\[::1\]|::1$|172\.(1[6-9]|2\d|3[01])\.)/i;
const INTERNAL_FMHY_RE = /^https?:\/\/(www\.)?(reddit\.com\/r\/FREEMEDIAHECKYEAH\/wiki\/|fmhy\.net(?:\/|$)|fmhy\.github\.io(?:\/|$)|github\.com\/fmhy\/|[^\/?#]*fmhy[^\/?#]*)/i;
const MULTI_TENANT_HOSTS = new Set([
  'github.com', 'gitlab.com', 'codeberg.org', 'docs.google.com', 'drive.google.com',
  'reddit.com', 'rentry.co', 'rentry.org', 'pastebin.com', 'gist.github.com',
  'greasyfork.org', 'chromewebstore.google.com', 'addons.mozilla.org', 'huggingface.co',
  'colab.research.google.com', 'youtube.com', 't.me', 'discord.gg'
]);
const MIRROR_LABEL_RE = /^(?:[2-9]|1[0-9]|mirror|mirrors|backup|alt)$/i;
const META_LINK_LABEL_RE = /^(?:discord|telegram|reddit|subreddit|github|gitlab|codeberg|status|mirrors?|source|extension|app|apk|web|docs|guide|tutorial|faq|donate|patreon|kofi|info|wiki|4k guide|note)$/i;
const SOCIAL_META_URL_RE = /^https?:\/\/(www\.)?(discord\.gg|discord\.com\/invite|t\.me|telegram\.me|x\.com|twitter\.com|reddit\.com\/r\/)/i;

/**
 * Fallback topic subsection buckets (used when curated additions omit an explicit subsection).
 */
export const TOPIC_SUBSECTIONS = {
  ai: ['Chatbots & LLMs', 'Image, Video & Audio Gen', 'Local AI & Self-Host', 'Coding, Agents & Search', 'Indexes & Benchmarks'],
  streaming: ['Streaming Sites', 'Specialty Streaming', 'Live TV / Sports', 'Streaming Apps', 'Torrent Sites'],
  design: ['Design Resources / Ideas', 'Image Editing', 'Image Creation', 'Fonts', '3D Models'],
  dev: ['Developer Tools', 'Web Development', 'Hosting Tools', 'Cybersecurity Tools', 'Programming Languages'],
  gaming: ['Download Games', 'Emulation / ROMs', 'Gaming Tools', 'Browser Games', 'Special Interest'],
  utilities: ['Downloading', 'Android / iOS', 'Linux / macOS', 'System Tools', 'File Tools'],
  privacy: ['Adblocking', 'Privacy / Security', 'Antivirus', 'VPN', 'Open Source Intelligence'],
  learning: ['Ebooks', 'Courses', 'Science / Math', 'Language Learning', 'Learning Sites'],
  reading: ['Books', 'Comics', 'Manga', 'Audiobooks', 'Light Novels'],
  audio: ['Audio Streaming', 'Radio Streaming', 'Audio Ripping', 'Audio Torrenting', 'Audio Tools'],
  money: ['Career', 'Shopping', 'Free Stuff', 'Markets & Macro Data'],
  gems: ['Useful Sites', 'Fun Sites', 'Non-English', 'Social Media Tools', 'Food & Lifestyle'],
  adult: ['4K Tubes & Clips', 'Anime & Hentai', 'Art & Boorus', 'AI & Interactive']
};

/**
 * Strip HTML tags, control chars, markdown links/emphasis, and normalize whitespace.
 */
export function cleanText(raw, maxLen = 400) {
  if (typeof raw !== 'string') return '';
  let s = raw
    .replace(/[\u0000-\u001F\u007F\u200B-\u200D\uFEFF\u2060]/g, ' ')
    .replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi, '')
    .replace(/<[^>]*>/g, '')
    .replace(/\[([^\]]+)\]\(([^)]+)\)/g, '$1')
    .replace(/[*_`~]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (s.length > maxLen) {
    s = s.slice(0, maxLen - 1).trimEnd() + '…';
  }
  return s;
}

/**
 * Clean display text without replacing/omitting source terminology.
 */
export function sanitizeNativeDescription(raw, fallbackSub = '', topicLabel = '') {
  if (typeof raw !== 'string') raw = '';
  let s = raw
    .replace(/\bFMHY(?:'s)?\b/gi, 'community')
    .replace(/\s+/g, ' ')
    .trim();
  if (!s) {
    s = fallbackSub || topicLabel || '';
  }
  return s;
}

/**
 * Validate external URLs strictly and return a canonical normalized form for deduplication.
 */
export function validateAndCanonUrl(rawUrl) {
  if (typeof rawUrl !== 'string') return null;
  const trimmed = rawUrl.trim();
  if (!trimmed || /[\s<>`\\"]/.test(trimmed)) return null;
  let parsed;
  try {
    parsed = new URL(trimmed);
  } catch {
    return null;
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
  if (parsed.username || parsed.password) return null;
  const host = parsed.hostname.toLowerCase();
  if (!host || !host.includes('.') || PRIVATE_HOST_RE.test(host)) return null;

  const cleanHost = host.replace(/^www\./, '');
  let p = parsed.pathname.replace(/\/+$/, '');
  if (!p) p = '';
  const canon = `${parsed.protocol}//${cleanHost}${p}${parsed.search}`;
  return { url: parsed.toString(), canon, host: cleanHost, isRoot: p === '' && !parsed.search };
}

/**
 * Deterministic stable bookmark ID derived from canonical URL.
 */
export function stableId(canonOrUrl) {
  const hash = crypto.createHash('sha256').update(String(canonOrUrl)).digest('hex').slice(0, 12);
  return `bv_${hash}`;
}

/**
 * Map official FMHY doc page + verbatim section/subsection to one of 12 topics.
 */
export function mapSectionToTopic(section = '', subSection = '', docHint = '') {
  const doc = String(docHint || '').replace(/\.md$/i, '').toLowerCase();
  const s = `${section} ${subSection}`.toLowerCase();

  if (/(nsfw|adult|hentai|18\+|porn|booru)/.test(s)) return 'adult';

  // Per-doc deterministic routing with exact FMHY section overrides
  if (doc === 'privacy' || doc === 'internet-tools') {
    if (/search tools|rss tools/.test(s)) return 'utilities';
    return 'privacy';
  }
  if (doc === 'ai') return 'ai';
  if (doc === 'video' || doc === 'video-tools' || doc === 'torrenting') return 'streaming';
  if (doc === 'audio') return 'audio';
  if (doc === 'gaming' || doc === 'gaming-tools') return 'gaming';
  if (doc === 'reading') return 'reading';
  if (doc === 'educational') return 'learning';
  if (doc === 'downloading' || doc === 'mobile' || doc === 'linux-macos' || doc === 'system-tools' || doc === 'file-tools' || doc === 'storage') {
    if (/android streaming|ios streaming|android torrenting/.test(s)) return 'streaming';
    if (/android audio|ios audio/.test(s)) return 'audio';
    if (/android reading|ios reading/.test(s)) return 'reading';
    return 'utilities';
  }
  if (doc === 'developer-tools') return 'dev';
  if (doc === 'image-tools') return 'design';
  if (doc === 'text-tools') return /font/.test(s) ? 'design' : 'utilities';
  if (doc === 'misc') {
    if (/career|shopping|free stuff/.test(s)) return 'money';
    return 'gems';
  }
  if (doc === 'non-english' || doc === 'social-media-tools') return 'gems';

  // Heuristic fallback for synthetic test strings without docHint
  if (/(\bai\b|chatbot|llm|image generation|video generation|audio generation|ai agents|ai coding|ai benchmarks|ai indexes)/.test(s)) return 'ai';
  if (/(adblock|antivirus|privacy|security|\bvpn\b|proxy|\bdns\b|osint|open source intelligence)/.test(s)) return 'privacy';
  if (/(audio|music|radio|spotify|soundtrack|podcast|audiobook)/.test(s)) return 'audio';
  if (/(streaming|video|movies|\btv\b|anime|live tv|smart tv|subtitle|media server|torrent|usenet|debrid)/.test(s)) return 'streaming';
  if (/(developer|\bdev\b|web dev|programming|\bide\b|code editor|hosting|dynamic dns|game dev|cybersecurity tools)/.test(s)) return 'dev';
  if (/(design|image editing|image creation|3d models|font|photography|icon|ui\/ux)/.test(s)) return 'design';
  if (/(gaming|game |emulation|\broms?\b|steam|epic|minecraft|homebrew|puzzle games|tabletop|browser games)/.test(s)) return 'gaming';
  if (/(ebook|reading|comic|manga|audiobook|light novel|manhwa)/.test(s)) return 'reading';
  if (/(documentar|courses|learning|science|math|space|aerospace|history|humanities|language learning|exam prep|educational)/.test(s)) return 'learning';
  if (/(money|finance|career|shopping|saas|market|stock|salary|free stuff)/.test(s)) return 'money';
  if (/(file tools|pdf|file transfer|file host|system tools|hardware|windows iso|text tools|linux|\bmac\b|android|\bios\b|browser tools|email tools)/.test(s)) return 'utilities';
  return 'gems';
}

export function mapSubSection(topic, section = '', subSection = '', name = '', hook = '', tags = []) {
  // Preserve exact FMHY subsection or section when available
  if (subSection && subSection.trim()) return subSection.trim();
  if (section && section.trim() && section !== 'General') return section.trim();
  const s = `${name} ${hook} ${(tags || []).join(' ')}`.toLowerCase();
  if (topic === 'streaming' && /anime/.test(s)) return 'Anime Streaming';
  if (topic === 'ai' && /local/.test(s)) return 'Local AI';
  return (TOPIC_SUBSECTIONS[topic] && TOPIC_SUBSECTIONS[topic][0]) || 'General';
}

const KNOWN_FEATURE_TAGS = [
  [/\b4k hdr\b/i, '4K HDR'],
  [/\b4k\b/i, '4K'],
  [/\b1080p\b/i, '1080p'],
  [/\bdual audio\b/i, 'Dual Audio'],
  [/\bexternal subs?(titles)?\b/i, 'External Subs'],
  [/\bad[- ]?toggle\b/i, 'Ad-Toggle'],
  [/\bpopup \+ redirect free\b/i, 'Popup + Redirect Free'],
  [/\b(no ads?|ad[- ]?free)\b/i, 'Ad-Free'],
  [/\b(no sign[- ]?up|no account|no login)\b/i, 'No Sign-Up'],
  [/\brequires sign[- ]?up\b/i, 'Requires Sign-Up'],
  [/\bopen[- ]?source\b/i, 'Open Source'],
  [/\bself[- ]?host(ed|ing)?\b/i, 'Self-Host'],
  [/\bfree tier\b/i, 'Free Tier'],
  [/\bsub\/dub\b/i, 'Sub/Dub'],
  [/\bauto[- ]?next\b/i, 'Auto-Next'],
  [/\bmulti[- ]?server\b/i, 'Multi-Server'],
  [/\boffline\b/i, 'Offline']
];

/**
 * Extract verbatim slash-separated tags and known explicit attributes from FMHY description text.
 */
export function extractFeatureTags(rawDescAfterDash = '', url = '', _topic = '', _subSection = '', _isStarred = false) {
  const tags = [];
  const seen = new Set();
  const pushTag = (t) => {
    const clean = cleanText(t, 34);
    if (!clean || clean.length < 2) return;
    if (/^(discord|telegram|subreddit|github|status|mirrors?|info|wiki|note)$/i.test(clean)) return;
    const key = clean.toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    tags.push(clean);
  };

  if (rawDescAfterDash) {
    // Remove bracketed social/status links like `/ [Discord](...)` before splitting attributes
    const attrPart = rawDescAfterDash.replace(/\s*\/\s*\[[^\]]+\]\([^)]+\)/g, '');
    const parts = attrPart.split(/\s+\/\s+/);
    for (const part of parts) {
      const seg = cleanText(part, 36);
      if (!seg) continue;
      if (seg.length <= 28 && seg.split(/\s+/).length <= 4 && !/[.!?]$/.test(seg)) {
        pushTag(seg);
      }
      if (tags.length >= 6) break;
    }
  }

  for (const [re, label] of KNOWN_FEATURE_TAGS) {
    if (tags.length >= 6) break;
    if (re.test(rawDescAfterDash)) pushTag(label);
  }

  if (tags.length < 2 && /github\.com|gitlab\.com|codeberg\.org/i.test(url)) {
    pushTag('Open Source');
  }

  return tags.slice(0, 6);
}

/**
 * Compute traffic/order score strictly for separated ranking metadata (never alters original fmhyOrder).
 */
export function computePopularityScore(item, domainRanks = {}, orderRatio = 0.5) {
  let score = 0;
  if (item.featured) score += 900;
  if (item.source === 'curated') score += 460;
  if (item.source === 'modified') score += 480;
  if (item.fmhyTier === 'superstar' || item._superstar) score += 520;
  else if (item._starred || item.fmhyRecommended) score += 340;
  if (item._index) score += 110;
  score += Math.round(90 * (1 - Math.min(1, Math.max(0, orderRatio))));

  const v = validateAndCanonUrl(item.url);
  if (v && domainRanks) {
    const parts = v.host.split('.');
    const root = parts.length >= 2 ? parts.slice(-2).join('.') : v.host;
    const rank = domainRanks[v.host] || (!MULTI_TENANT_HOSTS.has(root) ? domainRanks[root] : null);
    if (rank && rank > 0) {
      const trancoPts = Math.max(60, Math.round(520 - Math.log10(rank) * 76));
      score += (MULTI_TENANT_HOSTS.has(v.host) && !v.isRoot) ? Math.min(110, trancoPts) : trancoPts;
    }
  }
  return score;
}

function stripHeading(raw) {
  const linkM = raw.match(/\[([^\]]+)\]\(([^)]+)\)/);
  const title = cleanText(
    raw
      .replace(/^#+\s*[►▷▸▹•·]*\s*/, '')
      .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1'),
    100
  );
  return { title, linkUrl: linkM ? linkM[2] : null };
}

/**
 * Split a FMHY markdown list line cleanly outside `[text](url)` markdown links at ` - ` / ` – ` / ` — `.
 */
function splitLineOutsideLinks(line) {
  let inBracket = false;
  let inParen = false;
  for (let i = 0; i < line.length - 2; i++) {
    const ch = line[i];
    if (ch === '[' && !inParen) inBracket = true;
    else if (ch === ']' && inBracket) inBracket = false;
    else if (ch === '(' && !inBracket) inParen = true;
    else if (ch === ')' && inParen) inParen = false;
    if (!inBracket && !inParen) {
      if (line[i] === ' ' && (line[i + 1] === '-' || line[i + 1] === '–' || line[i + 1] === '—') && line[i + 2] === ' ') {
        return { left: line.slice(0, i), right: line.slice(i + 3) };
      }
    }
  }
  return { left: line, right: '' };
}

/**
 * Extract primary sites + mirrors + alternating `or [Site](...)` groups from left half of an FMHY bullet.
 */
function parseLeftSites(leftPart) {
  const linkRe = /\[([^\]]{1,120})\]\(([^)\s]+)\)/g;
  const rawLinks = [];
  let m;
  while ((m = linkRe.exec(leftPart)) !== null) {
    rawLinks.push({
      label: cleanText(m[1], 100),
      url: m[2],
      start: m.index,
      end: m.index + m[0].length
    });
  }

  const sites = [];
  for (let i = 0; i < rawLinks.length; i++) {
    const l = rawLinks[i];
    if (INTERNAL_FMHY_RE.test(l.url) || /^https?:\/\/github\.com\/fmhy\/edit\b/i.test(l.url)) {
      continue;
    }
    const isMirrorLabel = MIRROR_LABEL_RE.test(l.label);
    const isMeta = META_LINK_LABEL_RE.test(l.label) || SOCIAL_META_URL_RE.test(l.url);
    if (isMirrorLabel && sites.length > 0) {
      const prevSite = sites[sites.length - 1];
      prevSite.mirrors.push({ label: l.label, url: l.url });
      continue;
    }
    if (isMeta && sites.length > 0) {
      // Edge case where meta link appears before separator
      sites[sites.length - 1].extraMeta.push({ label: l.label, url: l.url });
      continue;
    }
    if (!l.label) continue;
    sites.push({
      name: l.label,
      rawUrl: l.url,
      mirrors: [],
      extraMeta: []
    });
  }
  return sites;
}

/**
 * Parse right half of an FMHY line into verbatim description + verified external metaLinks (Discord, Status, Telegram, etc.).
 */
function parseRightDetails(rightPart) {
  if (!rightPart) return { rawDescription: '', metaLinks: [] };
  const metaLinks = [];
  const linkRe = /\[([^\]]{1,90})\]\(([^)\s]+)\)/g;
  let m;
  while ((m = linkRe.exec(rightPart)) !== null) {
    const label = cleanText(m[1], 60);
    const v = validateAndCanonUrl(m[2]);
    if (label && v) {
      metaLinks.push({ label, url: v.url });
    }
  }
  // Remove trailing social/status markdown links like `/ [Discord](...)` while keeping inline prose intact
  const cleaned = rightPart
    .replace(/\s*\/\s*(?:\[[^\]]+\]\([^)]+\)(?:\s*,\s*\[\d+\]\([^)]+\))*)/g, '')
    .replace(/\s*\/\s*$/, '')
    .trim();
  const rawDescription = cleanText(cleaned, 360);
  return { rawDescription, metaLinks };
}

/**
 * Parse official FMHY markdown verbatim line-by-line, preserving:
 * - Complete # Section -> ## Subsection -> ### SubGroup hierarchy + notes
 * - Exact Superstar (🌟) / Star (⭐) recommendation status
 * - Word-for-word descriptions, tags, mirrors ([2]/[3]), and meta links
 * - Exact document order (fmhyOrder & sectionOrder)
 */
export function parseFmhyMarkdown(markdown, { docHint = '', pageMeta = null, startOrder = 0 } = {}) {
  if (typeof markdown !== 'string' || !markdown.trim()) {
    return {
      items: [],
      sections: [],
      skippedUnsafe: 0,
      skippedInternal: 0
    };
  }

  const lines = markdown.split(/\r?\n/);
  let currentSectionTitle = 'General';
  let currentSubSectionTitle = '';
  let currentSubGroup = '';

  const sections = [];
  let currentSectionObj = null;
  let currentSubObj = null;

  const ensureSection = (title, linkUrl = null) => {
    currentSectionObj = {
      title,
      linkUrl,
      subsections: []
    };
    sections.push(currentSectionObj);
    currentSubObj = null;
    return currentSectionObj;
  };

  const ensureSubSection = (title, linkUrl = null) => {
    if (!currentSectionObj) ensureSection(currentSectionTitle);
    currentSubObj = {
      title,
      linkUrl,
      notes: [],
      superstarIds: [],
      starIds: [],
      itemIds: []
    };
    currentSectionObj.subsections.push(currentSubObj);
    return currentSubObj;
  };

  const items = [];
  const seenCanon = new Set();
  let skippedUnsafe = 0;
  let skippedInternal = 0;

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) continue;

    if (line.startsWith('# ')) {
      const h = stripHeading(line);
      currentSectionTitle = h.title || 'General';
      currentSubSectionTitle = '';
      currentSubGroup = '';
      ensureSection(currentSectionTitle, h.linkUrl);
      continue;
    }
    if (line.startsWith('## ')) {
      const h = stripHeading(line);
      currentSubSectionTitle = h.title;
      currentSubGroup = '';
      ensureSubSection(currentSubSectionTitle, h.linkUrl);
      continue;
    }
    if (line.startsWith('### ') || line.startsWith('#### ')) {
      const h = stripHeading(line);
      currentSubGroup = h.title;
      continue;
    }

    if (!line.startsWith('* ') && !line.startsWith('- ')) continue;

    // Capture subsection notes verbatim for right-side outline context
    if (/^[\*-]\s*(?:\*\*Note\*\*|\*\*Warning\*\*|\*\*Tip\*\*)\s*[-–—:]/i.test(line)) {
      const noteText = cleanText(line.replace(/^[\*-]\s*/, ''), 500);
      if (noteText) {
        if (!currentSubObj) ensureSubSection(currentSubSectionTitle || currentSectionTitle);
        currentSubObj.notes.push(noteText);
      }
      skippedInternal++;
      continue;
    }

    if (/^[\*-]\s*↪️/i.test(line)) {
      skippedInternal++;
      continue;
    }

    const isSuperstar = line.includes('🌟');
    const isStar = line.includes('⭐');
    const fmhyTier = isSuperstar ? 'superstar' : isStar ? 'star' : 'standard';
    const isRecommended = isSuperstar || isStar;
    const isIndex = line.includes('🌐');

    const { left, right } = splitLineOutsideLinks(line);
    const candidates = parseLeftSites(left);
    if (!candidates.length) {
      skippedInternal++;
      continue;
    }

    const { rawDescription, metaLinks } = parseRightDetails(right);
    const fmhyPage = pageMeta?.id || docHint.replace(/\.md$/i, '') || '';
    const fmhyPageTitle = pageMeta?.title || '';
    const secLabel = currentSubSectionTitle
      ? `${currentSectionTitle} · ${currentSubSectionTitle}`
      : currentSectionTitle;
    const topic = mapSectionToTopic(currentSectionTitle, currentSubSectionTitle, docHint);

    if (!currentSubObj) {
      ensureSubSection(currentSubSectionTitle || currentSectionTitle);
    }

    for (let idx = 0; idx < candidates.length; idx++) {
      const cand = candidates[idx];
      if (/\bfmhy\b/i.test(cand.name) || INTERNAL_FMHY_RE.test(cand.rawUrl)) {
        skippedInternal++;
        continue;
      }
      const validated = validateAndCanonUrl(cand.rawUrl);
      if (!validated) {
        skippedUnsafe++;
        continue;
      }

      const validMirrors = [];
      for (const mir of cand.mirrors) {
        const mv = validateAndCanonUrl(mir.url);
        if (mv) validMirrors.push({ label: mir.label, url: mv.url });
      }
      const validMeta = [...metaLinks];
      for (const em of cand.extraMeta) {
        const ev = validateAndCanonUrl(em.url);
        if (ev) validMeta.push({ label: em.label, url: ev.url });
      }

      const tags = extractFeatureTags(right, validated.url, topic, currentSubSectionTitle || currentSectionTitle, idx === 0 && isRecommended);
      const verbatimSub = currentSubSectionTitle || currentSectionTitle || 'General';
      const tweetHook = rawDescription
        ? rawDescription
        : verbatimSub;

      const id = stableId(validated.canon);
      if (idx === 0) {
        if (isSuperstar) currentSubObj.superstarIds.push(id);
        else if (isStar) currentSubObj.starIds.push(id);
      }
      currentSubObj.itemIds.push(id);

      if (seenCanon.has(validated.canon)) continue;
      seenCanon.add(validated.canon);

      const globalIdx = startOrder + items.length;
      items.push({
        id,
        name: cand.name,
        url: validated.url,
        _canon: validated.canon,
        topic,
        sub: verbatimSub,
        tweetHook,
        rawDescription,
        tags,
        mirrors: validMirrors,
        metaLinks: validMeta,
        featured: false,
        nsfw: topic === 'adult',
        source: 'fmhy',
        origin: 'fmhy',
        fmhyPage,
        fmhyPageTitle,
        originalSection: currentSectionTitle,
        originalSubSection: currentSubSectionTitle || '',
        originalSubGroup: currentSubGroup || '',
        fmhyOrder: globalIdx,
        sectionOrder: currentSubObj.itemIds.length - 1,
        fmhyTier,
        fmhyRecommended: isRecommended,
        section: secLabel,
        _superstar: isSuperstar,
        _starred: isRecommended,
        _index: idx === 0 && isIndex
      });
    }
  }

  return { items, sections, skippedUnsafe, skippedInternal };
}

/**
 * Merge all 4 independent layers cleanly:
 * Layer A: Original FMHY entries in untouched verbatim document order (fmhyOrder ascending)
 * Layer B: Additional non-FMHY resources appended AFTER all FMHY entries (origin: 'additional')
 * Layer C: Editorial overrides/picks applied without altering original FMHY order
 * Layer D: Separated ranking metadata keyed by resource ID
 */
export function mergeCatalog({ existing = [], curated = [], overrides = {}, fmhyItems = [], domainRanks = {}, nowIso = new Date().toISOString() }) {
  const existingByCanon = new Map();
  for (const item of existing) {
    const v = validateAndCanonUrl(item.url);
    if (v) existingByCanon.set(v.canon, { ...item, _canon: v.canon });
  }

  const finalMap = new Map();
  const stats = {
    curatedCount: 0,
    modifiedCount: 0,
    fmhyCount: 0,
    added: 0,
    updated: 0,
    removed: 0,
    relocated: 0
  };

  // 1. Lock in independent Additional/Curated entries (never overwriting original FMHY entries if present)
  // First index all valid FMHY entries cleanly in exact order
  const seenFmhyCanons = new Set();

  for (let i = 0; i < fmhyItems.length; i++) {
    const f = fmhyItems[i];
    const v = validateAndCanonUrl(f.url);
    if (!v) continue;
    if (seenFmhyCanons.has(v.canon)) continue;
    seenFmhyCanons.add(v.canon);

    const prev = existingByCanon.get(v.canon);
    const id = prev?.id || f.id || stableId(v.canon);
    const ov = overrides[id] || overrides[v.canon] || null;
    if (ov?.hidden) continue;

    if (ov) {
      const topic = VALID_TOPICS.has(ov.topic) ? ov.topic : (f.topic || prev?.topic);
      const name = cleanText(ov.name ?? f.name, 90);
      const tweetHook = cleanText(ov.tweetHook ?? f.tweetHook, 360);
      const tags = Array.isArray(ov.tags) ? ov.tags.slice(0, 6) : f.tags;
      const rec = {
        id,
        name,
        url: v.url,
        topic,
        sub: ov.sub || f.sub,
        tweetHook,
        rawDescription: f.rawDescription || tweetHook,
        tags,
        mirrors: f.mirrors || [],
        metaLinks: f.metaLinks || [],
        featured: Boolean(ov.featured ?? prev?.featured ?? false),
        editorsPick: Boolean(ov.featured ?? prev?.featured ?? false),
        nsfw: Boolean(ov.nsfw ?? f.nsfw),
        source: 'modified',
        origin: 'fmhy',
        fmhyPage: f.fmhyPage || '',
        fmhyPageTitle: f.fmhyPageTitle || '',
        originalSection: f.originalSection || '',
        originalSubSection: f.originalSubSection || '',
        originalSubGroup: f.originalSubGroup || '',
        fmhyOrder: typeof f.fmhyOrder === 'number' ? f.fmhyOrder : i,
        sectionOrder: typeof f.sectionOrder === 'number' ? f.sectionOrder : i,
        fmhyTier: f.fmhyTier || 'standard',
        fmhyRecommended: Boolean(f.fmhyRecommended),
        section: f.section || '',
        updatedAt: nowIso
      };
      rec.score = computePopularityScore({ ...rec, _superstar: f._superstar, _starred: f._starred, _index: f._index }, domainRanks, i / Math.max(1, fmhyItems.length));
      finalMap.set(v.canon, rec);
      stats.modifiedCount++;
      continue;
    }

    const record = {
      id,
      name: f.name,
      url: v.url,
      topic: f.topic,
      sub: f.sub,
      tweetHook: f.tweetHook,
      rawDescription: f.rawDescription || f.tweetHook,
      tags: f.tags || [],
      mirrors: f.mirrors || [],
      metaLinks: f.metaLinks || [],
      featured: prev?.featured ?? false,
      editorsPick: prev?.featured ?? false,
      nsfw: f.nsfw,
      source: 'fmhy',
      origin: 'fmhy',
      fmhyPage: f.fmhyPage || '',
      fmhyPageTitle: f.fmhyPageTitle || '',
      originalSection: f.originalSection || '',
      originalSubSection: f.originalSubSection || '',
      originalSubGroup: f.originalSubGroup || '',
      fmhyOrder: typeof f.fmhyOrder === 'number' ? f.fmhyOrder : i,
      sectionOrder: typeof f.sectionOrder === 'number' ? f.sectionOrder : i,
      fmhyTier: f.fmhyTier || 'standard',
      fmhyRecommended: Boolean(f.fmhyRecommended),
      section: f.section || '',
      updatedAt: prev ? prev.updatedAt : nowIso
    };
    record.score = computePopularityScore({ ...record, _superstar: f._superstar, _starred: f._starred, _index: f._index }, domainRanks, i / Math.max(1, fmhyItems.length));

    if (!prev) {
      stats.added++;
      record.updatedAt = nowIso;
    } else {
      const topicChanged = prev.topic !== record.topic;
      const sectionChanged = Boolean(prev.section && record.section && prev.section !== record.section);
      const contentChanged = prev.name !== record.name || prev.tweetHook !== record.tweetHook;
      if (topicChanged || sectionChanged) {
        stats.relocated++;
        record.updatedAt = nowIso;
      } else if (contentChanged) {
        stats.updated++;
        record.updatedAt = nowIso;
      }
    }

    finalMap.set(v.canon, record);
    stats.fmhyCount++;
  }

  // 2. Append Additional Resources strictly AFTER original FMHY entries (without mutating existing FMHY URLs)
  for (let i = 0; i < curated.length; i++) {
    const raw = curated[i];
    const v = validateAndCanonUrl(raw.url);
    if (!v) continue;
    const id = raw.id || stableId(v.canon);
    const ov = overrides[id] || overrides[v.canon] || null;
    if (ov?.hidden) continue;

    // Never insert additional resource over an already-present FMHY entry; attach editorial overlay instead
    if (finalMap.has(v.canon)) {
      const existingFmhy = finalMap.get(v.canon);
      if (ov?.featured || raw.featured) {
        existingFmhy.featured = true;
        existingFmhy.editorsPick = true;
      }
      if (ov?.tweetHook || raw.tweetHook) {
        existingFmhy.editorialNote = cleanText(ov?.tweetHook || raw.tweetHook, 220);
      }
      continue;
    }

    const topic = VALID_TOPICS.has(ov?.topic) ? ov.topic : (VALID_TOPICS.has(raw.topic) ? raw.topic : 'gems');
    const name = cleanText(ov?.name ?? raw.name, 90);
    const tweetHook = cleanText(ov?.tweetHook ?? raw.tweetHook, 220);
    const tags = Array.isArray(ov?.tags) ? ov.tags.slice(0, 6) : (Array.isArray(raw.tags) ? raw.tags.slice(0, 6) : []);
    const sub = ov?.sub || raw.sub || mapSubSection(topic, raw.section || '', raw.subSection || '', name, tweetHook, tags);

    const rec = {
      id,
      name,
      url: v.url,
      topic,
      sub,
      tweetHook,
      rawDescription: tweetHook,
      tags,
      mirrors: [],
      metaLinks: [],
      featured: Boolean(ov?.featured ?? raw.featured),
      editorsPick: Boolean(ov?.featured ?? raw.featured),
      topPick: Boolean(ov?.topPick ?? raw.topPick ?? false),
      nsfw: Boolean(ov?.nsfw ?? raw.nsfw),
      source: ov ? 'modified' : 'curated',
      origin: 'additional',
      fmhyPage: raw.fmhyPage || '',
      originalSection: raw.section || '',
      originalSubSection: raw.sub || sub,
      fmhyOrder: null,
      fmhyTier: 'none',
      fmhyRecommended: false,
      updatedAt: raw.updatedAt || nowIso
    };
    rec.score = computePopularityScore(rec, domainRanks, i / Math.max(1, curated.length));
    finalMap.set(v.canon, rec);
    if (ov) stats.modifiedCount++;
    else stats.curatedCount++;
  }

  for (const [canon, prev] of existingByCanon.entries()) {
    if (prev.source === 'fmhy' && !seenFmhyCanons.has(canon) && !finalMap.has(canon)) {
      stats.removed++;
    }
  }

  // 3. Separated ranking metadata dictionary (never mutates original FMHY order)
  const rankings = {};
  for (const item of finalMap.values()) {
    const host = (validateAndCanonUrl(item.url)?.host || '').toLowerCase();
    rankings[item.id] = {
      popularityScore: item.score || 0,
      trancoRank: domainRanks[host] || null,
      verifiedAt: nowIso,
      rankingEvidence: item.origin === 'additional'
        ? 'editorial-additional'
        : (item.fmhyTier === 'superstar' ? 'fmhy-superstar+traffic' : item.fmhyRecommended ? 'fmhy-star+traffic' : 'traffic+order')
    };
  }

  // 4. Preserve original FMHY ordering strictly first; additional entries appear after FMHY entries
  const sorted = Array.from(finalMap.values()).sort((a, b) => {
    const aHasOrder = typeof a.fmhyOrder === 'number';
    const bHasOrder = typeof b.fmhyOrder === 'number';
    if (aHasOrder && bHasOrder) return a.fmhyOrder - b.fmhyOrder;
    if (aHasOrder) return -1;
    if (bHasOrder) return 1;
    return 0;
  });

  return { bookmarks: sorted, rankings, stats };
}
