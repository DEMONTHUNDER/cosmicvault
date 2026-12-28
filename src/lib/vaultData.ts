import type { SimpleTop50Payload, TopicDef, VaultItem } from '../types/vault';

export const SAVED_STORAGE_KEY = 'vault_saved_v1';

export const TOPICS: TopicDef[] = [
  { id: 'all', label: 'All Topics', shortLabel: 'All Topics', accentHex: '#111115', accentRgb: '17, 17, 21' },
  { id: 'streaming', label: 'Free Movies, TV & Anime', shortLabel: 'Streaming', accentHex: '#E61E4D', accentRgb: '230, 30, 77' },
  { id: 'ai', label: 'AI & Uncensored Tools', shortLabel: 'AI Tools', accentHex: '#7B3FE4', accentRgb: '123, 63, 228' },
  { id: 'gaming', label: 'Games, Deals & Emulation', shortLabel: 'Gaming', accentHex: '#FF5E1A', accentRgb: '255, 94, 26' },
  { id: 'reading', label: 'Comics, Manga & Books', shortLabel: 'Comics / Books', accentHex: '#C72C82', accentRgb: '199, 44, 130' },
  { id: 'audio', label: 'Music, Radio & Audio', shortLabel: 'Audio', accentHex: '#0078FF', accentRgb: '0, 120, 255' },
  { id: 'utilities', label: 'No-BS Utilities', shortLabel: 'Utilities', accentHex: '#008B8B', accentRgb: '0, 139, 139' },
  { id: 'privacy', label: 'Privacy, Adblock & OSINT', shortLabel: 'Privacy & OSINT', accentHex: '#00A86B', accentRgb: '0, 168, 107' },
  { id: 'design', label: 'Design, UI & Motion', shortLabel: 'Design', accentHex: '#FF4F6D', accentRgb: '255, 79, 109' },
  { id: 'dev', label: 'Dev & Free Hosting', shortLabel: 'Dev & Cloud', accentHex: '#3F51B5', accentRgb: '63, 81, 181' },
  { id: 'learning', label: 'Papers, Courses & STEM', shortLabel: 'Learning', accentHex: '#F5A623', accentRgb: '245, 166, 35' },
  { id: 'money', label: 'Money, Markets & SaaS', shortLabel: 'Money & SaaS', accentHex: '#4E7A27', accentRgb: '78, 122, 39' },
  { id: 'adult', label: 'Adult / 18+ Vault', shortLabel: '18+ Adult', accentHex: '#B91C1C', accentRgb: '185, 28, 28', nsfw: true },
];

export const TOPIC_MAP = new Map<string, TopicDef>(TOPICS.map((t) => [t.id, t]));

export function safeUrl(raw: unknown): string {
  try {
    const s = String(raw || '').trim();
    if (!s) return '#';
    const parsed = new URL(s);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') return parsed.href;
    return '#';
  } catch {
    return '#';
  }
}

export function extractDomain(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./i, '');
  } catch {
    return url;
  }
}

function sanitizeTagToken(raw: string): string {
  let clean = raw.replace(/\s+/g, ' ').trim();
  // Strip stray unmatched parentheses or brackets (e.g. "Desktop App)")
  while (clean.startsWith('(') && !clean.includes(')')) clean = clean.slice(1).trim();
  while (clean.endsWith(')') && !clean.includes('(')) clean = clean.slice(0, -1).trim();
  while (clean.startsWith('[') && !clean.includes(']')) clean = clean.slice(1).trim();
  while (clean.endsWith(']') && !clean.includes('[')) clean = clean.slice(0, -1).trim();
  clean = clean.replace(/^[,;·|/]+|[,;·|/]+$/g, '').trim();
  // Drop empty/broken fragments with unbalanced parens
  const opens = (clean.match(/\(/g) || []).length;
  const closes = (clean.match(/\)/g) || []).length;
  if (opens !== closes) clean = clean.replace(/[()]/g, '').trim();
  return clean;
}

export function parseFeatureChips(description: string, tags: string[]): string[] {
  const chips: string[] = [];
  const seen = new Set<string>();

  const push = (raw: string) => {
    const clean = sanitizeTagToken(raw);
    if (!clean || clean.length < 2 || clean.length > 26) return;
    const key = clean.toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    chips.push(clean);
  };

  if (description.includes(' / ') || description.includes(' · ')) {
    description.split(/\s+\/\s+|\s+·\s+/).forEach((part) => push(part));
  }

  for (const t of tags) {
    if (chips.length >= 6) break;
    if (!/fmhy|auto-synced/i.test(t)) push(t);
  }

  return chips.slice(0, 6);
}

type CatalogTuple = [
  name: string,
  url: string,
  topic: string,
  hook: string,
  sub?: string,
  tags?: string[],
  flags?: number,
  meta?: string
];

export async function loadVaultDataset(): Promise<{
  items: VaultItem[];
  simpleSets: Map<string, Set<string>>;
  simpleOrder: Map<string, number>;
}> {
  const [catRes, s50Res] = await Promise.all([
    fetch('./data/catalog.json'),
    fetch('./data/simple-top50.json').catch(() => null),
  ]);

  const simpleSets = new Map<string, Set<string>>();
  const simpleOrder = new Map<string, number>();

  if (s50Res && s50Res.ok) {
    const payload = (await s50Res.json()) as SimpleTop50Payload;
    const byTopic = payload.byTopic || {};
    for (const [topicId, ids] of Object.entries(byTopic)) {
      if (!Array.isArray(ids)) continue;
      simpleSets.set(topicId, new Set(ids));
      ids.forEach((id, idx) => {
        if (!simpleOrder.has(id)) simpleOrder.set(id, idx);
      });
    }
  }

  const rawList = catRes.ok ? ((await catRes.json()) as CatalogTuple[]) : [];
  const items: VaultItem[] = [];

  for (let i = 0; i < rawList.length; i++) {
    const row = rawList[i];
    if (!Array.isArray(row) || row.length < 3) continue;

    const nameRaw = row[0];
    const urlRaw = row[1];
    const topicRaw = row[2] || 'utilities';
    const hookRaw = row[3] || '';
    const subRaw = row.length >= 7 ? row[4] : 'Directory';
    const tagsRaw = row.length >= 7 ? row[5] : row[4];
    const flags = row.length >= 7 ? Number(row[6] || 0) : Number(row[5] || 0);
    const metaRaw = row.length >= 8 ? String(row[7] || '') : '';

    const url = safeUrl(urlRaw);
    if (url === '#') continue;

    const domain = extractDomain(url);
    const topicDef = TOPIC_MAP.get(topicRaw);
    const topicLabel = topicDef?.shortLabel || topicRaw;
    const sub = String(subRaw || 'Directory');
    const tags = Array.isArray(tagsRaw)
      ? tagsRaw.map((t) => String(t)).filter((t) => t && !/fmhy|auto-synced/i.test(t))
      : ['Web Tool'];
    if (!tags.length) tags.push('Web Tool');

    const description =
      typeof hookRaw === 'string' && hookRaw.startsWith('~')
        ? `Community-verified resource indexed under ${hookRaw.slice(1)}.`
        : String(hookRaw || `Indexed resource under ${sub}.`)
            .replace(/\bFMHY(?:'s)?\b/gi, 'the open web')
            .trim();

    let id = `idx_${i}`;
    let origSection = sub;
    if (metaRaw) {
      const sep = metaRaw.indexOf('|');
      if (sep !== -1) {
        id = metaRaw.slice(0, sep) || id;
        origSection = metaRaw.slice(sep + 1) || sub;
      } else {
        origSection = metaRaw;
      }
    }

    const name = String(nameRaw || domain || 'Site');
    const features = parseFeatureChips(description, tags);
    const order = simpleOrder.has(id) ? (simpleOrder.get(id) as number) : 99999;

    items.push({
      id,
      name,
      url,
      domain,
      topic: topicRaw,
      topicLabel,
      sub,
      origSection,
      description,
      tags,
      features,
      featured: Boolean(flags & 1),
      editorsPick: Boolean(flags & 1),
      nsfw: Boolean(flags & 2) || topicRaw === 'adult',
      source: flags & 4 ? 'curated' : flags & 8 ? 'modified' : 'synced',
      recommended: Boolean(flags & 16),
      topPick: Boolean(flags & 32),
      superstar: Boolean(flags & 64),
      simpleOrder: order,
      searchIdx: `${name} ${domain} ${sub} ${origSection} ${tags.join(' ')} ${features.join(' ')} ${description} ${topicLabel}`.toLowerCase(),
    });
  }

  return { items, simpleSets, simpleOrder };
}

export function readSavedUrls(): string[] {
  try {
    const raw = window.localStorage.getItem(SAVED_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((u): u is string => typeof u === 'string') : [];
  } catch {
    return [];
  }
}

export function writeSavedUrls(urls: string[]) {
  try {
    window.localStorage.setItem(SAVED_STORAGE_KEY, JSON.stringify(urls));
  } catch {
    // Ignore storage errors
  }
}

export function scoreItemRank(item: VaultItem): number {
  let s = 0;
  if (item.editorsPick) s += 1000;
  if (item.topPick) s += 600;
  if (item.superstar) s += 450;
  if (item.recommended) s += 260;
  if (item.source === 'curated') s += 180;
  if (item.simpleOrder < 50) s += (50 - item.simpleOrder) * 12;
  return s;
}
