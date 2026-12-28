import { useEffect, useMemo, useRef, useState } from 'react';
import { useVirtualizer } from '@tanstack/react-virtual';
import type { VaultItem } from '../../types/vault';
import { getToolPigmentRgb } from '../../lib/toolPigment';
import { playGlass, playTick } from '../../lib/sound';
import { InkMark } from './InkMark';
import { CursorPreview } from './CursorPreview';
import { SpatialAtlas } from './SpatialAtlas';
import type { TopicDef } from '../../types/vault';

export type ObservatoryView = 'ledger' | 'spread' | 'atlas';

interface ObservatoryGridProps {
  items: VaultItem[];
  allPoolItems: VaultItem[];
  topics: TopicDef[];
  activeTopic: string;
  onSelectTopic: (topicId: string) => void;
  sfwOnly: boolean;
  indexOffset: number;
  view: ObservatoryView;
  isCuratedMode?: boolean;
  totalArchiveCount?: number;
  savedSet: Set<string>;
  onToggleSave: (url: string) => void;
  onInspect: (item: VaultItem) => void;
  onQuickLook: (item: VaultItem) => void;
  onHoverItem?: (item: VaultItem | null) => void;
  onSelectTag: (tag: string) => void;
  onCopy: (item: VaultItem) => void;
  loading: boolean;
  onResetFilters?: () => void;
  onSearchFullArchive?: () => void;
  onSurpriseMe?: () => void;
  onOpenInSpread?: (topicId: string) => void;
}

function getSpreadCols(width: number): number {
  if (width >= 1260) return 4;
  if (width >= 880) return 3;
  if (width >= 580) return 2;
  return 1;
}

export function ObservatoryGrid({
  items,
  allPoolItems,
  topics,
  activeTopic,
  onSelectTopic,
  sfwOnly,
  indexOffset,
  view,
  isCuratedMode = false,
  totalArchiveCount = 20400,
  savedSet,
  onToggleSave,
  onInspect,
  onQuickLook,
  onHoverItem,
  onSelectTag,
  onCopy,
  loading,
  onResetFilters,
  onSearchFullArchive,
  onSurpriseMe,
  onOpenInSpread,
}: ObservatoryGridProps) {
  const scrollParentRef = useRef<HTMLDivElement | null>(null);
  const [cols, setCols] = useState(() => getSpreadCols(window.innerWidth));
  const [hoveredUrl, setHoveredUrl] = useState<string | null>(null);
  const [previewItem, setPreviewItem] = useState<VaultItem | null>(null);

  useEffect(() => {
    const update = () => {
      const w = scrollParentRef.current?.clientWidth || window.innerWidth;
      setCols(getSpreadCols(w));
    };
    update();
    window.addEventListener('resize', update, { passive: true });
    return () => window.removeEventListener('resize', update);
  }, []);

  // Single throttled rAF pointer listener for specular grid lighting
  useEffect(() => {
    const el = scrollParentRef.current;
    if (!el || view !== 'spread') return;
    let raf = 0;
    let lx = 0;
    let ly = 0;

    const onMove = (e: PointerEvent) => {
      lx = e.clientX;
      ly = e.clientY;
      if (raf) return;
      raf = requestAnimationFrame(() => {
        raf = 0;
        const rect = el.getBoundingClientRect();
        el.style.setProperty('--mx', `${lx - rect.left}px`);
        el.style.setProperty('--my', `${ly - rect.top}px`);
        el.classList.add('has-specular');
      });
    };

    const onLeave = () => {
      el.classList.remove('has-specular');
    };

    el.addEventListener('pointermove', onMove, { passive: true });
    el.addEventListener('pointerleave', onLeave, { passive: true });
    return () => {
      el.removeEventListener('pointermove', onMove);
      el.removeEventListener('pointerleave', onLeave);
      if (raf) cancelAnimationFrame(raf);
    };
  }, [view]);

  useEffect(() => {
    if (view !== 'ledger') {
      setHoveredUrl(null);
      setPreviewItem(null);
      return;
    }
    const clearHover = () => {
      setHoveredUrl(null);
      setPreviewItem(null);
    };
    const scroller = scrollParentRef.current;
    window.addEventListener('scroll', clearHover, { passive: true });
    scroller?.addEventListener('scroll', clearHover, { passive: true });
    return () => {
      window.removeEventListener('scroll', clearHover);
      scroller?.removeEventListener('scroll', clearHover);
    };
  }, [view]);

  const rows = useMemo(() => {
    if (view === 'ledger') return items.map((it) => [it]);
    const grouped: VaultItem[][] = [];
    for (let i = 0; i < items.length; i += cols) {
      grouped.push(items.slice(i, i + cols));
    }
    return grouped;
  }, [items, view, cols]);

  const rowVirtualizer = useVirtualizer({
    count: view === 'atlas' ? 0 : rows.length,
    getScrollElement: () => scrollParentRef.current,
    estimateSize: () => (view === 'ledger' ? 62 : 194),
    overscan: 6,
  });

  if (view === 'atlas') {
    return (
      <SpatialAtlas
        topics={topics}
        items={allPoolItems}
        sfwOnly={sfwOnly}
        activeTopic={activeTopic}
        onSelectTopic={onSelectTopic}
        onQuickLook={onQuickLook}
        onOpenInSpread={(topicId) => onOpenInSpread?.(topicId)}
      />
    );
  }

  if (loading && items.length === 0) {
    return (
      <div className="cv-skeleton-wrap" aria-label="Loading archive" role="status">
        {Array.from({ length: 6 }, (_, i) => (
          <div key={i} className="cv-skeleton-row">
            <span className="cv-skel-bar cv-skel-num" />
            <span className="cv-skel-circle" />
            <span className="cv-skel-bar cv-skel-title" />
            <span className="cv-skel-bar cv-skel-sub" />
          </div>
        ))}
      </div>
    );
  }

  if (items.length === 0) {
    return (
      <div className="cv-obs-empty">
        <h3>Nothing found</h3>
        <p>Try widening your search, switching to the full archive, or exploring a random pick.</p>
        <div className="cv-empty-actions">
          {onResetFilters && (
            <button type="button" className="cv-visit-pill" onClick={onResetFilters}>
              Reset Filters
            </button>
          )}
          {isCuratedMode && onSearchFullArchive && (
            <button type="button" className="cv-chip-ctrl" onClick={onSearchFullArchive}>
              Search Full Archive ({totalArchiveCount.toLocaleString()})
            </button>
          )}
          {onSurpriseMe && (
            <button type="button" className="cv-chip-ctrl" onClick={onSurpriseMe}>
              Surprise Me
            </button>
          )}
        </div>
      </div>
    );
  }

  return (
    <>
      <div
        ref={scrollParentRef}
        className={`cv-obs-virtual-viewport ${view === 'ledger' ? 'cv-ledger-list' : 'cv-spread-stage'} ${
          hoveredUrl ? 'has-hover' : ''
        }`}
        data-lenis-prevent
        onPointerLeave={() => {
          setHoveredUrl(null);
          setPreviewItem(null);
        }}
        aria-label={view === 'ledger' ? 'Editorial Ledger' : 'Spread Grid'}
      >
        <div
          style={{
            height: `${rowVirtualizer.getTotalSize()}px`,
            width: '100%',
            position: 'relative',
          }}
        >
          {rowVirtualizer.getVirtualItems().map((virtualRow) => {
            const rowItems = rows[virtualRow.index];
            if (!rowItems) return null;

            return (
              <div
                key={virtualRow.key}
                data-index={virtualRow.index}
                ref={rowVirtualizer.measureElement}
                style={{
                  position: 'absolute',
                  top: 0,
                  left: 0,
                  width: '100%',
                  transform: `translateY(${virtualRow.start}px)`,
                }}
              >
                {view === 'ledger' ? (
                  (() => {
                    const item = rowItems[0];
                    const num = String(indexOffset + virtualRow.index + 1).padStart(3, '0');
                    const isSaved = savedSet.has(item.url);
                    const isHovered = hoveredUrl === item.url;
                    const toolRgb = getToolPigmentRgb(item.domain || item.name);
                    const visibleFeats = item.features.slice(0, 3);
                    const extra = Math.max(0, item.features.length - 3);
                    return (
                      <div
                        className={`cv-ledger-row ${isHovered ? 'is-hovered' : ''}`}
                        style={{ '--tool-rgb': toolRgb } as React.CSSProperties}
                        onPointerEnter={() => {
                          setHoveredUrl(item.url);
                          setPreviewItem(item);
                          onHoverItem?.(item);
                        }}
                        onFocus={() => onHoverItem?.(item)}
                        onClick={(e) => {
                          if ((e.target as HTMLElement).closest('button, a')) return;
                          playGlass();
                          if (e.metaKey || e.ctrlKey) {
                            window.open(item.url, '_blank', 'noopener,noreferrer');
                            return;
                          }
                          onInspect(item);
                        }}
                        role="row"
                        tabIndex={0}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            onInspect(item);
                          }
                        }}
                      >
                        <span className="cv-ledger-idx tabular-nums">{num}</span>

                        <div className="cv-ledger-identity">
                          <div className="cv-icon-halo">
                            <InkMark name={item.name} domain={item.domain} />
                          </div>
                          <div className="cv-ledger-titles">
                            <span className="cv-ledger-name">{item.name}</span>
                            <span className="cv-ledger-domain">{item.domain}</span>
                          </div>
                        </div>

                        <span className="cv-ledger-cat">
                          {activeTopic !== 'all' ? item.sub : `${item.topicLabel} · ${item.sub}`}
                        </span>

                        <div className="cv-pill-row cv-ledger-features">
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

                        <div className="cv-ledger-actions">
                          <a
                            href={item.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="cv-quiet-action cv-hit-btn"
                            onClick={(e) => e.stopPropagation()}
                            aria-label={`Visit ${item.name}`}
                            title="Visit site"
                          >
                            ↗
                          </a>
                          <button
                            type="button"
                            className={`cv-quiet-action cv-hit-btn ${isSaved ? 'is-saved' : ''}`}
                            onClick={(e) => {
                              e.stopPropagation();
                              playGlass();
                              onToggleSave(item.url);
                            }}
                            aria-label={isSaved ? `Remove ${item.name} from stash` : `Stash ${item.name}`}
                            title={isSaved ? 'Remove from stash' : 'Stash'}
                          >
                            {isSaved ? '✓' : '+'}
                          </button>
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
                        </div>
                      </div>
                    );
                  })()
                ) : (
                  <div
                    className="cv-spread-row"
                    style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}
                  >
                    {rowItems.map((item) => {
                      const isSaved = savedSet.has(item.url);
                      const toolRgb = getToolPigmentRgb(item.domain || item.name);
                      const visibleFeats = item.features.slice(0, 3);
                      const extraCount = Math.max(0, item.features.length - 3);
                      return (
                        <article
                          key={item.id + item.url}
                          className="cv-spread-cell"
                          style={{ '--tool-rgb': toolRgb } as React.CSSProperties}
                          onPointerEnter={() => onHoverItem?.(item)}
                          onFocus={() => onHoverItem?.(item)}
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
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              onInspect(item);
                            }
                          }}
                        >
                          <div className="cv-cell-pigment" aria-hidden="true" />

                          <div className="cv-spread-head">
                            <div className="cv-icon-halo">
                              <InkMark name={item.name} domain={item.domain} />
                            </div>
                            <div style={{ minWidth: 0 }}>
                              <h3 className="cv-spread-name">{item.name}</h3>
                              <span className="cv-spread-domain">{item.domain}</span>
                            </div>
                          </div>

                          <p className="cv-spread-desc">{item.description}</p>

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
                            {extraCount > 0 && <span className="cv-more-count">+{extraCount}</span>}
                          </div>

                          <div className="cv-spread-microbar">
                            <a
                              href={item.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="cv-visit-pill cv-visit-pill--sm"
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
                                onQuickLook(item);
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
                              {isSaved ? '✓' : '+'}
                            </button>
                            <button
                              type="button"
                              className="cv-quiet-action"
                              onClick={(e) => {
                                e.stopPropagation();
                                playTick();
                                onCopy(item);
                              }}
                            >
                              Copy
                            </button>
                          </div>
                        </article>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {view === 'ledger' && <CursorPreview item={previewItem} />}
    </>
  );
}
