# Bookmark Vault — by CosmicKotei

Curated directory of 21,000+ hand-picked sites and an automatically synchronized [FMHY](https://fmhy.net/) index across 12 topics.

- **Creator:** CosmicKotei ([Follow on X](https://x.com/CosmicKotei))
- **Official FMHY Source:** [`https://api.fmhy.net/single-page`](https://api.fmhy.net/single-page) (fallback: `https://raw.githubusercontent.com/fmhy/edit/main/docs`)

## Scripts

- `npm run sync` — Safely sync FMHY updates (preserves `data/curated.json` and `data/overrides.json`, creates a backup snapshot in `data/backups/`, rebuilds `data/featured.json`, `index.html`, and `megathread.html`).
- `npm run sync:dry` — Preview the FMHY sync diff without modifying any files.
- `npm run rollback` — Roll back to the latest snapshot in `data/backups/`.
- `npm run build` — Rebuild `data/featured.json`, `index.html`, and standalone `megathread.html`.
- `npm test` — Run all sync, sanitization, merge, and rollback unit tests.

## Automated Daily Sync

Configured via [`.github/workflows/sync-fmhy.yml`](.github/workflows/sync-fmhy.yml) running daily at `04:00 UTC` (plus manual `workflow_dispatch`). No browser tab needs to remain open.

## Deployment

Deploy `bookmark-vault/` directly as a static site on **Vercel**, **Cloudflare Pages**, or **GitHub Pages** (`vercel.json` and `_headers` include CSP, security headers, and `Cache-Control` rules).
