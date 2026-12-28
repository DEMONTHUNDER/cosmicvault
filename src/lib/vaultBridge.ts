export interface VaultSnapshot {
  totalLabel: string;
  curatedCount: number;
  savedCount: number;
  sfwOnly: boolean;
  query: string;
}

function readSavedCount(): number {
  try {
    const raw = window.localStorage.getItem('vault_saved_v1');
    if (!raw) return 0;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.length : 0;
  } catch {
    return 0;
  }
}

export function formatIssueCode(total: number): string {
  if (!Number.isFinite(total) || total <= 0) return '#20.4K';
  if (total >= 1000) return `#${(total / 1000).toFixed(1)}K`;
  return `#${total}`;
}

export function readVaultSnapshot(): VaultSnapshot {
  const heroTotalText = document.getElementById('heroTotalCount')?.textContent?.replace(/[^\d]/g, '') || '';
  const totalNum = parseInt(heroTotalText, 10) || 20400;

  const resultLine = document.getElementById('resultLine')?.textContent || '';
  const sfwMatch = resultLine.match(/(\d[\d,]*)\s+SFW/i);
  const curatedCount = sfwMatch ? parseInt(sfwMatch[1].replace(/,/g, ''), 10) : 547;

  const nsfwBtn = document.getElementById('nsfwToggle');
  const nsfwActive =
    nsfwBtn?.getAttribute('aria-pressed') === 'true' ||
    nsfwBtn?.classList.contains('on') ||
    nsfwBtn?.classList.contains('active') ||
    false;

  const searchEl = document.getElementById('search') as HTMLInputElement | null;

  return {
    totalLabel: formatIssueCode(totalNum),
    curatedCount,
    savedCount: readSavedCount(),
    sfwOnly: !nsfwActive,
    query: searchEl?.value ?? '',
  };
}

export function syncSearchQuery(nextQuery: string) {
  const searchEl = document.getElementById('search') as HTMLInputElement | null;
  if (!searchEl) return;
  if (searchEl.value !== nextQuery) {
    searchEl.value = nextQuery;
    searchEl.dispatchEvent(new Event('input', { bubbles: true }));
  }
}

export function triggerCommandPalette() {
  window.dispatchEvent(new CustomEvent('cv:open-palette'));
}

export function triggerSavedView() {
  window.dispatchEvent(new CustomEvent('cv:open-saved'));
}

export function scrollToVault() {
  const target = document.getElementById('cv-vault') || document.getElementById('topics') || document.getElementById('browseRoot');
  const lenis = window.__cosmicScroll?.lenis;
  if (lenis && target) {
    lenis.scrollTo(target, { offset: -84, duration: 1.05 });
    return;
  }
  if (target) {
    const top = target.getBoundingClientRect().top + window.scrollY - 84;
    window.scrollTo({ top, behavior: 'smooth' });
  }
}
