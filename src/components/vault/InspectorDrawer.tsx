import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { ArrowUpRight, X } from 'lucide-react';
import type { VaultItem } from '../../types/vault';
import { useSmoothScroll } from '../motion/SmoothScrollProvider';
import { InkMark } from './InkMark';
import { SitePreview } from './SitePreview';
import { getToolPigmentRgb } from '../../lib/toolPigment';

interface InspectorDrawerProps {
  item: VaultItem | null;
  relatedItems: VaultItem[];
  saved: boolean;
  onClose: () => void;
  onSelectItem: (item: VaultItem) => void;
  onToggleSave: (url: string) => void;
  onSelectTag: (tag: string) => void;
  onCopy: (item: VaultItem) => void;
}

export function InspectorDrawer({
  item,
  relatedItems,
  saved,
  onClose,
  onSelectItem,
  onToggleSave,
  onSelectTag,
  onCopy,
}: InspectorDrawerProps) {
  const { stopScroll, startScroll } = useSmoothScroll();
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!item) return;
    stopScroll();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      startScroll();
      window.removeEventListener('keydown', onKey);
    };
  }, [item, onClose, stopScroll, startScroll]);

  if (!item) return null;

  const handleCopy = () => {
    onCopy(item);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1400);
  };

  return createPortal(
    <div className="cv-drawer-backdrop" onClick={onClose} role="presentation">
      <aside
        className="cv-inspector-drawer"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label={`${item.name} details`}
        data-lenis-prevent
      >
        <div className="cv-inspector-top">
          <span className="cv-inspector-kicker">
            {item.topicLabel} · {item.sub}
          </span>
          <button
            type="button"
            className="cv-inspector-close"
            onClick={onClose}
            aria-label="Close inspector"
          >
            <X size={18} strokeWidth={1.6} />
          </button>
        </div>

        <div className="cv-inspector-body">
          <SitePreview
            url={item.url}
            name={item.name}
            domain={item.domain}
            rgb={getToolPigmentRgb(item.domain || item.name)}
            className="cv-inspector-preview"
          />

          <div>
            <h2 className="cv-inspector-title">{item.name}</h2>
            <p className="cv-inspector-domain">{item.domain}</p>
          </div>

          <p className="cv-inspector-desc">{item.description}</p>

          <div className="cv-inline-features">
            {item.features.map((feat, fi) => (
              <span key={feat} style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                {fi > 0 && <span className="cv-dot-sep">·</span>}
                <button
                  type="button"
                  className="cv-inline-feat-btn"
                  onClick={() => {
                    onSelectTag(feat);
                    onClose();
                  }}
                >
                  {feat}
                </button>
              </span>
            ))}
          </div>

          <div className="cv-inspector-actions">
            <a
              href={item.url}
              target="_blank"
              rel="noopener noreferrer"
              className="cv-inspector-primary"
            >
              <span>Visit site</span>
              <ArrowUpRight size={14} strokeWidth={1.8} aria-hidden="true" />
            </a>

            <button
              type="button"
              className={`cv-quiet-action ${saved ? 'is-saved' : ''}`}
              onClick={() => onToggleSave(item.url)}
            >
              {saved ? 'Stashed ✓' : 'Stash'}
            </button>

            <button type="button" className="cv-quiet-action" onClick={handleCopy}>
              {copied ? 'Copied ✓' : 'Copy link'}
            </button>
          </div>

          {relatedItems.length > 0 && (
            <div>
              <div className="cv-related-heading">More in {item.topicLabel}</div>
              {relatedItems.map((rel) => (
                <button
                  key={rel.id + rel.url}
                  type="button"
                  className="cv-related-row"
                  onClick={() => onSelectItem(rel)}
                >
                  <InkMark name={rel.name} domain={rel.domain} />
                  <div>
                    <strong>{rel.name}</strong>
                    <span>{rel.domain}</span>
                  </div>
                  <ArrowUpRight size={13} strokeWidth={1.6} aria-hidden="true" />
                </button>
              ))}
            </div>
          )}
        </div>
      </aside>
    </div>,
    document.body
  );
}
