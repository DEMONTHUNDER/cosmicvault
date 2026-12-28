import type { VaultItem } from '../types/vault';

export interface ParsedSearchQuery {
  cats: string[];
  tags: string[];
  domains: string[];
  pickOnly: boolean;
  terms: string[];
}

export function parseSmartQuery(raw: string): ParsedSearchQuery {
  const result: ParsedSearchQuery = {
    cats: [],
    tags: [],
    domains: [],
    pickOnly: false,
    terms: [],
  };

  const parts = raw.trim().split(/\s+/).filter(Boolean);
  for (const part of parts) {
    const colon = part.indexOf(':');
    if (colon > 0) {
      const key = part.slice(0, colon).toLowerCase();
      const val = part.slice(colon + 1).toLowerCase();
      if (!val) continue;
      if (key === 'cat' || key === 'category' || key === 'topic') {
        result.cats.push(val);
        continue;
      }
      if (key === 'tag') {
        result.tags.push(val.replace(/-/g, ' '));
        result.tags.push(val);
        continue;
      }
      if (key === 'domain' || key === 'host' || key === 'site') {
        result.domains.push(val);
        continue;
      }
      if (key === 'pick' && (val === 'true' || val === '1' || val === 'yes')) {
        result.pickOnly = true;
        continue;
      }
    }
    result.terms.push(part.toLowerCase());
  }

  return result;
}

export function matchesSmartQuery(item: VaultItem, parsed: ParsedSearchQuery): boolean {
  if (parsed.pickOnly && !(item.editorsPick || item.topPick || item.superstar)) {
    return false;
  }

  if (parsed.cats.length > 0) {
    const topicId = item.topic.toLowerCase();
    const topicLbl = item.topicLabel.toLowerCase();
    const ok = parsed.cats.some((c) => topicId.includes(c) || topicLbl.includes(c));
    if (!ok) return false;
  }

  if (parsed.domains.length > 0) {
    const dom = item.domain.toLowerCase();
    const ok = parsed.domains.some((d) => dom.includes(d));
    if (!ok) return false;
  }

  if (parsed.tags.length > 0) {
    const featStr = `${item.features.join(' ')} ${item.tags.join(' ')}`.toLowerCase();
    const ok = parsed.tags.some((t) => featStr.includes(t));
    if (!ok) return false;
  }

  for (const term of parsed.terms) {
    if (!item.searchIdx.includes(term)) return false;
  }

  return true;
}
