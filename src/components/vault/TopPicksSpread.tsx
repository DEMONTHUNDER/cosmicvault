import type { VaultItem } from '../../types/vault';
import { getToolPigmentRgb } from '../../lib/toolPigment';
import { playGlass, playTick } from '../../lib/sound';
import { InkMark } from './InkMark';
import { SitePreview } from './SitePreview';

interface TopPicksSpreadProps {
  items: VaultItem[];
  savedSet: Set<string>;
  onToggleSave: (url: string) => void;
  onInspect: (item: VaultItem) => void;
  onSelectTag: (tag: string) => void;
}

export function TopPicksSpread({
  items,
  savedSet,
  onToggleSave,
  onInspect,
  onSelectTag,
}: TopPicksSpreadProps) {
  if (items.length === 0) return null;

  return (
    <section className="cv-picks-band" aria-label="Editor's Selections">
      <div className="cv-picks-inner">
        {items.map((item, idx) => {
          const isSaved = savedSet.has(item.url);
          const num = `0${idx + 1}`;
          const toolRgb = getToolPigmentRgb(item.domain || item.name);
          const visibleFeats = item.features.slice(0, 3);
          const extra = Math.max(0, item.features.length - 3);

          return (
            <article
              key={item.id + item.url}
              className="cv-pick-col"
              style={{ '--tool-rgb': toolRgb } as React.CSSProperties}
              onClick={(e) => {
                if ((e.target as HTMLElement).closest('button, a')) return;
                playGlass();
                if (e.metaKey || e.ctrlKey) {
                  window.open(item.url, '_blank', 'noopener,noreferrer');
                  return;
                }
                onInspect(item);
              }}
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter') onInspect(item);
              }}
            >
              <div className="cv-pick-sheen" aria-hidden="true" />

              <div className="cv-pick-top">
                <span className="cv-pick-num tabular-nums">{num}</span>
                <span className="cv-pick-kicker">EDITOR'S SELECTION</span>
              </div>

              <SitePreview
                url={item.url}
                name={item.name}
                domain={item.domain}
                rgb={toolRgb}
                className="cv-pick-preview"
              />

              <div className="cv-pick-head">
                <div className="cv-icon-halo">
                  <InkMark name={item.name} domain={item.domain} />
                </div>
                <div style={{ minWidth: 0 }}>
                  <h3 className="cv-pick-title">{item.name}</h3>
                  <span className="cv-pick-domain">{item.domain}</span>
                </div>
              </div>

              <p className="cv-pick-desc">{item.description}</p>

              <div className="cv-pill-row">
                {visibleFeats.map((feat) => (
                  <button
                    key={feat}
                    type="button"
                    className="cv-tag-pill"
                    onClick={(e) => {
                      e.stopPropagation();
                      playTick();
                      onSelectTag(feat);
                    }}
                  >
                    {feat}
                  </button>
                ))}
                {extra > 0 && <span className="cv-more-count">+{extra}</span>}
              </div>

              <div className="cv-pick-links">
                <a
                  href={item.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="cv-visit-pill"
                  onClick={(e) => e.stopPropagation()}
                >
                  Visit ↗
                </a>
                <button
                  type="button"
                  className="cv-quiet-action"
                  onClick={(e) => {
                    e.stopPropagation();
                    playGlass();
                    onInspect(item);
                  }}
                >
                  Quick Look
                </button>
                <button
                  type="button"
                  className={`cv-quiet-action ${isSaved ? 'is-saved' : ''}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    playGlass();
                    onToggleSave(item.url);
                  }}
                >
                  {isSaved ? 'Stashed ✓' : 'Stash'}
                </button>
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}
