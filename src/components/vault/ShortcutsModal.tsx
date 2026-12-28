import { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { useSmoothScroll } from '../motion/SmoothScrollProvider';

interface ShortcutsModalProps {
  open: boolean;
  onClose: () => void;
}

const SHORTCUTS = [
  { key: '⌘K', label: 'Open command palette' },
  { key: '/', label: 'Focus search / palette' },
  { key: 'Space', label: 'Quick-Look hovered tool' },
  { key: '← / →', label: 'Flip tools in Quick-Look' },
  { key: 'V', label: 'Cycle Ledger / Spread / Atlas' },
  { key: 'M', label: 'Toggle subtle UI sounds' },
  { key: 'T', label: 'Paper / Night ink wipe' },
  { key: '?', label: 'Show this legend' },
];

export function ShortcutsModal({ open, onClose }: ShortcutsModalProps) {
  const { stopScroll, startScroll } = useSmoothScroll();

  useEffect(() => {
    if (!open) return;
    stopScroll();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' || e.key === '?') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => {
      startScroll();
      window.removeEventListener('keydown', onKey);
    };
  }, [open, onClose, stopScroll, startScroll]);

  if (!open) return null;

  return createPortal(
    <div className="cv-palette-backdrop" onClick={onClose} role="presentation">
      <div
        className="cv-shortcuts-modal"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label="Keyboard shortcuts"
        data-lenis-prevent
      >
        <div className="cv-shortcuts-head">
          <h3>Keyboard Shortcuts</h3>
          <button type="button" className="cv-inspector-close" onClick={onClose} aria-label="Close shortcuts">
            <X size={16} strokeWidth={1.8} />
          </button>
        </div>

        <div className="cv-shortcuts-grid">
          {SHORTCUTS.map((s) => (
            <div key={s.key} className="cv-shortcut-row">
              <span>{s.label}</span>
              <kbd>{s.key}</kbd>
            </div>
          ))}
        </div>
      </div>
    </div>,
    document.body
  );
}
