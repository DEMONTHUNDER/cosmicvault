import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const DATA_DIR = path.join(ROOT, 'data');

const VISIBLE_TOPICS = [
  'ai', 'streaming', 'design', 'dev', 'gaming', 'utilities',
  'privacy', 'learning', 'reading', 'audio', 'money', 'adult'
];

// Grounded Reddit / X / community-consensus domains gathered from search & viral lists
const COMMUNITY_DOMAINS = new Set([
  // AI
  'chatgpt.com', 'claude.ai', 'aistudio.google.com', 'notebooklm.google',
  'notebooklm.google.com', 'perplexity.ai', 'gemini.google.com', 'deepseek.com',
  'chat.deepseek.com', 'huggingface.co', 'lmstudio.ai', 'ollama.com',
  'openrouter.ai', 'n8n.io', 'gamma.app', 'getrecall.ai', 'groq.com',
  // Trusted cross-source megathreads (EverythingMoe, Wotaku, Champagne, r/Roms, Privacy Guides, PRISM Break, Awesome)
  'everythingmoe.com', 'wotaku.wiki', 'champagne.pages.dev', 'theindex.moe',
  'r-roms.github.io', 'emulation.gametechwiki.com', 'prism-break.org',
  // Streaming (live-verified HTTPS flagships + cross-source trusted picks)
  '7movies.mn', 'vumeto.live', 'cinejoy.pk', 'sweetfox.st', 'fprime.at',
  'atlantic.st', 'arrowtv.net', 'cinezo.st', '111flix.net', 'flystream.net',
  'sinya.st', 'vivarium.st', 'shuttletv.pk', 'cinelite.st', 'popcornmovies.st',
  'reanime.cz', 'animepahe.pw', 'anikototv.bz', 'enma.lol', 'miruro.to',
  'animesuge.cz', 'aniyan.to', 'anivault.moe', 'anidream.to',
  'watched.cx', 'moviexo.vercel.app', 'fmhy.net', 'stremio.com', 'jellyfin.org',
  'smarttubeapp.github.io', 'animepahe.ru', 'animepahe.si', 'miruro.tv',
  'hydrahd.com', 'hydrahd.me', 'cineby.app',
  'cineby.ru', 'stremio.com', 'vumeto.com', 'cinejoy.to', 'flystream.to',
  'pstream.org', 'vidbinge.com', 'braflix.ru', 'hianime.to',
  // Design
  'mobbin.com', 'godly.website', 'lapa.ninja', 'landingfolio.com', 'saaspo.com',
  'collectui.com', 'figma.com', 'ui.shadcn.com', 'flowbite.com', 'are.na',
  'fonts.google.com', '21st.dev', 'sakuga-vfx.vercel.app', 'canva.com',
  'coolors.co', 'lucide.dev', 'excalidraw.com', 'unsplash.com', 'pexels.com',
  // Dev & Cloud
  'github.com', 'ntfy.sh', 'zrok.io', 'vercel.com', 'supabase.com',
  'cloudflare.com', 'railway.app', 'render.com', 'codepen.io', 'replit.com',
  'roadmap.sh', 'devdocs.io', 'regex101.com', 'transform.tools',
  // Gaming (verified safe repacks, DRM-free, Redump/No-Intro & emulators)
  'vimm.net', 'steamrip.com', 'cs.rin.ru', 'gog-games.to', 'fitgirl-repacks.site',
  'dodi-repacks.site', 'r-roms.github.io', 'myrient.erista.me', 'cdromance.org',
  'itch.io', 'retroarch.com', 'protondb.com', 'howlongtobeat.com', 'nexusmods.com',
  'pcsx2.net', 'rpcs3.net', 'dolphin-emu.org', 'ppsspp.org', 'duckstation.org', 'shadps4.net',
  // Utilities
  'raindrop.io', 'localsend.org', 'bitwarden.com', 'stirlingpdf.com',
  'cobalt.tools', 'tinywow.com', 'it-tools.tech', 'archive.org', 'virustotal.com',
  // Privacy & OSINT
  'privacyguides.org', 'switching.software', 'ublockorigin.com', 'mullvad.net',
  'proton.me', 'simplelogin.io', 'freetubeapp.io', 'torproject.org',
  'signal.org', 'privacytools.io', 'intelx.io', 'osintframework.com',
  // Learning
  'archive.org', 'annas-archive.org', 'libgen.li', 'ocw.mit.edu', 'coursera.org',
  'edx.org', 'khanacademy.org', 'freecodecamp.org', 'theodinproject.com',
  'wikipedia.org', 'wolframalpha.com', 'z-lib.fm',
  // Comics / Manga / Books (high-quality UI, ad-free & verified preservation)
  'mangadex.org', 'mihon.app', 'paperback.moe', 'aidoku.app', 'weebcentral.com',
  'mangafire.to', 'comix.to', 'comick.dev', 'mangaball.net', 'atsu.moe',
  'onisaga.com', 'asurascans.com', 'batcave.biz', 'comic-vault.surge.sh',
  'webtoons.com', 'royalroad.com', 'wuxiaworld.com', 'novelupdates.com',
  'standardebooks.org', 'gutenberg.org', 'annas-archive.org', 'dc.com', 'marvel.com',
  // Audio (FLAC/lossless sources, free ad-free streaming & FOSS tools prioritized)
  'slsknet.org', 'nicotine-plus.org', 'monochrome.st', 'squid.wtf', 'lucida.to',
  'doubledouble.top', 'antra.hoshi.cfd', 'cyan-dl.pages.dev', 'exactaudiocopy.de',
  'downloads.khinsider.com', 'khinsider.squid.wtf', 'nuclear.js.org',
  'spek.cc', 'navidrome.org', 'foobar2000.org', 'ardour.org',
  'lidarr.audio', 'radio.garden', 'mynoise.net', 'audacityteam.org',
  'freesound.org', 'listenbrainz.org', 'musicbrainz.org', 'picard.musicbrainz.org',
  'everynoise.com', 'somafm.com', 'lofigirl.com', 'redacted.sh', 'orpheus.network',
  'audiobookbay.lu', 'music.youtube.com', 'soundcloud.com', 'tunebat.com', 'last.fm',
  // Money
  'levels.fyi', 'finviz.com', 'tradingview.com', 'openbb.co', 'indiehackers.com'
]);

function readJson(p, fallback) {
  try { return JSON.parse(fs.readFileSync(p, 'utf8')); } catch { return fallback; }
}

function getHost(url) {
  try { return new URL(url).hostname.toLowerCase().replace(/^www\./, ''); } catch { return ''; }
}

export function buildSimpleTop50(dataDir = DATA_DIR) {
  const bmRaw = readJson(path.join(dataDir, 'bookmarks.json'), []);
  const bookmarks = Array.isArray(bmRaw) ? bmRaw : (bmRaw.bookmarks || []);
  const rankings = readJson(path.join(dataDir, 'rankings.json'), {});
  const healthRaw = readJson(path.join(dataDir, 'health-checks.json'), {});
  const healthMap = healthRaw.entries || healthRaw;
  const domainRanks = readJson(path.join(dataDir, 'domain-ranks.json'), {});
  const aiEvals = readJson(path.join(dataDir, 'ai-evaluations.json'), {});
  const xviral = readJson(path.join(dataDir, 'xviral-highlights.json'), {});
  const xviralCanons = new Set(Object.keys(xviral.highlightsByCanon || {}));
  const xviralHosts = new Set();
  for (const c of xviralCanons) {
    const h = getHost(c);
    if (h) xviralHosts.add(h);
  }

  const byTopic = {};
  const meta = {
    generatedAt: new Date().toISOString(),
    limitPerTopic: 50,
    priority: ['Reddit/X/Social Media Consensus', 'FMHY Stars & Superstars', 'Rankings, Live Health & Tranco Checks'],
    counts: {}
  };

  // Build down-host lookup so confirmed dead domains never sneak back in via duplicate IDs
  const downHosts = new Set();
  for (const h of Object.values(healthMap)) {
    if (h && h.status === 'down' && h.url) {
      const dh = getHost(h.url);
      if (dh) downHosts.add(dh);
    }
  }

  for (const tid of VISIBLE_TOPICS) {
    const pool = bookmarks.filter(b => {
      if (b.topic !== tid) return false;
      if (tid === 'streaming') {
        const subText = `${b.sub || ''} ${b.originalSubSection || ''} ${b.section || ''}`.toLowerCase();
        const fullText = `${b.name || ''} ${b.url || ''} ${b.tweetHook || ''}`.toLowerCase();
        // Exclude non-streaming junk: downloads, torrents, subtitles, trackers, guides, wikipedia
        if (/download|torrent|subtitle|tracking|database|guide|wiki|repack|codec|player plugin|script/i.test(subText)) return false;
        if (/wikipedia\.org/i.test(b.url || '')) return false;
        if (/\b(download only|torrent tracker|subtitle search|wiki comparison)\b/i.test(fullText)) return false;
      }
      return true;
    });

    const scored = pool.map(b => {
      const host = getHost(b.url);
      const rk = rankings[b.id] || {};
      const health = healthMap[b.id];
      const isDown = (health && health.status === 'down') || downHosts.has(host);
      const isUp = health && health.status === 'up';
      const tranco = domainRanks[host] || domainRanks[`www.${host}`] || 0;
      const fullText = `${b.name || ''} ${b.url || ''} ${b.tweetHook || ''} ${(b.tags || []).join(' ')}`.toLowerCase();
      const subText = `${b.sub || ''} ${b.originalSubSection || ''} ${b.section || ''}`.toLowerCase();

      // 1. Real Evidence Score from rankings.json (1:1 uncapped — quality, features, reliability, traffic)
      const rankScore = Number(rk.popularityScore || rk.score || b.score || 0);

      // 2. High-Quality UI & Ad-Free Experience Bonus (uses real live visual/AI audits when available!)
      let uiBonus = 0;
      const ai = aiEvals[b.id];
      if (ai && typeof ai.uxEase === 'number' && !ai.isGimmick) {
        uiBonus += Math.round((ai.uxEase - 65) * 48) + Math.round(((ai.contentQuality || 70) - 70) * 20);
        if (ai.isGimmick) uiBonus -= 10000;
      } else if (/popup\s*\+\s*redirect\s*free|ad-?free|no ads|zero clutter|clean ui|modern ui|material you|ad-toggle|distraction-?free|minimal ui|no popups/i.test(fullText)) {
        uiBonus += 900;
      }
      if (/4k|uhd|hdr|flac|lossless/i.test(fullText)) {
        uiBonus += 350;
      }

      // 3. Balanced Cross-Source Community & Star Bonuses (tie-breakers, never drown out real evidence)
      let socialScore = 0;
      if (COMMUNITY_DOMAINS.has(host)) socialScore += 750;
      if (xviralHosts.has(host) || xviralCanons.has(b.url)) socialScore += 400;
      if (b.topPick) socialScore += 450;
      if (b.editorsPick) socialScore += 350;
      if (b.featured) socialScore += 250;
      if (b.source === 'curated') socialScore += 200;

      let starScore = 0;
      if (b.fmhyTier === 'superstar' || b.fmhySuperstar) starScore += 500;
      else if (b.fmhyRecommended) starScore += 250;

      // 4. Live Health & Global Traffic
      const healthScore = isDown ? -25000 : (isUp ? 250 : 0);
      const trancoScore = tranco > 0 ? Math.max(0, Math.round(350 - Math.log10(tranco) * 55)) : 0;

      // 5. Category-specific quality & anti-junk rules
      let streamingBonus = 0;
      if (tid === 'streaming') {
        if (String(b.url || '').startsWith('http://')) streamingBonus -= 4000;
        if (/stream aggregators|anime streaming|live tv|live sports|android tv|smart tv|streaming apps/i.test(subText)) streamingBonus += 400;
      }

      let audioBonus = 0;
      if (tid === 'audio') {
        const isPaidAudio = /\b(paid|subscription|trial|freemium|score-perfect|moises|pocketcasts|spotify\.com|apple\.com|tidal\.com|qobuz\.com|deezer\.com|bandcamp\.com|amazon\.com|audible\.com|suno\.com|udio\.com)\b/i.test(`${host} ${fullText}`);
        const isWikiComparison = host === 'wikipedia.org' && /comparison/i.test(b.url || '');
        if (isPaidAudio || isWikiComparison) audioBonus -= 18000;
        if (/audio ripping|download sites|game soundtracks|media soundtracks|audio torrenting|streaming apps|android music streaming/i.test(subText)) audioBonus += 1400;
        if (/\b(flac|lossless|rip|ripper|soulseek|nicotine|lucida|doubledouble|streamrip|monochrome|squid\.wtf|spotube|outertune|simpmusic|nuclear|navidrome|spek|foobar2000|spotdl|yt-dlp|open source|ad-free|free)\b/i.test(fullText)) audioBonus += 600;
      }

      let gamingBonus = 0;
      if (tid === 'gaming') {
        const isPaidStore = /\b(store\.steampowered\.com|store\.epicgames\.com|xbox\.com|playstation\.com|nintendo\.com|humblebundle\.com|fanatical\.com|greenmangaming\.com|g2a\.com|eneba\.com)\b/i.test(host);
        if (isPaidStore) gamingBonus -= 16000;
        if (/download games|game repacks|roms|emulat|repack|abandonware/i.test(subText)) gamingBonus += 1100;
        if (/\b(fitgirl|steamrip|cs\.rin\.ru|gog-games|dodi|vimm|myrient|cdromance|retroarch|pcsx2|rpcs3|dolphin|ppsspp|duckstation|shadps4|open source|free)\b/i.test(fullText)) gamingBonus += 600;
      }

      // Universal free-first & anti-filler rule across ALL sections
      let freeBonus = 0;
      const isPaidGeneral = /\b(paid|subscription only|paid only|paywall|enterprise only|free trial only|no free tier)\b/i.test(fullText);
      const isWikiComparison = host === 'wikipedia.org' && /comparison|list_of_/i.test(b.url || '');
      const isMiscatLearning = tid === 'learning' && /filterlists|remove watermark/i.test(`${b.name || ''} ${b.url || ''}`);
      if (isPaidGeneral || isWikiComparison || isMiscatLearning) freeBonus -= 8000;
      if (/\b(open source|foss|self-hosted|100% free|completely free|no sign-?up|free tier)\b/i.test(fullText)) freeBonus += 400;

      // Slightly demote generic scraped link labels so flagship named sites lead
      const isGenericName = /^(desktop|desktop app|mobile|web|app|site|link)$/i.test(String(b.name || '').trim());
      const nameQuality = isGenericName ? -3500 : 0;

      const total = rankScore + uiBonus + socialScore + starScore + healthScore + trancoScore + streamingBonus + audioBonus + gamingBonus + freeBonus + nameQuality;
      return {
        id: b.id,
        name: b.name,
        url: b.url,
        host,
        total,
        isDown,
        social: socialScore > 0,
        starred: starScore > 0
      };
    });

    // Deduplicate by domain so Top 50 has maximum variety
    scored.sort((a, b) => b.total - a.total);
    const seenHosts = new Set();
    const topIds = [];
    for (const s of scored) {
      if (s.isDown && topIds.length >= 10) continue;
      if (s.host && seenHosts.has(s.host)) continue;
      if (s.host) seenHosts.add(s.host);
      topIds.push(s.id);
      if (topIds.length >= 50) break;
    }

    byTopic[tid] = topIds;
    meta.counts[tid] = topIds.length;
  }

  const out = { _meta: meta, byTopic };
  fs.writeFileSync(path.join(dataDir, 'simple-top50.json'), JSON.stringify(out, null, 2));
  return out;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const res = buildSimpleTop50();
  console.log('Built data/simple-top50.json:', JSON.stringify(res._meta.counts));
}
