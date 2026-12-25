import fs from 'node:fs/promises';
import path from 'node:path';

const DEFAULT_TIMEOUT_MS = 8000;
const MAX_EVALS_PER_RUN = 20;
const RECHECK_DAYS = 14;

/**
 * Fetch a live snapshot of a website, using Playwright (real headless browser
 * to see rendered JS/DOM elements) when available, falling back to HTTP fetch.
 */
export async function fetchSiteSnapshot(url, timeoutMs = DEFAULT_TIMEOUT_MS) {
  try {
    const pw = await import('playwright').catch(() => null);
    if (pw?.chromium) {
      const browser = await pw.chromium.launch({ headless: true });
      try {
        const page = await browser.newPage({ userAgent: 'CosmicVault-Evaluator/1.0' });
        const res = await page.goto(url, { waitUntil: 'domcontentloaded', timeout: timeoutMs });
        await page.waitForTimeout(1500);
        const dom = await page.evaluate(() => {
          const title = document.title || '';
          const desc = document.querySelector('meta[name="description"]')?.getAttribute('content') || '';
          const headings = Array.from(document.querySelectorAll('h1,h2,h3')).slice(0, 8).map(e => e.textContent.trim()).filter(Boolean);
          const hasSearch = Boolean(document.querySelector('input[type="search"], input[placeholder*="search" i]'));
          const hasVideoOrMedia = Boolean(document.querySelector('video, iframe, [class*="player" i]'));
          const navCount = document.querySelectorAll('nav a, header a').length;
          const bodyText = (document.body?.innerText || '').replace(/\s+/g, ' ').trim().slice(0, 1800);
          return { title, desc, headings, hasSearch, hasVideoOrMedia, navCount, bodyText };
        });
        return {
          ok: Boolean(res && res.ok()),
          status: res?.status() || 200,
          rendered: true,
          title: dom.title.slice(0, 160),
          description: dom.desc.slice(0, 300),
          elementsSummary: `Headings: ${dom.headings.join(' | ')} | SearchUI: ${dom.hasSearch} | MediaPlayer: ${dom.hasVideoOrMedia} | NavLinks: ${dom.navCount}`,
          bodyText: dom.bodyText
        };
      } finally {
        await browser.close();
      }
    }
  } catch {}

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      redirect: 'follow',
      headers: {
        'User-Agent': 'CosmicVault-Evaluator/1.0 (+https://github.com)',
        Accept: 'text/html,application/xhtml+xml'
      }
    });
    if (!res.ok) return { ok: false, status: res.status };
    const html = (await res.text()).slice(0, 45000);
    const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
    const descMatch = html.match(/<meta[^>]*name=["']description["'][^>]*content=["']([\s\S]*?)["']/i)
      || html.match(/<meta[^>]*content=["']([\s\S]*?)["'][^>]*name=["']description["']/i);
    const bodyText = html
      .replace(/<script[\s\S]*?<\/script>/gi, ' ')
      .replace(/<style[\s\S]*?<\/style>/gi, ' ')
      .replace(/<[^>]+>/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 1800);

    return {
      ok: true,
      status: res.status,
      title: (titleMatch?.[1] || '').replace(/\s+/g, ' ').trim().slice(0, 160),
      description: (descMatch?.[1] || '').replace(/\s+/g, ' ').trim().slice(0, 300),
      bodyText
    };
  } catch {
    return { ok: false, status: 0 };
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Fetch real community/Reddit mentions for a domain (free, no API key needed).
 */
async function fetchWebReputation(domain, timeoutMs = 5000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(
      `https://www.reddit.com/search.json?q=${encodeURIComponent(`"${domain}"`)}&sort=relevance&limit=4`,
      { signal: controller.signal, headers: { 'User-Agent': 'CosmicVault-Evaluator/1.0' } }
    );
    if (!res.ok) return '';
    const data = await res.json();
    const posts = (data?.data?.children || [])
      .map(c => c?.data)
      .filter(Boolean)
      .map(p => `[r/${p.subreddit}] ${p.title} (score:${p.score})`)
      .slice(0, 4);
    return posts.join(' | ');
  } catch {
    return '';
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Trusted cross-source megathreads used as quality reference benchmarks alongside FMHY.
 */
export const TRUSTED_MEGATHREADS = {
  streaming: ['everythingmoe.com', 'wotaku.wiki', 'champagne.pages.dev', 'reddit.com/r/Piracy/wiki/megathread'],
  reading: ['everythingmoe.com', 'wotaku.wiki'],
  gaming: ['r-roms.github.io', 'emulation.gametechwiki.com', 'champagne.pages.dev'],
  privacy: ['privacyguides.org', 'prism-break.org'],
  dev: ['github.com/awesome-selfhosted/awesome-selfhosted', 'github.com/sindresorhus/awesome'],
  utilities: ['github.com/awesome-selfhosted/awesome-selfhosted', 'prism-break.org'],
  design: ['godly.website', 'mobbin.com', 'github.com/sindresorhus/awesome'],
  audio: ['champagne.pages.dev', 'reddit.com/r/Piracy/wiki/megathread']
};

/**
 * Call GitHub Models (built-in GITHUB_TOKEN) or Gemini API (GEMINI_API_KEY)
 * to evaluate a site's content quality, features, and UX from its live snapshot.
 */
async function callFreeAiEvaluator(entry, snapshot, webRep = '') {
  const refs = (TRUSTED_MEGATHREADS[entry.topic] || ['fmhy.net', 'reddit.com/r/Piracy/wiki/megathread']).join(', ');
  const prompt = [
    `Evaluate this website strictly from the live page snapshot and community mentions below. Do NOT invent features not present.`,
    `Name: ${entry.name}`,
    `URL: ${entry.url}`,
    `Category: ${entry.topic} / ${entry.sub || entry.section || ''}`,
    `Quality Reference Indexes: ${refs}`,
    `Page Title: ${snapshot.title || 'N/A'}`,
    `Meta Description: ${snapshot.description || 'N/A'}`,
    `DOM Elements: ${snapshot.elementsSummary || 'N/A'}`,
    `Community Mentions: ${webRep || 'None found'}`,
    `Page Text Snippet: ${snapshot.bodyText || 'N/A'}`,
    `Return ONLY valid JSON with keys:`,
    `{"contentQuality": 0-100, "features": 0-100, "uxEase": 0-100, "isGimmick": boolean, "evidence": "one concise factual sentence"}`
  ].join('\n');

  const geminiKey = process.env.GEMINI_API_KEY;
  const githubToken = process.env.GITHUB_TOKEN;

  try {
    if (geminiKey) {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(geminiKey)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{ parts: [{ text: prompt }] }],
            generationConfig: { responseMimeType: 'application/json', temperature: 0.1 }
          })
        }
      );
      if (!res.ok) return null;
      const data = await res.json();
      const raw = data?.candidates?.[0]?.content?.parts?.[0]?.text;
      return raw ? JSON.parse(raw) : null;
    }

    if (githubToken) {
      const res = await fetch('https://models.inference.ai.azure.com/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${githubToken}`
        },
        body: JSON.stringify({
          model: 'gpt-4o-mini',
          temperature: 0.1,
          response_format: { type: 'json_object' },
          messages: [
            { role: 'system', content: 'You are a strict web resource quality auditor. Output JSON only.' },
            { role: 'user', content: prompt }
          ]
        })
      });
      if (!res.ok) return null;
      const data = await res.json();
      const raw = data?.choices?.[0]?.message?.content;
      return raw ? JSON.parse(raw) : null;
    }
  } catch {
    return null;
  }
  return null;
}

/**
 * Run AI evaluations on up to MAX_EVALS_PER_RUN priority/new sites per sync.
 */
export async function runAiEvaluations(catalog, dataDir, { maxEvals = MAX_EVALS_PER_RUN } = {}) {
  const outPath = path.join(dataDir, 'ai-evaluations.json');
  let existing = {};
  try {
    existing = JSON.parse(await fs.readFile(outPath, 'utf8'));
  } catch {
    existing = {};
  }

  const hasAiKey = Boolean(process.env.GEMINI_API_KEY || process.env.GITHUB_TOKEN);
  if (!hasAiKey) {
    return { evaluatedCount: 0, totalTracked: Object.keys(existing).length, skippedReason: 'no_api_token' };
  }

  const now = Date.now();
  const recheckMs = RECHECK_DAYS * 86400 * 1000;
  const candidates = catalog
    .filter(item => {
      const prev = existing[item.id];
      if (!prev) return item.source === 'curated' || item.featured || item.editorsPick;
      return now - Date.parse(prev.evaluatedAt || 0) > recheckMs;
    })
    .slice(0, maxEvals);

  let evaluatedCount = 0;
  for (const item of candidates) {
    const snap = await fetchSiteSnapshot(item.url);
    if (!snap.ok) continue;
    let domain = '';
    try { domain = new URL(item.url).hostname.replace(/^www\./, ''); } catch {}
    const webRep = domain ? await fetchWebReputation(domain) : '';
    const ai = await callFreeAiEvaluator(item, snap, webRep);
    if (!ai || typeof ai.contentQuality !== 'number') continue;
    existing[item.id] = {
      id: item.id,
      url: item.url,
      contentQuality: Math.max(0, Math.min(100, Math.round(ai.contentQuality))),
      features: Math.max(0, Math.min(100, Math.round(ai.features ?? 50))),
      uxEase: Math.max(0, Math.min(100, Math.round(ai.uxEase ?? 50))),
      isGimmick: Boolean(ai.isGimmick),
      evidence: String(ai.evidence || '').slice(0, 240),
      provider: process.env.GEMINI_API_KEY ? 'gemini-2.5-flash' : 'github-models-gpt-4o-mini',
      evaluatedAt: new Date().toISOString()
    };
    evaluatedCount++;
  }

  await fs.writeFile(outPath, JSON.stringify(existing, null, 2));
  return { evaluatedCount, totalTracked: Object.keys(existing).length };
}
