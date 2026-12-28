import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ArrowDown, ArrowUp, Check, Download, Link2, Trash2, X } from 'lucide-react';
import type { VaultItem } from '../../types/vault';
import { useSmoothScroll } from '../motion/SmoothScrollProvider';
import { playGlass, playTick } from '../../lib/sound';

interface StackComposerModalProps {
  open: boolean;
  initialItems: VaultItem[];
  onClose: () => void;
  onToast: (msg: string) => void;
}

type PosterTheme = 'obsidian' | 'paper';

export function StackComposerModal({
  open,
  initialItems,
  onClose,
  onToast,
}: StackComposerModalProps) {
  const { stopScroll, startScroll } = useSmoothScroll();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [title, setTitle] = useState('My Cosmic Vault Stack');
  const [author, setAuthor] = useState('');
  const [theme, setTheme] = useState<PosterTheme>('obsidian');
  const [stackItems, setStackItems] = useState<VaultItem[]>([]);
  const [copiedLink, setCopiedLink] = useState(false);

  useEffect(() => {
    if (!open) return;
    stopScroll();
    setStackItems(initialItems.slice(0, 12));
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      startScroll();
      window.removeEventListener('keydown', onKey);
    };
  }, [open, initialItems, onClose, stopScroll, startScroll]);

  // Crisp 2x Retina 1200x630 OG Poster Renderer
  useEffect(() => {
    if (!open) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const W = 1200;
    const H = 630;
    const dpr = 2;
    canvas.width = W * dpr;
    canvas.height = H * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const isDark = theme === 'obsidian';
    const bg = isDark ? '#0B0B0E' : '#EFEAE0';
    const surface = isDark ? '#14141A' : '#E6E0D3';
    const ink = isDark ? '#ECE7DD' : '#141416';
    const ink2 = isDark ? '#9C978E' : '#52504C';
    const hairline = isDark ? 'rgba(236,231,221,0.12)' : 'rgba(20,20,22,0.12)';
    const accent = isDark ? '#EE5A3C' : '#D9381E';

    // Canvas backdrop
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    // Subtle atmospheric radial corner glow
    const grad = ctx.createRadialGradient(W * 0.85, H * 0.14, 10, W * 0.85, H * 0.14, 460);
    grad.addColorStop(0, isDark ? 'rgba(238,90,60,0.16)' : 'rgba(217,56,30,0.10)');
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);

    // Subtle accent top line
    ctx.fillStyle = accent;
    ctx.fillRect(54, 44, 46, 3);

    // Cosmic Vault Lockup
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = ink;
    ctx.font = '600 24px "Plus Jakarta Sans", sans-serif';
    ctx.fillText('Cosmic', 54, 86);
    const cosmicW = ctx.measureText('Cosmic').width;
    ctx.font = 'italic 400 28px "Instrument Serif", Georgia, serif';
    ctx.fillText('Vault', 54 + cosmicW + 6, 86);
    const vaultW = ctx.measureText('Vault').width;
    ctx.fillStyle = accent;
    ctx.beginPath();
    ctx.arc(54 + cosmicW + vaultW + 14, 81, 3.5, 0, Math.PI * 2);
    ctx.fill();

    // Right meta
    ctx.textAlign = 'right';
    ctx.fillStyle = ink2;
    ctx.font = '400 13px "JetBrains Mono", monospace';
    ctx.fillText(`${stackItems.length} CURATED PICKS`, W - 54, 84);
    ctx.textAlign = 'left';

    // Stack Title
    const safeTitle = title.trim() || 'My Cosmic Vault Stack';
    ctx.fillStyle = ink;
    ctx.font = 'italic 400 50px "Instrument Serif", Georgia, serif';
    ctx.fillText(safeTitle.slice(0, 40), 54, 152);

    if (author.trim()) {
      ctx.fillStyle = accent;
      ctx.font = '500 14px "JetBrains Mono", monospace';
      ctx.fillText(`curated by ${author.trim()}`, 54, 180);
    }

    // Divider line
    ctx.strokeStyle = hairline;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(54, 200);
    ctx.lineTo(W - 54, 200);
    ctx.stroke();

    // Numbered tool grid (up to 12 items: 3 cols x 4 rows or 2 cols for smaller stacks)
    const count = stackItems.length;
    const cols = count <= 4 ? 2 : 3;
    const rows = Math.max(1, Math.ceil(count / cols));
    const gridTop = 224;
    const gridH = 330;
    const gapX = 16;
    const gapY = 14;
    const cellW = (W - 108 - gapX * (cols - 1)) / cols;
    const cellH = Math.min(92, (gridH - gapY * (rows - 1)) / rows);

    stackItems.forEach((it, idx) => {
      const c = idx % cols;
      const r = Math.floor(idx / cols);
      const x = 54 + c * (cellW + gapX);
      const y = gridTop + r * (cellH + gapY);

      ctx.fillStyle = surface;
      ctx.beginPath();
      ctx.roundRect(x, y, cellW, cellH, 10);
      ctx.fill();

      ctx.strokeStyle = hairline;
      ctx.lineWidth = 1;
      ctx.stroke();

      // Index numeral
      ctx.fillStyle = idx === 0 ? accent : ink2;
      ctx.font = '500 11px "JetBrains Mono", monospace';
      ctx.fillText(String(idx + 1).padStart(2, '0'), x + 14, y + 24);

      // Monogram circle
      ctx.fillStyle = isDark ? 'rgba(236,231,221,0.08)' : 'rgba(20,20,22,0.07)';
      ctx.beginPath();
      ctx.arc(x + cellW - 26, y + 24, 12, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = ink;
      ctx.textAlign = 'center';
      ctx.font = 'italic 400 14px "Instrument Serif", Georgia, serif';
      ctx.fillText((it.name[0] || 'V').toUpperCase(), x + cellW - 26, y + 29);
      ctx.textAlign = 'left';

      // Tool Name
      ctx.fillStyle = ink;
      ctx.font = '600 16px "Plus Jakarta Sans", sans-serif';
      const maxChars = cols === 2 ? 28 : 19;
      const label = it.name.length > maxChars ? `${it.name.slice(0, maxChars - 1)}…` : it.name;
      ctx.fillText(label, x + 14, y + 50);

      // Domain / Top tag
      ctx.fillStyle = ink2;
      ctx.font = '400 11px "JetBrains Mono", monospace';
      const sub = `${it.domain}${it.features[0] ? ` · ${it.features[0]}` : ''}`;
      const subMax = cols === 2 ? 42 : 28;
      ctx.fillText(sub.length > subMax ? `${sub.slice(0, subMax - 1)}…` : sub, x + 14, y + cellH - 13);
    });

    // Footer mark
    ctx.strokeStyle = hairline;
    ctx.beginPath();
    ctx.moveTo(54, H - 56);
    ctx.lineTo(W - 54, H - 56);
    ctx.stroke();

    ctx.fillStyle = ink2;
    ctx.font = '400 12px "JetBrains Mono", monospace';
    ctx.fillText('cosmicvault-delta.vercel.app', 54, H - 28);
    ctx.textAlign = 'right';
    ctx.fillText('OPEN · AD-FREE · CURATED INDEX', W - 54, H - 28);
    ctx.textAlign = 'left';
  }, [open, title, author, theme, stackItems]);

  if (!open) return null;

  const move = (idx: number, delta: number) => {
    const target = idx + delta;
    if (target < 0 || target >= stackItems.length) return;
    playTick();
    setStackItems((prev) => {
      const next = [...prev];
      const [moved] = next.splice(idx, 1);
      next.splice(target, 0, moved);
      return next;
    });
  };

  const removeItem = (url: string) => {
    playTick();
    setStackItems((prev) => prev.filter((it) => it.url !== url));
  };

  const handleDownloadPng = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    playGlass();
    const link = document.createElement('a');
    const slug = (title.trim() || 'cosmic-vault-stack').toLowerCase().replace(/[^a-z0-9]+/g, '-');
    link.download = `${slug}.png`;
    link.href = canvas.toDataURL('image/png');
    document.body.appendChild(link);
    link.click();
    link.remove();
    onToast('Downloaded 1200×630 PNG');
  };

  const handleCopyShareLink = () => {
    const ids = stackItems.map((it) => it.id).join(',');
    const url = new URL(window.location.href);
    url.searchParams.set('stack', ids);
    url.searchParams.set('title', title.trim() || 'My Cosmic Vault Stack');
    if (author.trim()) url.searchParams.set('author', author.trim());
    else url.searchParams.delete('author');
    navigator.clipboard?.writeText(url.toString()).catch(() => {});
    playGlass();
    setCopiedLink(true);
    onToast('Copied shareable stack URL');
    window.setTimeout(() => setCopiedLink(false), 1600);
  };

  return createPortal(
    <div className="cv-palette-backdrop" onClick={onClose} role="presentation">
      <div
        className="cv-stack-modal"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label="Stack Card Composer"
        data-lenis-prevent
      >
        <div className="cv-stack-head">
          <div>
            <span className="cv-pick-kicker">STACK STUDIO</span>
            <h3>Create Visual Share Card</h3>
          </div>
          <button type="button" className="cv-inspector-close" onClick={onClose} aria-label="Close Stack Composer">
            <X size={18} strokeWidth={1.6} />
          </button>
        </div>

        <div className="cv-stack-grid">
          <div className="cv-stack-controls">
            <label className="cv-stack-field">
              <span>Stack Title</span>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="My Local AI Stack"
              />
            </label>

            <label className="cv-stack-field">
              <span>Author Handle (optional)</span>
              <input
                type="text"
                value={author}
                onChange={(e) => setAuthor(e.target.value)}
                placeholder="@username"
              />
            </label>

            <div className="cv-stack-field">
              <span>Poster Theme</span>
              <div className="cv-seg-group">
                <button
                  type="button"
                  className={`cv-seg-btn ${theme === 'obsidian' ? 'is-active' : ''}`}
                  onClick={() => {
                    playTick();
                    setTheme('obsidian');
                  }}
                >
                  Abyssal Obsidian
                </button>
                <button
                  type="button"
                  className={`cv-seg-btn ${theme === 'paper' ? 'is-active' : ''}`}
                  onClick={() => {
                    playTick();
                    setTheme('paper');
                  }}
                >
                  Archival Washi
                </button>
              </div>
            </div>

            <div className="cv-stack-list-wrap">
              <span className="cv-stack-list-label tabular-nums">
                Selected ({stackItems.length}/12)
              </span>
              <div className="cv-stack-list">
                {stackItems.map((it, idx) => (
                  <div key={it.url} className="cv-stack-item">
                    <span className="cv-stack-item-name">
                      <span className="tabular-nums">{String(idx + 1).padStart(2, '0')}</span>
                      {it.name}
                    </span>
                    <span className="cv-stack-item-btns">
                      <button type="button" onClick={() => move(idx, -1)} aria-label="Move up">
                        <ArrowUp size={12} />
                      </button>
                      <button type="button" onClick={() => move(idx, 1)} aria-label="Move down">
                        <ArrowDown size={12} />
                      </button>
                      <button type="button" onClick={() => removeItem(it.url)} aria-label="Remove">
                        <Trash2 size={12} />
                      </button>
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="cv-stack-preview-col">
            <canvas ref={canvasRef} className="cv-stack-canvas" aria-label="Live stack poster preview" />
            <div className="cv-stack-actions">
              <button type="button" className="cv-visit-pill" onClick={handleDownloadPng}>
                <Download size={13} strokeWidth={2} />
                <span>Download PNG</span>
              </button>
              <button type="button" className="cv-chip-ctrl" onClick={handleCopyShareLink}>
                {copiedLink ? <Check size={13} strokeWidth={2} /> : <Link2 size={13} strokeWidth={1.8} />}
                <span>{copiedLink ? 'Link Copied' : 'Copy Shareable Link'}</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}
