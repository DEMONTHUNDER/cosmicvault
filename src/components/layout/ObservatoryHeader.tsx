import { useEffect, useState } from 'react';
import { Search, Volume2, VolumeX, X } from 'lucide-react';
import { useEdition } from '../motion/EditionProvider';
import { isSoundEnabled, playTick, subscribeSound, toggleSound } from '../../lib/sound';

interface ObservatoryHeaderProps {
  totalLabel: string;
  savedCount: number;
  query: string;
  onQueryChange: (next: string) => void;
  searchDocked: boolean;
  onOpenPalette: () => void;
  onJumpToSaved: () => void;
}

export function ObservatoryHeader({
  totalLabel,
  savedCount,
  query,
  onQueryChange,
  searchDocked,
  onOpenPalette,
  onJumpToSaved,
}: ObservatoryHeaderProps) {
  const { edition, toggleEdition } = useEdition();
  const [soundOn, setSoundOn] = useState(() => isSoundEnabled());

  useEffect(() => subscribeSound(setSoundOn), []);

  return (
    <header className="cv-obs-header" role="banner">
      <div className="cv-obs-header-inner">
        <a href="#top" className="cv-obs-brand" aria-label="Cosmic Vault home">
          <span className="cv-obs-brand-sans">Cosmic</span>
          <span className="cv-obs-brand-serif">Vault</span>
          <span className="cv-obs-brand-count tabular-nums">
            <span className="cv-seal-dot" aria-hidden="true" />
            {totalLabel}
          </span>
        </a>

        <div className="cv-obs-header-center">
          <label className={`cv-header-float-search ${searchDocked ? 'is-docked' : ''}`}>
            <Search size={13} strokeWidth={1.8} aria-hidden="true" />
            <input
              type="search"
              value={query}
              onChange={(e) => onQueryChange(e.target.value)}
              placeholder="Search the index…"
              aria-label="Search the index"
              tabIndex={searchDocked ? 0 : -1}
            />
            {query && (
              <button
                type="button"
                className="cv-search-clear"
                onClick={() => onQueryChange('')}
                aria-label="Clear search"
              >
                <X size={12} strokeWidth={2} />
              </button>
            )}
          </label>
        </div>

        <nav className="cv-obs-nav" aria-label="Primary actions">
          <button
            type="button"
            className={`cv-ghost-link ${soundOn ? 'is-sound-on' : ''}`}
            onClick={() => toggleSound()}
            aria-label={soundOn ? 'Mute UI sounds' : 'Enable subtle UI sounds'}
            title={soundOn ? 'Sound ON (click to mute)' : 'Sound OFF (click to enable subtle tactile audio)'}
          >
            {soundOn ? <Volume2 size={14} strokeWidth={1.8} /> : <VolumeX size={14} strokeWidth={1.8} />}
          </button>

          <button
            type="button"
            className="cv-ghost-link"
            onClick={(e) => {
              playTick();
              toggleEdition(e);
            }}
            aria-label={`Switch to ${edition === 'paper' ? 'Night' : 'Paper'} edition`}
          >
            {edition === 'paper' ? 'Night' : 'Paper'}
          </button>

          <button
            type="button"
            className="cv-ghost-link tabular-nums"
            onClick={() => {
              playTick();
              const opener = (window as unknown as { __cvOpenTray?: () => void }).__cvOpenTray;
              if (savedCount > 0 && opener) opener();
              else onJumpToSaved();
            }}
            aria-label={`Open stash (${savedCount} saved)`}
          >
            Stash ({savedCount})
          </button>

          <button
            type="button"
            className="cv-ghost-link cv-ghost-mono"
            onClick={onOpenPalette}
            aria-label="Open command palette"
          >
            ⌘K
          </button>
        </nav>
      </div>
    </header>
  );
}
