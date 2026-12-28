import { StrictMode, useCallback, useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import './styles/observatory.css';
import { EditionProvider } from './components/motion/EditionProvider';
import { SmoothScrollProvider, useSmoothScroll } from './components/motion/SmoothScrollProvider';
import { ObservatoryHeader } from './components/layout/ObservatoryHeader';
import { ObservatoryHero } from './components/hero/ObservatoryHero';
import { ObservatoryWorkspace } from './components/vault/ObservatoryWorkspace';
import { CursorContextPill } from './components/motion/CursorContextPill';
import { formatIssueCode } from './lib/vaultBridge';
import type { VaultItem } from './types/vault';

function readInitialQuery(): string {
  try {
    return new URLSearchParams(window.location.search).get('q') || '';
  } catch {
    return '';
  }
}

function ObservatoryApp() {
  const { lenis } = useSmoothScroll();
  const [query, setQuery] = useState<string>(() => readInitialQuery());
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [searchDocked, setSearchDocked] = useState(false);
  const [allItems, setAllItems] = useState<VaultItem[]>([]);
  const [inspectorItem, setInspectorItem] = useState<VaultItem | null>(null);
  const searchLineRef = useRef<HTMLDivElement | null>(null);
  const [meta, setMeta] = useState({ total: 20400, curated: 547, saved: 0 });

  const handleMetaChange = useCallback(
    (next: { total: number; curated: number; saved: number }) => setMeta(next),
    []
  );

  const handleItemsLoaded = useCallback((loaded: VaultItem[]) => {
    setAllItems(loaded);
  }, []);

  const scrollToIndex = useCallback(() => {
    const el = document.getElementById('cv-vault');
    if (lenis && el) {
      lenis.scrollTo(el, { offset: -68, duration: 1.05 });
      return;
    }
    el?.scrollIntoView({ behavior: 'smooth' });
  }, [lenis]);

  useEffect(() => {
    const el = searchLineRef.current;
    if (!el) return;
    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        setSearchDocked(!entry.isIntersecting && entry.boundingClientRect.top < 72);
      },
      { threshold: 0.05, rootMargin: '-64px 0px 0px 0px' }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  return (
    <>
      <div className="cv-fiber-grain" aria-hidden="true" />
      <CursorContextPill />
      <ObservatoryHeader
        totalLabel={formatIssueCode(meta.total).replace(/^#/, '')}
        savedCount={meta.saved}
        query={query}
        onQueryChange={setQuery}
        searchDocked={searchDocked}
        onOpenPalette={() => setPaletteOpen(true)}
        onJumpToSaved={scrollToIndex}
      />
      <ObservatoryHero
        totalCount={meta.total}
        items={allItems}
        query={query}
        onQueryChange={setQuery}
        onEnterIndex={scrollToIndex}
        onOpenPalette={() => setPaletteOpen(true)}
        onInspect={setInspectorItem}
        searchLineRef={searchLineRef}
      />
      <ObservatoryWorkspace
        query={query}
        onQueryChange={setQuery}
        paletteOpen={paletteOpen}
        onSetPaletteOpen={setPaletteOpen}
        inspectorItem={inspectorItem}
        onSetInspectorItem={setInspectorItem}
        onItemsLoaded={handleItemsLoaded}
        onMetaChange={handleMetaChange}
      />
    </>
  );
}

const MOUNT_ID = 'cv-prism-stage-root';

function mountObservatory() {
  document.documentElement.classList.add('cv-obs-ready');
  if (!document.documentElement.hasAttribute('data-edition')) {
    try {
      const saved = window.localStorage.getItem('cv_obs_edition_v1');
      document.documentElement.setAttribute('data-edition', saved === 'night' ? 'night' : 'paper');
    } catch {
      document.documentElement.setAttribute('data-edition', 'paper');
    }
  }
  let rootEl = document.getElementById(MOUNT_ID);
  if (!rootEl) {
    rootEl = document.createElement('div');
    rootEl.id = MOUNT_ID;
    document.body.prepend(rootEl);
  }
  createRoot(rootEl).render(
    <StrictMode>
      <EditionProvider>
        <SmoothScrollProvider>
          <ObservatoryApp />
        </SmoothScrollProvider>
      </EditionProvider>
    </StrictMode>
  );
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', mountObservatory, { once: true });
} else {
  mountObservatory();
}
