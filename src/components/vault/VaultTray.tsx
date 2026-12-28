import { useState } from 'react';
import { Trash2, X } from 'lucide-react';
import type { VaultItem } from '../../types/vault';

interface VaultTrayProps {
  savedItems: VaultItem[];
  onRemove: (url: string) => void;
  onClear: () => void;
  onInspect: (item: VaultItem) => void;
  onOpenStackComposer: () => void;
  onExportJson: () => void;
  onExportMd: () => void;
  onExportHtml: () => void;
}

export function VaultTray({
  savedItems,
  onRemove,
  onClear,
  onInspect,
  onOpenStackComposer,
  onExportJson,
  onExportMd,
  onExportHtml,
}: VaultTrayProps) {
  const [reviewOpen, setReviewOpen] = useState(false);
  const [trayOpen, setTrayOpen] = useState(false);

  // Listen for header Stash button toggling the tray open/closed
  if (typeof window !== 'undefined') {
    (window as unknown as { __cvOpenTray?: () => void }).__cvOpenTray = () => setTrayOpen((o) => !o);
  }

  if (savedItems.length === 0 || !trayOpen) return null;

  return (
    <div className="cv-vault-tray-wrap" role="region" aria-label="Stashed Vault">
      {reviewOpen && (
        <div className="cv-vault-popover" data-lenis-prevent>
          <div className="cv-popover-head">
            <span className="tabular-nums">{savedItems.length} STASHED</span>
            <button
              type="button"
              className="cv-search-clear"
              onClick={() => setReviewOpen(false)}
              aria-label="Close review"
            >
              <X size={13} strokeWidth={1.8} />
            </button>
          </div>
          {savedItems.map((it) => (
            <div key={it.url} className="cv-popover-item">
              <button
                type="button"
                className="cv-popover-link"
                onClick={() => {
                  onInspect(it);
                  setReviewOpen(false);
                }}
              >
                <strong>{it.name}</strong>
                <span>{it.domain}</span>
              </button>
              <button
                type="button"
                className="cv-search-clear"
                onClick={() => onRemove(it.url)}
                aria-label={`Remove ${it.name}`}
              >
                <Trash2 size={13} strokeWidth={1.6} />
              </button>
            </div>
          ))}
        </div>
      )}

      <div className="cv-vault-tray">
        <span className="cv-tray-count tabular-nums">{savedItems.length} saved</span>
        <button type="button" className="cv-tray-btn cv-tray-btn--highlight" onClick={onOpenStackComposer}>
          Create Stack Card ✦
        </button>
        <button type="button" className="cv-tray-btn" onClick={() => setReviewOpen((o) => !o)}>
          Review
        </button>
        <button type="button" className="cv-tray-btn" onClick={onExportJson}>JSON</button>
        <button type="button" className="cv-tray-btn" onClick={onExportMd}>MD</button>
        <button type="button" className="cv-tray-btn" onClick={onExportHtml}>HTML</button>
        <button type="button" className="cv-tray-btn is-danger" onClick={onClear}>Clear</button>
        <button
          type="button"
          className="cv-search-clear"
          onClick={() => {
            setReviewOpen(false);
            setTrayOpen(false);
          }}
          aria-label="Minimize stash tray"
        >
          <X size={13} strokeWidth={1.8} />
        </button>
      </div>
    </div>
  );
}
