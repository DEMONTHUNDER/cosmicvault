import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ArrowUpRight, Command, Search, X } from 'lucide-react';
import type { ArchiveMode, VaultItem } from '../../types/vault';
import type { ObservatoryView } from './ObservatoryGrid';
import { useSmoothScroll } from '../motion/SmoothScrollProvider';
import { useEdition } from '../motion/EditionProvider';
import { matchesSmartQuery, parseSmartQuery } from '../../lib/smartSearch';

interface CommandPaletteProps {
  open: boolean;
  items: VaultItem[];
  onClose: () => void;
  onInspect: (item: VaultItem) => void;
  onToggleMode: (next: ArchiveMode) => void;
  onToggleView: (next: ObservatoryView) => void;
  onRandomIssue: () => void;
  onExportJson: () => void;
  mode: ArchiveMode;
  view: ObservatoryView;
}

interface PaletteEntry {
  key: string;
  label: string;
  meta: string;
  kind: 'command' | 'item';
  run: (openDirect?: boolean) => void;
}

export function CommandPalette({
  open,
  items,
  onClose,
  onInspect,
  onToggleMode,
  onToggleView,
  onRandomIssue,
  onExportJson,
  mode,
  view,
}: CommandPaletteProps) {
  const { stopScroll, startScroll } = useSmoothScroll();
  const { edition, toggleEdition } = useEdition();
  const [query, setQuery] = useState('');
  const [activeIdx, setActiveIdx] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open) return;
    stopScroll();
    setQuery('');
    setActiveIdx(0);
    const id = window.setTimeout(() => inputRef.current?.focus(), 20);
    return () => {
      window.clearTimeout(id);
      startScroll();
    };
  }, [open, stopScroll, startScroll]);

  const entries = useMemo<PaletteEntry[]>(() => {
    const quickCommands: PaletteEntry[] = [
      {
        key: 'cmd-edition',
        label: `Switch to ${edition === 'paper' ? 'Night' : 'Paper'} Edition`,
        meta: 'EDITION',
        kind: 'command',
        run: () => {
          toggleEdition();
          onClose();
        },
      },
      {
        key: 'cmd-mode',
        label: mode === 'simple' ? 'Show Full Archive (20,400)' : 'Show Curated Top 50',
        meta: 'DEPTH',
        kind: 'command',
        run: () => {
          onToggleMode(mode === 'simple' ? 'full' : 'simple');
          onClose();
        },
      },
      {
        key: 'cmd-view',
        label: view === 'ledger' ? 'Switch to Spread Grid' : 'Switch to Editorial Ledger',
        meta: 'VIEW',
        kind: 'command',
        run: () => {
          onToggleView(view === 'ledger' ? 'spread' : 'ledger');
          onClose();
        },
      },
      {
        key: 'cmd-random',
        label: 'Open a Random Tool',
        meta: 'DISCOVER',
        kind: 'command',
        run: () => {
          onClose();
          onRandomIssue();
        },
      },
      {
        key: 'cmd-export',
        label: 'Export Stashed Vault (JSON)',
        meta: 'EXPORT',
        kind: 'command',
        run: () => {
          onExportJson();
          onClose();
        },
      },
    ];

    const raw = query.trim().toLowerCase();
    if (!raw) return quickCommands;
    if (raw.startsWith('>')) {
      const cmdQ = raw.slice(1).trim();
      return quickCommands.filter((c) => !cmdQ || c.label.toLowerCase().includes(cmdQ));
    }

    const parsed = parseSmartQuery(raw);
    const matches: PaletteEntry[] = [];
    for (let i = 0; i < items.length && matches.length < 36; i++) {
      const it = items[i];
      if (matchesSmartQuery(it, parsed)) {
        matches.push({
          key: it.id + it.url,
          label: it.name,
          meta: `${it.domain} · ${it.topicLabel}`,
          kind: 'item',
          run: (openDirect) => {
            onClose();
            if (openDirect) {
              window.open(it.url, '_blank', 'noopener,noreferrer');
            } else {
              onInspect(it);
            }
          },
        });
      }
    }
    return matches;
  }, [query, items, edition, mode, view, toggleEdition, onClose, onToggleMode, onToggleView, onRandomIssue, onExportJson, onInspect]);

  useEffect(() => {
    setActiveIdx(0);
  }, [query]);

  if (!open) return null;

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      onClose();
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIdx((i) => Math.min(i + 1, Math.max(entries.length - 1, 0)));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIdx((i) => Math.max(i - 1, 0));
    } else if (e.key === 'Enter' && entries[activeIdx]) {
      e.preventDefault();
      entries[activeIdx].run(e.metaKey || e.ctrlKey);
    }
  };

  return createPortal(
    <div className="cv-palette-backdrop" onClick={onClose} role="presentation">
      <div
        className="cv-palette-modal"
        onClick={(e) => e.stopPropagation()}
        onKeyDown={handleKeyDown}
        role="dialog"
        aria-modal="true"
        aria-label="Command palette"
        data-lenis-prevent
      >
        <div className="cv-palette-input-row">
          <Search size={16} strokeWidth={1.6} aria-hidden="true" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search or try cat:ai, tag:open-source, pick:true…"
          />
          <button type="button" className="cv-search-clear" onClick={onClose} aria-label="Close palette">
            <X size={15} strokeWidth={1.8} />
          </button>
        </div>

        {!query.trim() && (
          <div className="cv-palette-chips">
            {['tag:open-source', 'cat:ai', 'domain:github.com', 'pick:true'].map((tok) => (
              <button
                key={tok}
                type="button"
                className="cv-tag-pill"
                onClick={() => setQuery(tok)}
              >
                Try: {tok}
              </button>
            ))}
          </div>
        )}

        <div className="cv-palette-list">
          {entries.length === 0 ? (
            <div className="cv-palette-empty">No matches for “{query}”.</div>
          ) : (
            entries.map((entry, idx) => (
              <button
                key={entry.key}
                type="button"
                className={`cv-palette-row ${idx === activeIdx ? 'is-active' : ''}`}
                onMouseEnter={() => setActiveIdx(idx)}
                onClick={(e) => entry.run(e.metaKey || e.ctrlKey)}
              >
                <span className="cv-palette-row-left">
                  {entry.kind === 'command' && <Command size={13} strokeWidth={1.8} aria-hidden="true" />}
                  <span className="cv-palette-label">{entry.label}</span>
                </span>
                <span className="cv-palette-meta">
                  {entry.meta}
                  {entry.kind === 'item' && <ArrowUpRight size={12} strokeWidth={1.6} aria-hidden="true" />}
                </span>
              </button>
            ))
          )}
        </div>

        <div className="cv-palette-foot">
          <span>↑↓ Navigate</span>
          <span>↵ Inspect</span>
          <span>⌘↵ Launch</span>
          <span>ESC Close</span>
        </div>
      </div>
    </div>,
    document.body
  );
}
