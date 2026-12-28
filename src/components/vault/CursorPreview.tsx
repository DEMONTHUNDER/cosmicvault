import { useEffect, useRef } from 'react';
import type { VaultItem } from '../../types/vault';
import { getToolPigmentRgb } from '../../lib/toolPigment';
import { SitePreview } from './SitePreview';

interface CursorPreviewProps {
  item: VaultItem | null;
}

export function CursorPreview({ item }: CursorPreviewProps) {
  const cardRef = useRef<HTMLDivElement | null>(null);
  const stateRef = useRef({
    tx: -999,
    ty: -999,
    cx: -999,
    cy: -999,
    vx: 0,
    tilt: 0,
    active: false,
  });

  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      const s = stateRef.current;
      const offsetX = 28;
      const offsetY = 18;
      const maxX = window.innerWidth - 332;
      const maxY = window.innerHeight - 310;
      const nextX = Math.max(16, Math.min(maxX, e.clientX + offsetX));
      const nextY = Math.max(16, Math.min(maxY, e.clientY + offsetY));

      if (!s.active) {
        s.cx = nextX;
        s.cy = nextY;
        s.active = true;
      }
      s.vx = nextX - s.tx;
      s.tx = nextX;
      s.ty = nextY;
    };

    let rafId = 0;
    const loop = () => {
      const el = cardRef.current;
      const s = stateRef.current;
      if (el && s.active) {
        s.cx += (s.tx - s.cx) * 0.16;
        s.cy += (s.ty - s.cy) * 0.16;
        const targetTilt = Math.max(-4, Math.min(4, s.vx * 0.14));
        s.tilt += (targetTilt - s.tilt) * 0.14;
        s.vx *= 0.85;
        el.style.transform = `translate3d(${s.cx.toFixed(1)}px, ${s.cy.toFixed(1)}px, 0) rotate(${s.tilt.toFixed(2)}deg)`;
      }
      rafId = requestAnimationFrame(loop);
    };

    window.addEventListener('pointermove', onMove, { passive: true });
    rafId = requestAnimationFrame(loop);

    return () => {
      window.removeEventListener('pointermove', onMove);
      cancelAnimationFrame(rafId);
    };
  }, []);

  const rgb = item ? getToolPigmentRgb(item.domain || item.name) : '217, 56, 30';

  return (
    <div
      ref={cardRef}
      className={`cv-cursor-preview ${item ? 'is-visible' : ''}`}
      aria-hidden="true"
    >
      {item && (
        <>
          <SitePreview
            url={item.url}
            name={item.name}
            domain={item.domain}
            rgb={rgb}
            className="cv-cp-preview"
          />
          <h4 className="cv-cp-title">{item.name}</h4>
          <span className="cv-cp-domain">{item.domain}</span>
          <p className="cv-cp-desc">{item.description}</p>
          <div className="cv-cp-tags">{item.features.slice(0, 3).join(' · ')}</div>
        </>
      )}
    </div>
  );
}
