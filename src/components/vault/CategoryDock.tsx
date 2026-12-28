import { useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import type { ArchiveMode, TopicDef } from '../../types/vault';
import type { ObservatoryView } from './ObservatoryGrid';
import { playTick } from '../../lib/sound';

interface CategoryDockProps {
  topics: TopicDef[];
  activeTopic: string;
  counts: Record<string, number>;
  onSelectTopic: (topicId: string) => void;
  sfwOnly: boolean;
  onToggleSfw: () => void;
  mode: ArchiveMode;
  onModeChange: (next: ArchiveMode) => void;
  view: ObservatoryView;
  onViewChange: (next: ObservatoryView) => void;
  totalCount: number;
  visibleCount: number;
  activeTag: string;
  onClearTag: () => void;
  onRandom: () => void;
}

export function CategoryDock({
  topics,
  activeTopic,
  counts,
  onSelectTopic,
  sfwOnly,
  onToggleSfw,
  mode,
  onModeChange,
  view,
  onViewChange,
  totalCount,
  visibleCount,
  activeTag,
  onClearTag,
  onRandom,
}: CategoryDockProps) {
  const railRef = useRef<HTMLDivElement | null>(null);
  const [pill, setPill] = useState({ left: 0, width: 0, ready: false });
  const visibleTopics = sfwOnly ? topics.filter((t) => !t.nsfw) : topics;

  useEffect(() => {
    const updatePill = () => {
      const rail = railRef.current;
      if (!rail) return;
      const el = rail.querySelector<HTMLButtonElement>(`[data-dock-topic="${activeTopic}"]`);
      if (el) {
        setPill({ left: el.offsetLeft, width: el.offsetWidth, ready: true });
      }
    };
    updatePill();
    window.addEventListener('resize', updatePill, { passive: true });
    return () => window.removeEventListener('resize', updatePill);
  }, [activeTopic, visibleTopics.length, counts]);

  return (
    <div className="cv-dock-section">
      {/* Unified Floating Liquid Glass Category Rail */}
      <div className="cv-dock-rail-wrap">
        <div ref={railRef} className="cv-dock-rail" role="tablist" aria-label="Vault categories">
          {pill.ready && (
            <span
              className="cv-dock-pill"
              style={{
                width: `${pill.width}px`,
                transform: `translateX(${pill.left}px)`,
              }}
              aria-hidden="true"
            />
          )}
          {visibleTopics.map((topic) => {
            const isActive = activeTopic === topic.id;
            const count = counts[topic.id] ?? 0;
            return (
              <button
                key={topic.id}
                type="button"
                role="tab"
                data-dock-topic={topic.id}
                aria-selected={isActive}
                className={`cv-dock-tab ${isActive ? 'is-active' : ''}`}
                onClick={() => {
                  playTick();
                  onSelectTopic(topic.id);
                }}
              >
                <span>{topic.shortLabel}</span>
                <span className="cv-dock-count tabular-nums">
                  {counts.all > 0 ? count.toLocaleString() : '—'}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Integrated Sub-Toolbar */}
      <div className="cv-dock-toolbar">
        <div className="cv-dock-group">
          <div className="cv-seg-group" role="group" aria-label="Archive depth">
            <button
              type="button"
              className={`cv-seg-btn ${mode === 'simple' ? 'is-active' : ''}`}
              onClick={() => {
                playTick();
                onModeChange('simple');
              }}
            >
              Curated (Top 50)
            </button>
            <button
              type="button"
              className={`cv-seg-btn tabular-nums ${mode === 'full' ? 'is-active' : ''}`}
              onClick={() => {
                playTick();
                onModeChange('full');
              }}
            >
              Full Archive ({totalCount.toLocaleString()})
            </button>
          </div>

          <button
            type="button"
            className={`cv-chip-ctrl ${!sfwOnly ? 'is-accent' : ''}`}
            onClick={() => {
              playTick();
              onToggleSfw();
            }}
          >
            {sfwOnly ? 'SFW' : '18+ On'}
          </button>

          {activeTag && (
            <button
              type="button"
              className="cv-active-tag-btn"
              onClick={() => {
                playTick();
                onClearTag();
              }}
            >
              <span>{activeTag}</span>
              <X size={11} strokeWidth={2} aria-hidden="true" />
            </button>
          )}
        </div>

        <div className="cv-dock-group">
          <span className="cv-dock-meta tabular-nums">{visibleCount.toLocaleString()} entries</span>

          <div className="cv-seg-group" role="group" aria-label="View mode">
            {(['ledger', 'spread', 'atlas'] as ObservatoryView[]).map((modeKey) => (
              <button
                key={modeKey}
                type="button"
                className={`cv-seg-btn ${view === modeKey ? 'is-active' : ''}`}
                onClick={() => {
                  playTick();
                  onViewChange(modeKey);
                }}
              >
                {modeKey === 'ledger' ? 'Ledger' : modeKey === 'spread' ? 'Spread' : 'Atlas'}
              </button>
            ))}
          </div>

          <button
            type="button"
            className="cv-chip-ctrl"
            onClick={() => {
              playTick();
              onRandom();
            }}
          >
            Random
          </button>
        </div>
      </div>
    </div>
  );
}
