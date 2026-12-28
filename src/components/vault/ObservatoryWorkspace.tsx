import { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { X } from 'lucide-react';
import {
  TOPICS,
  loadVaultDataset,
  readSavedUrls,
  scoreItemRank,
  writeSavedUrls,
} from '../../lib/vaultData';
import { matchesSmartQuery, parseSmartQuery } from '../../lib/smartSearch';
import type { ArchiveMode, VaultItem } from '../../types/vault';
import { playGlass, playTick, toggleSound } from '../../lib/sound';
import { useEdition } from '../motion/EditionProvider';
import { CategoryDock } from './CategoryDock';
import { TopPicksSpread } from './TopPicksSpread';
import { ObservatoryGrid, type ObservatoryView } from './ObservatoryGrid';
import { InspectorDrawer } from './InspectorDrawer';
import { CommandPalette } from './CommandPalette';
import { VaultTray } from './VaultTray';
import { QuickLookModal } from './QuickLookModal';
import { StackComposerModal } from './StackComposerModal';
import { ShortcutsModal } from './ShortcutsModal';
import { EditorialFooter } from '../layout/EditorialFooter';

interface ObservatoryWorkspaceProps {
  query: string;
  onQueryChange: (next: string) => void;
  paletteOpen: boolean;
  onSetPaletteOpen: (open: boolean) => void;
  inspectorItem: VaultItem | null;
  onSetInspectorItem: (item: VaultItem | null) => void;
  onItemsLoaded: (items: VaultItem[]) => void;
  onMetaChange: (meta: { total: number; curated: number; saved: number }) => void;
}

function downloadBlob(name: string, content: string, mime: string) {
  const url = URL.createObjectURL(new Blob([content], { type: mime }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  window.setTimeout(() => {
    URL.revokeObjectURL(url);
    a.remove();
  }, 200);
}

function readUrlParam(key: string): string {
  try {
    return new URLSearchParams(window.location.search).get(key) || '';
  } catch {
    return '';
  }
}

export function ObservatoryWorkspace({
  query,
  onQueryChange,
  paletteOpen,
  onSetPaletteOpen,
  inspectorItem,
  onSetInspectorItem,
  onItemsLoaded,
  onMetaChange,
}: ObservatoryWorkspaceProps) {
  const { toggleEdition } = useEdition();
  const [items, setItems] = useState<VaultItem[]>([]);
  const [simpleSets, setSimpleSets] = useState<Map<string, Set<string>>>(() => new Map());
  const [loading, setLoading] = useState(true);

  const [mode, setMode] = useState<ArchiveMode>(() =>
    readUrlParam('mode') === 'full' ? 'full' : 'simple'
  );
  const [view, setView] = useState<ObservatoryView>(() => {
    const v = readUrlParam('view');
    if (v === 'spread' || v === 'atlas') return v;
    return 'ledger';
  });
  const [activeTopic, setActiveTopic] = useState<string>(() => readUrlParam('category') || 'all');
  const [activeTag, setActiveTag] = useState<string>(() => readUrlParam('tag') || '');
  const [sfwOnly, setSfwOnly] = useState<boolean>(true);
  const [savedUrls, setSavedUrls] = useState<string[]>(() => readSavedUrls());
  const [toastMsg, setToastMsg] = useState('');

  // Superpowers state
  const hoveredItemRef = useRef<VaultItem | null>(null);
  const [quickLookItem, setQuickLookItem] = useState<VaultItem | null>(null);
  const [stackOpen, setStackOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);

  // Shared stack URL (?stack=id1,id2&title=...)
  const [sharedStackIds, setSharedStackIds] = useState<string[]>(() => {
    const raw = readUrlParam('stack');
    return raw ? raw.split(',').map((s) => s.trim()).filter(Boolean) : [];
  });
  const sharedStackTitle = useMemo(() => readUrlParam('title') || 'Shared Cosmic Vault Stack', []);
  const sharedStackAuthor = useMemo(() => readUrlParam('author') || '', []);

  const deferredQuery = useDeferredValue(query);

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
    window.setTimeout(() => setToastMsg((prev) => (prev === msg ? '' : prev)), 2400);
  }, []);

  useEffect(() => {
    let alive = true;
    loadVaultDataset()
      .then((res) => {
        if (!alive) return;
        setItems(res.items);
        setSimpleSets(res.simpleSets);
        onItemsLoaded(res.items);
        setLoading(false);
      })
      .catch(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [onItemsLoaded]);

  useEffect(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      const sync = (k: string, v: string, def: string) => {
        if (!v || v === def) params.delete(k);
        else params.set(k, v);
      };
      sync('q', query.trim(), '');
      sync('category', activeTopic, 'all');
      sync('tag', activeTag, '');
      sync('mode', mode, 'simple');
      sync('view', view, 'ledger');
      if (sharedStackIds.length === 0) {
        params.delete('stack');
        params.delete('title');
        params.delete('author');
      }
      const next = params.toString();
      window.history.replaceState(null, '', next ? `?${next}` : window.location.pathname);
    } catch {
      // Safe fallback
    }
  }, [query, activeTopic, activeTag, mode, view, sharedStackIds]);

  useEffect(() => {
    const id = window.requestAnimationFrame(() => ScrollTrigger.refresh());
    return () => window.cancelAnimationFrame(id);
  }, [mode, view, activeTopic, sfwOnly]);

  // Global keyboard shortcuts: Cmd+K, /, Space (Quick-Look), V (cycle views), M (sound), T (theme), ? (cheatsheet)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName || '';
      const typing = tag === 'INPUT' || tag === 'TEXTAREA' || (e.target as HTMLElement | null)?.isContentEditable;
      const modalOpen = Boolean(paletteOpen || quickLookItem || stackOpen || shortcutsOpen || inspectorItem);

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        playGlass();
        onSetPaletteOpen(!paletteOpen);
        return;
      }
      if (typing) return;

      if (e.key === '/') {
        e.preventDefault();
        playGlass();
        onSetPaletteOpen(true);
      } else if (e.key === '?') {
        e.preventDefault();
        playTick();
        setShortcutsOpen((prev) => !prev);
      } else if (e.key === ' ' && !modalOpen && hoveredItemRef.current) {
        e.preventDefault();
        playGlass();
        setQuickLookItem(hoveredItemRef.current);
      } else if (!e.metaKey && !e.ctrlKey && e.key.toLowerCase() === 'v' && !modalOpen) {
        playTick();
        setView((prev) => (prev === 'ledger' ? 'spread' : prev === 'spread' ? 'atlas' : 'ledger'));
      } else if (!e.metaKey && !e.ctrlKey && e.key.toLowerCase() === 'm') {
        const nextOn = toggleSound();
        showToast(nextOn ? 'Sound ON' : 'Sound OFF');
      } else if (!e.metaKey && !e.ctrlKey && e.key.toLowerCase() === 't' && !modalOpen) {
        playTick();
        toggleEdition();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [paletteOpen, onSetPaletteOpen, quickLookItem, stackOpen, shortcutsOpen, inspectorItem, toggleEdition, showToast]);

  const savedSet = useMemo(() => new Set(savedUrls), [savedUrls]);

  const toggleSave = useCallback(
    (url: string) => {
      setSavedUrls((prev) => {
        const exists = prev.includes(url);
        const next = exists ? prev.filter((u) => u !== url) : [...prev, url];
        writeSavedUrls(next);
        showToast(exists ? 'Removed from stash' : 'Stashed in vault');
        return next;
      });
    },
    [showToast]
  );

  const clearSaved = useCallback(() => {
    setSavedUrls([]);
    writeSavedUrls([]);
    showToast('Cleared stash');
  }, [showToast]);

  const handleCopy = useCallback(
    (item: VaultItem) => {
      navigator.clipboard?.writeText(item.url).catch(() => {});
      showToast(`Copied ${item.domain}`);
    },
    [showToast]
  );

  const visibleTopicIds = useMemo(() => new Set(TOPICS.map((t) => t.id)), []);

  const browsableItems = useMemo(
    () => items.filter((it) => visibleTopicIds.has(it.topic)),
    [items, visibleTopicIds]
  );

  const sfwPool = useMemo(
    () => (sfwOnly ? browsableItems.filter((it) => !it.nsfw) : browsableItems),
    [browsableItems, sfwOnly]
  );

  const modePool = useMemo(() => {
    if (mode === 'full') return sfwPool;
    return sfwPool.filter((it) => simpleSets.get(it.topic)?.has(it.id));
  }, [sfwPool, mode, simpleSets]);

  const sharedStackItems = useMemo(() => {
    if (!sharedStackIds.length || !items.length) return [];
    const byId = new Map(items.map((it) => [it.id, it]));
    return sharedStackIds.map((id) => byId.get(id)).filter((it): it is VaultItem => Boolean(it));
  }, [sharedStackIds, items]);

  const curatedTotal = useMemo(() => {
    let total = 0;
    for (const [tid, set] of simpleSets.entries()) {
      if (sfwOnly && tid === 'adult') continue;
      total += set.size;
    }
    return total || 547;
  }, [simpleSets, sfwOnly]);

  const topicCounts = useMemo(() => {
    const map: Record<string, number> = { all: modePool.length };
    for (const it of modePool) {
      map[it.topic] = (map[it.topic] || 0) + 1;
    }
    return map;
  }, [modePool]);

  // Dynamic document.title sync (placed after sfwPool so counts match exactly)
  useEffect(() => {
    const q = deferredQuery.trim();
    if (q) {
      document.title = `Search: "${q}" — CosmicVault`;
    } else if (activeTopic !== 'all') {
      const label = TOPICS.find((t) => t.id === activeTopic)?.shortLabel || activeTopic;
      document.title = `${label} — CosmicVault`;
    } else {
      document.title = `CosmicVault — ${sfwPool.length ? `${sfwPool.length.toLocaleString()} ` : ''}Curated Web Tools`;
    }
  }, [deferredQuery, activeTopic, sfwPool.length]);

  useEffect(() => {
    onMetaChange({
      total: sfwPool.length || 16837,
      curated: curatedTotal,
      saved: savedUrls.length,
    });
  }, [sfwPool.length, curatedTotal, savedUrls.length, onMetaChange]);

  const filteredItems = useMemo(() => {
    const parsed = parseSmartQuery(deferredQuery);
    const tagLower = activeTag.toLowerCase();
    const list = modePool.filter((it) => {
      if (activeTopic !== 'all' && it.topic !== activeTopic) return false;
      if (tagLower) {
        const match =
          it.features.some((f) => f.toLowerCase() === tagLower) ||
          it.tags.some((t) => t.toLowerCase() === tagLower);
        if (!match) return false;
      }
      if (!matchesSmartQuery(it, parsed)) return false;
      return true;
    });
    if (mode === 'simple') {
      return [...list].sort((a, b) => scoreItemRank(b) - scoreItemRank(a) || a.simpleOrder - b.simpleOrder);
    }
    return list;
  }, [modePool, activeTopic, activeTag, deferredQuery, mode]);

  const { topPicks, mainItems } = useMemo(() => {
    const showSpread = view !== 'atlas' && !deferredQuery.trim() && !activeTag && filteredItems.length >= 6;
    if (!showSpread) return { topPicks: [], mainItems: filteredItems };
    const picks = [...filteredItems]
      .sort((a, b) => scoreItemRank(b) - scoreItemRank(a))
      .slice(0, 3);
    const pickUrls = new Set(picks.map((p) => p.url));
    return {
      topPicks: picks,
      mainItems: filteredItems.filter((it) => !pickUrls.has(it.url)),
    };
  }, [filteredItems, deferredQuery, activeTag, view]);

  const relatedItems = useMemo(() => {
    if (!inspectorItem) return [];
    return modePool
      .filter((it) => it.url !== inspectorItem.url && it.topic === inspectorItem.topic)
      .sort((a, b) => {
        const sa = a.sub === inspectorItem.sub ? 1 : 0;
        const sb = b.sub === inspectorItem.sub ? 1 : 0;
        if (sa !== sb) return sb - sa;
        return scoreItemRank(b) - scoreItemRank(a);
      })
      .slice(0, 5);
  }, [inspectorItem, modePool]);

  const savedItems = useMemo(() => {
    const byUrl = new Map(items.map((it) => [it.url, it]));
    return savedUrls.map(
      (u) =>
        byUrl.get(u) ||
        ({
          id: u,
          name: u,
          url: u,
          domain: u,
          topic: 'saved',
          topicLabel: 'Saved',
          sub: 'Bookmark',
          origSection: 'Saved',
          description: '',
          tags: [],
          features: [],
          featured: false,
          editorsPick: false,
          topPick: false,
          recommended: false,
          superstar: false,
          nsfw: false,
          source: 'curated',
          simpleOrder: 0,
          searchIdx: u.toLowerCase(),
        } as VaultItem)
    );
  }, [items, savedUrls]);

  const handleRandom = useCallback(() => {
    const pool = filteredItems.length ? filteredItems : modePool;
    if (!pool.length) return;
    playGlass();
    setQuickLookItem(pool[Math.floor(Math.random() * pool.length)]);
  }, [filteredItems, modePool]);

  const handleStashAllShared = () => {
    const urls = new Set(savedUrls);
    sharedStackItems.forEach((it) => urls.add(it.url));
    const next = Array.from(urls);
    setSavedUrls(next);
    writeSavedUrls(next);
    playGlass();
    showToast(`Stashed ${sharedStackItems.length} stack tools`);
  };

  const handleExportJson = useCallback(() => {
    downloadBlob('cosmic-vault-bookmarks.json', JSON.stringify(savedItems, null, 2), 'application/json');
    showToast('Exported JSON');
  }, [savedItems, showToast]);

  const handleExportMd = useCallback(() => {
    const md =
      '# Cosmic Vault — Stashed Index\n\n' +
      savedItems.map((b) => `- [${b.name}](${b.url})`).join('\n') +
      '\n';
    downloadBlob('cosmic-vault-bookmarks.md', md, 'text/markdown');
    showToast('Exported Markdown');
  }, [savedItems, showToast]);

  const handleExportHtml = useCallback(() => {
    const body = savedItems
      .map((b) => `    <DT><A HREF="${b.url.replace(/"/g, '&quot;')}">${b.name.replace(/</g, '&lt;')}</A>`)
      .join('\n');
    const html = `<!DOCTYPE NETSCAPE-Bookmark-file-1>\n<META HTTP-EQUIV="Content-Type" CONTENT="text/html; charset=UTF-8">\n<TITLE>Cosmic Vault Bookmarks</TITLE>\n<H1>Cosmic Vault</H1>\n<DL><p>\n${body}\n</DL><p>\n`;
    downloadBlob('cosmic-vault-bookmarks.html', html, 'text/html');
    showToast('Exported HTML bookmarks');
  }, [savedItems, showToast]);

  return (
    <section id="cv-vault" className="cv-obs-workspace" aria-label="Cosmic Vault Index">
      {sharedStackItems.length > 0 && (
        <div className="cv-obs-container" style={{ marginBottom: 18 }}>
          <div className="cv-shared-stack-banner">
            <div>
              <span className="cv-pick-kicker">
                SHARED STACK {sharedStackAuthor ? `· BY ${sharedStackAuthor.toUpperCase()}` : ''}
              </span>
              <h3>{sharedStackTitle}</h3>
              <p>{sharedStackItems.map((it) => it.name).join(' · ')}</p>
            </div>
            <div className="cv-shared-stack-actions">
              <button type="button" className="cv-visit-pill" onClick={handleStashAllShared}>
                Stash All ({sharedStackItems.length})
              </button>
              <button
                type="button"
                className="cv-chip-ctrl"
                onClick={() => setSharedStackIds([])}
                aria-label="Dismiss shared stack banner"
              >
                <X size={13} strokeWidth={1.8} />
              </button>
            </div>
          </div>
        </div>
      )}

      <div className="cv-obs-container">
        <CategoryDock
          topics={TOPICS}
          activeTopic={activeTopic}
          counts={topicCounts}
          onSelectTopic={(tid) => {
            setActiveTopic(tid);
            setActiveTag('');
          }}
          sfwOnly={sfwOnly}
          onToggleSfw={() => {
            setSfwOnly((prev) => {
              const next = !prev;
              if (next && activeTopic === 'adult') setActiveTopic('all');
              return next;
            });
          }}
          mode={mode}
          onModeChange={setMode}
          view={view}
          onViewChange={setView}
          totalCount={sfwPool.length}
          visibleCount={filteredItems.length}
          activeTag={activeTag}
          onClearTag={() => setActiveTag('')}
          onRandom={handleRandom}
        />
      </div>

      {topPicks.length > 0 && (
        <TopPicksSpread
          items={topPicks}
          savedSet={savedSet}
          onToggleSave={toggleSave}
          onInspect={setQuickLookItem}
          onSelectTag={(tag) => {
            setActiveTag(tag);
            showToast(`Filtered by ${tag}`);
          }}
        />
      )}

      <div className="cv-obs-container">
        <ObservatoryGrid
          items={mainItems}
          allPoolItems={sfwPool}
          topics={TOPICS}
          activeTopic={activeTopic}
          onSelectTopic={(tid) => {
            setActiveTopic(tid);
            setActiveTag('');
          }}
          sfwOnly={sfwOnly}
          indexOffset={topPicks.length}
          view={view}
          isCuratedMode={mode === 'simple'}
          totalArchiveCount={sfwPool.length}
          savedSet={savedSet}
          onToggleSave={toggleSave}
          onInspect={onSetInspectorItem}
          onQuickLook={setQuickLookItem}
          onHoverItem={(it) => {
            hoveredItemRef.current = it;
          }}
          onSelectTag={(tag) => {
            setActiveTag(tag);
            showToast(`Filtered by ${tag}`);
          }}
          onCopy={handleCopy}
          loading={loading}
          onSearchFullArchive={() => {
            setMode('full');
            showToast('Switched to Full Archive');
          }}
          onSurpriseMe={handleRandom}
          onOpenInSpread={(topicId) => {
            setActiveTopic(topicId);
            setView('spread');
          }}
          onResetFilters={
            query || activeTag || activeTopic !== 'all'
              ? () => {
                  onQueryChange('');
                  setActiveTag('');
                  setActiveTopic('all');
                }
              : undefined
          }
        />
      </div>

      <QuickLookModal
        item={quickLookItem}
        list={filteredItems}
        saved={quickLookItem ? savedSet.has(quickLookItem.url) : false}
        onClose={() => setQuickLookItem(null)}
        onNavigate={setQuickLookItem}
        onToggleSave={toggleSave}
        onCopy={handleCopy}
        onExpandDrawer={onSetInspectorItem}
        onSelectTag={(tag) => {
          setActiveTag(tag);
          showToast(`Filtered by ${tag}`);
        }}
      />

      <InspectorDrawer
        item={inspectorItem}
        relatedItems={relatedItems}
        saved={inspectorItem ? savedSet.has(inspectorItem.url) : false}
        onClose={() => onSetInspectorItem(null)}
        onSelectItem={onSetInspectorItem}
        onToggleSave={toggleSave}
        onSelectTag={(tag) => {
          setActiveTag(tag);
          showToast(`Filtered by ${tag}`);
        }}
        onCopy={handleCopy}
      />

      <CommandPalette
        open={paletteOpen}
        items={sfwPool}
        onClose={() => onSetPaletteOpen(false)}
        onInspect={setQuickLookItem}
        onToggleMode={setMode}
        onToggleView={setView}
        onRandomIssue={handleRandom}
        onExportJson={handleExportJson}
        mode={mode}
        view={view}
      />

      <StackComposerModal
        open={stackOpen}
        initialItems={savedItems}
        onClose={() => setStackOpen(false)}
        onToast={showToast}
      />

      <ShortcutsModal
        open={shortcutsOpen}
        onClose={() => setShortcutsOpen(false)}
      />

      <VaultTray
        savedItems={savedItems}
        onRemove={toggleSave}
        onClear={clearSaved}
        onInspect={onSetInspectorItem}
        onOpenStackComposer={() => {
          playGlass();
          setStackOpen(true);
        }}
        onExportJson={handleExportJson}
        onExportMd={handleExportMd}
        onExportHtml={handleExportHtml}
      />

      {toastMsg && (
        <div className="cv-obs-toast" role="status" aria-live="polite">
          <span className="cv-seal-dot" aria-hidden="true" />
          <span>{toastMsg}</span>
        </div>
      )}

      <EditorialFooter
        totalCount={sfwPool.length}
        curatedCount={curatedTotal}
        onJumpTopic={(tid) => {
          setActiveTopic(tid);
          setActiveTag('');
        }}
      />
    </section>
  );
}
