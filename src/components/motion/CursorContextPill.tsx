import { useEffect, useRef } from 'react';

export function CursorContextPill() {
  const pillRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const isTouch = window.matchMedia('(hover: none), (pointer: coarse)').matches;
    const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (isTouch || prefersReduced) return;

    const pill = pillRef.current;
    if (!pill) return;

    let tx = -999;
    let ty = -999;
    let cx = -999;
    let cy = -999;
    let activeLabel = '';
    let visible = false;
    let rafId = 0;

    const onMove = (e: PointerEvent) => {
      tx = e.clientX + 14;
      ty = e.clientY + 14;

      const target = e.target as HTMLElement | null;
      const carrier = target?.closest?.('[data-cursor]') as HTMLElement | null;
      const nextLabel = carrier?.getAttribute('data-cursor') || '';

      if (nextLabel !== activeLabel) {
        activeLabel = nextLabel;
        if (nextLabel) {
          pill.textContent = nextLabel;
          pill.classList.add('is-visible');
          if (!visible) {
            cx = tx;
            cy = ty;
            visible = true;
          }
        } else {
          pill.classList.remove('is-visible');
          visible = false;
        }
      }
    };

    const onLeaveDoc = () => {
      activeLabel = '';
      visible = false;
      pill.classList.remove('is-visible');
    };

    const tick = () => {
      if (visible) {
        cx += (tx - cx) * 0.22;
        cy += (ty - cy) * 0.22;
        pill.style.transform = `translate3d(${cx.toFixed(1)}px, ${cy.toFixed(1)}px, 0)`;
      }
      rafId = requestAnimationFrame(tick);
    };

    window.addEventListener('pointermove', onMove, { passive: true });
    document.addEventListener('pointerleave', onLeaveDoc);
    rafId = requestAnimationFrame(tick);

    return () => {
      window.removeEventListener('pointermove', onMove);
      document.removeEventListener('pointerleave', onLeaveDoc);
      cancelAnimationFrame(rafId);
    };
  }, []);

  return <div ref={pillRef} className="cv-cursor-pill" aria-hidden="true" />;
}
