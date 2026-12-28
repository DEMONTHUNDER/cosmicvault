import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { ArrowLeft, ArrowRight, ArrowUpRight, Bookmark, Check, Copy, PanelRightOpen, X } from 'lucide-react';
import type { VaultItem } from '../../types/vault';
import { getToolPigmentRgb } from '../../lib/toolPigment';
import { useSmoothScroll } from '../motion/SmoothScrollProvider';
import { playGlass, playTick } from '../../lib/sound';
import { InkMark } from './InkMark';
import { SitePreview } from './SitePreview';

interface QuickLookModalProps {
  item: VaultItem | null;
  list: VaultItem[];
  saved: boolean;
  onClose: () => void;
  onNavigate: (next: VaultItem) => void;
  onToggleSave: (url: string) => void;
  onCopy: (item: VaultItem) => void;
  onExpandDrawer: (item: VaultItem) => void;
  onSelectTag: (tag: string) => void;
}

export function QuickLookModal({
  item,
  list,
  saved,
  onClose,
  onNavigate,
  onToggleSave,
  onCopy,
  onExpandDrawer,
  onSelectTag,
}: QuickLookModalProps) {
  const { stopScroll, startScroll } = useSmoothScroll();
  const [flipDir, setFlipDir] = useState<'none' | 'next' | 'prev'>('none');
  const [copied, setCopied] = useState(false);

  const currentIndex = item ? list.findIndex((it) => it.url === item.url) : -1;

  useEffect(() => {
    if (!item) return;
    stopScroll();
    return () => startScroll();
  }, [item, stopScroll, startScroll]);

  useEffect(() => {
    if (!item) return;

    const go = (delta: number) => {
      if (list.length <= 1 || currentIndex === -1) return;
      const nextIdx = (currentIndex + delta + list.length) % list.length;
      setFlipDir(delta > 0 ? 'next' : 'prev');
      playTick();
      onNavigate(list[nextIdx]);
      window.setTimeout(() => setFlipDir('none'), 190);
    };

    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' || e.key === ' ') {
        e.preventDefault();
        onClose();
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        go(1);
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        go(-1);
      } else if (e.key === 'Enter') {
        e.preventDefault();
        window.open(item.url, '_blank', 'noopener,noreferrer');
      } else if (e.key.toLowerCase() === 's') {
        e.preventDefault();
        playGlass();
        onToggleSave(item.url);
      } else if (e.key.toLowerCase() === 'c') {
        e.preventDefault();
        onCopy(item);
        setCopied(true);
        window.setTimeout(() => setCopied(false), 1200);
      } else if (e.key.toLowerCase() === 'd') {
        e.preventDefault();
        onClose();
        onExpandDrawer(item);
      }
    };

    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [item, list, currentIndex, onClose, onNavigate, onToggleSave, onCopy, onExpandDrawer]);

  if (!item) return null;

  const pigmentRgb = getToolPigmentRgb(item.domain || item.name);
  const canFlip = list.length > 1 && currentIndex !== -1;

  const stepBy = (delta: number) => {
    if (!canFlip) return;
    const nextIdx = (currentIndex + delta + list.length) % list.length;
    setFlipDir(delta > 0 ? 'next' : 'prev');
    playTick();
    onNavigate(list[nextIdx]);
    window.setTimeout(() => setFlipDir('none'), 190);
  };

  return createPortal(
    <div className="cv-ql-backdrop" onClick={onClose} role="presentation">
      {canFlip && (
        <button
          type="button"
          className="cv-ql-arrow cv-ql-arrow--prev"
          onClick={(e) => {
            e.stopPropagation();
            stepBy(-1);
          }}
          aria-label="Previous tool"
        >
          <ArrowLeft size={18} strokeWidth={1.8} />
        </button>
      )}

      <div
        className={`cv-ql-card ${flipDir === 'next' ? 'is-flip-next' : flipDir === 'prev' ? 'is-flip-prev' : ''}`}
        style={{ '--tool-rgb': pigmentRgb } as React.CSSProperties}
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label={`${item.name} Quick Look`}
        data-lenis-prevent
      >
        <div className="cv-ql-wash" aria-hidden="true" />

        <div className="cv-ql-top">
          <span className="cv-ql-crumb">
            {item.topicLabel} · {item.sub}
            {canFlip && (
              <span className="cv-ql-pos tabular-nums">
                {' '}— {currentIndex + 1}/{list.length}
              </span>
            )}
          </span>
          <button type="button" className="cv-inspector-close" onClick={onClose} aria-label="Close Quick Look">
            <X size={16} strokeWidth={1.8} />
          </button>
        </div>

        <SitePreview
          url={item.url}
          name={item.name}
          domain={item.domain}
          rgb={pigmentRgb}
          className="cv-ql-preview"
        />

        <div className="cv-ql-head">
          <div className="cv-ql-icon">
            <InkMark name={item.name} domain={item.domain} />
          </div>
          <div style={{ minWidth: 0 }}>
            <h2 className="cv-ql-title">{item.name}</h2>
            <a
              href={item.url}
              target="_blank"
              rel="noopener noreferrer"
              className="cv-ql-domain"
            >
              {item.domain} ↗
            </a>
          </div>
        </div>

        <p className="cv-ql-desc">{item.description}</p>

        <div className="cv-pill-row">
          {item.features.map((feat) => (
            <button
              key={feat}
              type="button"
              className="cv-tag-pill"
              onClick={() => {
                playTick();
                onSelectTag(feat);
                onClose();
              }}
            >
              {feat}
            </button>
          ))}
        </div>

        <div className="cv-ql-actions">
          <a
            href={item.url}
            target="_blank"
            rel="noopener noreferrer"
            className="cv-visit-pill"
          >
            <span>Open Site</span>
            <ArrowUpRight size={13} strokeWidth={1.8} aria-hidden="true" />
          </a>

          <button
            type="button"
            className={`cv-chip-ctrl ${saved ? 'is-accent' : ''}`}
            onClick={() => {
              playGlass();
              onToggleSave(item.url);
            }}
          >
            {saved ? <Check size={12} strokeWidth={2} /> : <Bookmark size={12} strokeWidth={1.8} />}
            <span>{saved ? 'Stashed' : 'Stash (S)'}</span>
          </button>

          <button
            type="button"
            className="cv-chip-ctrl"
            onClick={() => {
              onCopy(item);
              setCopied(true);
              window.setTimeout(() => setCopied(false), 1200);
            }}
          >
            <Copy size={12} strokeWidth={1.8} />
            <span>{copied ? 'Copied ✓' : 'Copy (C)'}</span>
          </button>

          <button
            type="button"
            className="cv-chip-ctrl"
            onClick={() => {
              onClose();
              onExpandDrawer(item);
            }}
          >
            <PanelRightOpen size={12} strokeWidth={1.8} />
            <span>Full (D)</span>
          </button>
        </div>

        <div className="cv-ql-hints">
          <span>←/→ Flip</span>
          <span>↵ Launch</span>
          <span>S Stash</span>
          <span>D Drawer</span>
          <span>Space Close</span>
        </div>
      </div>

      {canFlip && (
        <button
          type="button"
          className="cv-ql-arrow cv-ql-arrow--next"
          onClick={(e) => {
            e.stopPropagation();
            stepBy(1);
          }}
          aria-label="Next tool"
        >
          <ArrowRight size={18} strokeWidth={1.8} />
        </button>
      )}
    </div>,
    document.body
  );
}
