import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  cleanText,
  validateAndCanonUrl,
  stableId,
  mapSectionToTopic,
  mapSubSection,
  extractFeatureTags,
  computePopularityScore,
  parseFmhyMarkdown,
  mergeCatalog
} from '../scripts/fmhy-core.mjs';
import { createBackup, rollbackLatest } from '../scripts/sync-fmhy.mjs';
import { ROOT } from '../scripts/build.mjs';

test('validateAndCanonUrl rejects unsafe and malformed URLs', () => {
  assert.equal(validateAndCanonUrl('javascript:alert(1)'), null);
  assert.equal(validateAndCanonUrl('data:text/html,<script>alert(1)</script>'), null);
  assert.equal(validateAndCanonUrl('http://127.0.0.1:8080/admin'), null);
  assert.equal(validateAndCanonUrl('https://user:pass@example.com/'), null);
  assert.equal(validateAndCanonUrl('https://localhost/test'), null);
  assert.equal(validateAndCanonUrl('not a url'), null);

  const ok = validateAndCanonUrl('https://WWW.Example.com/path/');
  assert.ok(ok);
  assert.equal(ok.canon, 'https://example.com/path');
});

test('cleanText strips HTML tags, markdown, and control characters', () => {
  const dirty = '<script>alert(1)</script>**Cool Tool** — [Docs](https://x.com)\u0000';
  const cleaned = cleanText(dirty);
  assert.equal(cleaned, 'Cool Tool — Docs');
  assert.ok(!cleaned.includes('<script>'));
});

test('parseFmhyMarkdown parses verbatim sections, superstars, mirrors, alternates, notes & skips XSS', () => {
  const md = `
# ► Streaming Sites

## ▷ Stream Aggregators
* **Note** - Use an adblocker.
* ↪️ **[Internal](https://www.reddit.com/r/FREEMEDIAHECKYEAH/wiki/audio)**
* 🌟 **[ArrowTV](https://arrowtv.net/)**, [2](https://arrowtv.st/) or [Cinezo](https://www.cinezo.st/) - 4K / Dual Audio / External Subs / Ad-Toggle / [Discord](https://discord.gg/example) / [Status](https://status.example/)
* ⭐ **[Flixer](https://flixer.gd)** - 1080p / Ad-Toggle
* [Evil Link](javascript:alert(1)) - Bad
* [Duplicate Arrow](https://www.arrowtv.net/) - Duplicate canonical URL

# ► AI Chatbots
* 🌐 **[OpenRouter](https://openrouter.ai/)** - Unified API for LLMs - API / Free Tier
`;
  const res = parseFmhyMarkdown(md, { docHint: 'video.md' });
  assert.equal(res.skippedUnsafe, 1);
  assert.equal(res.items.length, 4);
  assert.equal(res.sections[0].title, 'Streaming Sites');
  assert.equal(res.sections[0].subsections[0].title, 'Stream Aggregators');
  assert.equal(res.sections[0].subsections[0].notes[0], 'Note - Use an adblocker.');

  assert.equal(res.items[0].name, 'ArrowTV');
  assert.equal(res.items[0].fmhyTier, 'superstar');
  assert.equal(res.items[0].fmhyRecommended, true);
  assert.equal(res.items[0].mirrors[0].url, 'https://arrowtv.st/');
  assert.equal(res.items[0].metaLinks.length, 2);
  assert.equal(res.items[0].originalSection, 'Streaming Sites');
  assert.equal(res.items[0].originalSubSection, 'Stream Aggregators');
  assert.ok(res.items[0].tags.includes('4K'));
  assert.ok(res.items[0].tags.includes('Dual Audio'));

  assert.equal(res.items[1].name, 'Cinezo');
  assert.equal(res.items[1].fmhyTier, 'superstar');
  assert.equal(res.items[2].name, 'Flixer');
  assert.equal(res.items[2].fmhyTier, 'star');
  assert.equal(res.items[3].name, 'OpenRouter');
  assert.equal(res.items[3].fmhyOrder, 3);
});

test('mergeCatalog protects curated and modified records, tracks add/update/relocate/remove', () => {
  const curated = [
    {
      id: stableId('https://custom-addition.example'),
      name: 'Custom Additional Tool',
      url: 'https://custom-addition.example/',
      topic: 'ai',
      tweetHook: 'My independent addition',
      tags: ['API', 'Curated'],
      featured: true,
      nsfw: false
    }
  ];

  const existing = [
    ...curated.map(c => ({ ...c, source: 'curated' })),
    {
      id: stableId('https://example.org/keep'),
      name: 'Keep Tool',
      url: 'https://example.org/keep',
      topic: 'dev',
      tweetHook: 'Old desc',
      tags: ['FMHY'],
      source: 'fmhy',
      section: 'Dev'
    },
    {
      id: stableId('https://example.org/mod'),
      name: 'Modified Tool',
      url: 'https://example.org/mod',
      topic: 'utilities',
      tweetHook: 'Old FMHY desc',
      tags: ['FMHY'],
      source: 'fmhy',
      section: 'File Tools'
    },
    {
      id: stableId('https://example.org/gone'),
      name: 'Removed Upstream',
      url: 'https://example.org/gone',
      topic: 'gems',
      tweetHook: 'Gone',
      tags: ['FMHY'],
      source: 'fmhy',
      section: 'Fun Sites'
    }
  ];

  const overrides = {
    [stableId('https://example.org/mod')]: {
      tweetHook: 'Owner preserved override description',
      featured: true
    }
  };

  const fmhyItems = [
    // Duplicate of curated URL — must NOT overwrite curated
    {
      id: stableId('https://openrouter.ai'),
      name: 'OpenRouter FMHY',
      url: 'https://openrouter.ai',
      topic: 'gems',
      tweetHook: 'FMHY generic',
      tags: ['FMHY'],
      nsfw: false,
      source: 'fmhy',
      section: 'AI'
    },
    // Relocated from dev -> privacy
    {
      id: stableId('https://example.org/keep'),
      name: 'Keep Tool',
      url: 'https://example.org/keep',
      topic: 'privacy',
      tweetHook: 'Old desc',
      tags: ['FMHY'],
      nsfw: false,
      source: 'fmhy',
      section: 'Privacy'
    },
    // Override target — must keep override description
    {
      id: stableId('https://example.org/mod'),
      name: 'Modified Tool Upstream',
      url: 'https://example.org/mod',
      topic: 'utilities',
      tweetHook: 'Upstream tried to overwrite',
      tags: ['FMHY'],
      nsfw: false,
      source: 'fmhy',
      section: 'File Tools'
    },
    // Brand new item
    {
      id: stableId('https://example.org/new'),
      name: 'Brand New',
      url: 'https://example.org/new',
      topic: 'ai',
      tweetHook: 'Fresh addition',
      tags: ['FMHY'],
      nsfw: false,
      source: 'fmhy',
      section: 'AI'
    }
  ];

  const { bookmarks, rankings, stats } = mergeCatalog({ existing, curated, overrides, fmhyItems });
  assert.equal(stats.curatedCount, 1);
  assert.equal(stats.modifiedCount, 1);
  assert.equal(stats.fmhyCount, 3);
  assert.equal(stats.added, 2);
  assert.equal(stats.relocated, 1);
  assert.equal(stats.removed, 1);

  // Verify original FMHY ordering is preserved ahead of additional curated resources
  const firstFmhyIdx = bookmarks.findIndex(b => b.origin === 'fmhy');
  const lastFmhyIdx = bookmarks.map(b => b.origin).lastIndexOf('fmhy');
  const additionalIdx = bookmarks.findIndex(b => b.origin === 'additional');
  assert.ok(firstFmhyIdx === 0);
  assert.ok(additionalIdx > lastFmhyIdx, 'Additional resources must appear after original FMHY entries');

  // Verify separated ranking metadata does not mutate original ordering
  assert.ok(rankings && typeof rankings === 'object');
  const add = bookmarks.find(b => b.url.includes('custom-addition.example'));
  assert.ok(rankings[add.id] && typeof rankings[add.id].popularityScore === 'number');
  assert.equal(add.tweetHook, 'My independent addition');
  assert.equal(add.origin, 'additional');

  const mod = bookmarks.find(b => b.url.includes('/mod'));
  assert.equal(mod.tweetHook, 'Owner preserved override description');
  assert.equal(mod.source, 'modified');
  assert.equal(mod.featured, true);
});

test('mapSectionToTopic and mapSubSection classify sections and preserve exact subsections cleanly', () => {
  assert.equal(mapSectionToTopic('AI Chatbots', '', 'ai.md'), 'ai');
  assert.equal(mapSectionToTopic('Adblocking', '', 'privacy.md'), 'privacy');
  assert.equal(mapSectionToTopic('Streaming Sites', '', 'video.md'), 'streaming');
  assert.equal(mapSectionToTopic('Emulation / ROMs', '', 'gaming.md'), 'gaming');
  assert.equal(mapSectionToTopic('Fonts', '', 'text-tools.md'), 'design');
  assert.equal(mapSectionToTopic('Ebooks', '', 'reading.md'), 'learning');

  assert.equal(mapSubSection('streaming', 'Streaming Sites', 'Stream Aggregators'), 'Stream Aggregators');
  assert.equal(mapSubSection('ai', 'AI Chatbots', 'Local AI Frontends'), 'Local AI Frontends');
  assert.equal(mapSubSection('design', 'Fonts', ''), 'Fonts');
  assert.equal(mapSubSection('privacy', 'VPN', ''), 'VPN');
});

test('popularity ranking elevates top-trafficked and starred sites above obscure URLs', () => {
  const domainRanks = { 'stremio.com': 35000, 'obscure-mirror.invalid': 0 };
  const s1 = computePopularityScore({ url: 'https://www.stremio.com/', source: 'fmhy', _starred: true, featured: false }, domainRanks, 0.9);
  const s2 = computePopularityScore({ url: 'https://obscure-mirror.invalid/', source: 'fmhy', _starred: false, featured: false }, domainRanks, 0.5);
  const ghRepo = computePopularityScore({ url: 'https://github.com/some/repo', source: 'fmhy', starred: false }, { 'github.com': 30 }, 0.5);
  const ghRoot = computePopularityScore({ url: 'https://github.com/', source: 'curated', featured: true }, { 'github.com': 30 }, 0.99);
  assert.ok(s1 > s2);
  assert.ok(ghRoot > ghRepo);

  const tags = extractFeatureTags('Watch movies - 4K / Dual Audio / External Subs / Ad-Toggle', 'https://example.com', 'streaming', 'Stream Aggregators', true);
  assert.ok(tags.includes('4K'));
  assert.ok(tags.includes('Dual Audio'));
  assert.ok(!tags.some(t => /fmhy/i.test(t)));
});

test('data integrity: verbatim FMHY tree, ordering, valid URLs & non-duplicate entries', () => {
  const dataPath = path.join(ROOT, 'data', 'bookmarks.json');
  const curatedPath = path.join(ROOT, 'data', 'curated.json');
  const treePath = path.join(ROOT, 'data', 'fmhy-tree.json');
  const bm = JSON.parse(fs.readFileSync(dataPath, 'utf8'));
  const cur = JSON.parse(fs.readFileSync(curatedPath, 'utf8'));
  const tree = JSON.parse(fs.readFileSync(treePath, 'utf8'));
  assert.ok(bm.length >= 10000);
  assert.ok(Array.isArray(cur));
  assert.ok(tree.pageCount >= 20);
  const videoPage = tree.pages.find(p => p.id === 'video');
  assert.ok(videoPage && videoPage.sections[0].title === 'Streaming Sites');
  assert.equal(videoPage.sections[0].subsections[0].title, 'Stream Aggregators');
  let lastOrder = -1;
  for (const item of bm) {
    assert.ok(item.id && item.id.startsWith('bv_'));
    assert.ok(validateAndCanonUrl(item.url), `Invalid URL in catalog: ${item.url}`);
    if (item.origin === 'fmhy') {
      assert.ok(item.fmhyOrder > lastOrder, 'FMHY order must be strictly preserved');
      lastOrder = item.fmhyOrder;
    }
  }
});

test('backup and rollbackLatest safely restore previous valid dataset', () => {
  const dataPath = path.join(ROOT, 'data', 'bookmarks.json');
  const statusPath = path.join(ROOT, 'data', 'sync-status.json');
  const originalRaw = fs.readFileSync(dataPath, 'utf8');
  const originalStatusRaw = fs.readFileSync(statusPath, 'utf8');
  const original = JSON.parse(originalRaw);
  const backupId = createBackup();
  assert.ok(backupId.startsWith('backup-'));
  try {
    // Simulate a bad write (trimmed catalog) and verify rollback restores exact count
    fs.writeFileSync(dataPath, JSON.stringify(original.slice(0, 5)));
    const restored = rollbackLatest();
    assert.equal(restored.backupId, backupId);
    assert.equal(restored.total, original.length);
    const after = JSON.parse(fs.readFileSync(dataPath, 'utf8'));
    assert.equal(after.length, original.length);
  } finally {
    // Clean up test backup file and restore exact sync-status + build artifacts
    const backupFile = path.join(ROOT, 'data', 'backups', `${backupId}.json`);
    if (fs.existsSync(backupFile)) fs.unlinkSync(backupFile);
    fs.writeFileSync(dataPath, originalRaw);
    fs.writeFileSync(statusPath, originalStatusRaw);
  }
});
