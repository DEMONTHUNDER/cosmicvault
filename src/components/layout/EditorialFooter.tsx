import { useEffect, useRef } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { useSmoothScroll } from '../motion/SmoothScrollProvider';
import { playTick } from '../../lib/sound';

gsap.registerPlugin(ScrollTrigger);

interface EditorialFooterProps {
  totalCount: number;
  curatedCount: number;
  onJumpTopic: (topicId: string) => void;
}

const QUICK_TOPICS = [
  { id: 'ai', label: 'AI Tools' },
  { id: 'streaming', label: 'Streaming' },
  { id: 'design', label: 'Design' },
  { id: 'dev', label: 'Dev & Cloud' },
  { id: 'privacy', label: 'Privacy & OSINT' },
];

export function EditorialFooter({
  totalCount,
  curatedCount,
  onJumpTopic,
}: EditorialFooterProps) {
  const { lenis } = useSmoothScroll();
  const footerRef = useRef<HTMLElement | null>(null);
  const monumentRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const footer = footerRef.current;
    const monument = monumentRef.current;
    if (!footer || !monument || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    const ctx = gsap.context(() => {
      gsap.fromTo(
        monument,
        { yPercent: 22, opacity: 0.025, scale: 0.96 },
        {
          yPercent: 0,
          opacity: 0.075,
          scale: 1,
          ease: 'none',
          scrollTrigger: {
            trigger: footer,
            start: 'top 95%',
            end: 'bottom bottom',
            scrub: true,
          },
        }
      );
    }, footer);
    return () => ctx.revert();
  }, []);

  const scrollTop = () => {
    playTick();
    if (lenis) {
      lenis.scrollTo(0, { duration: 1.05 });
    } else {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const handleJump = (topicId: string) => {
    playTick();
    onJumpTopic(topicId);
    const el = document.getElementById('cv-vault');
    if (lenis && el) {
      lenis.scrollTo(el, { offset: -68, duration: 0.9 });
    } else {
      el?.scrollIntoView({ behavior: 'smooth' });
    }
  };

  return (
    <footer ref={footerRef} className="cv-editorial-footer" role="contentinfo">
      <div className="cv-obs-container">
        <div className="cv-footer-grid">
          <div className="cv-footer-col">
            <p className="cv-footer-colophon">
              <strong>CosmicVault</strong> — An open, ad-free index of{' '}
              <span className="tabular-nums">{totalCount.toLocaleString()}</span>+ tools, archives, and hidden corners of the web.
            </p>
            <span className="cv-footer-telemetry tabular-nums">
              <span className="cv-seal-dot" aria-hidden="true" />
              {curatedCount.toLocaleString()} curated · {totalCount.toLocaleString()} indexed · Zero trackers
            </span>
            <div className="cv-footer-x-row">
              <a
                href="https://x.com/CosmicKotei"
                target="_blank"
                rel="noopener noreferrer"
                className="cv-footer-link"
              >
                Follow @CosmicKotei on X ↗
              </a>
              <span className="cv-dot-sep">·</span>
              <a
                href="https://x.com/CosmicKotei"
                target="_blank"
                rel="noopener noreferrer"
                className="cv-footer-link"
              >
                DM to suggest a section
              </a>
            </div>
          </div>

          <div className="cv-footer-col">
            <span className="cv-footer-label">Quick Jump</span>
            <div className="cv-footer-links">
              {QUICK_TOPICS.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  className="cv-footer-link"
                  onClick={() => handleJump(t.id)}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>

          <div className="cv-footer-col cv-footer-col--right">
            <span className="cv-footer-label">Shortcuts</span>
            <p className="cv-footer-shortcuts">
              <span className="cv-sc-item"><kbd>⌘K</kbd> Search</span> ·{' '}
              <span className="cv-sc-item"><kbd>Space</kbd> Quick-Look</span> ·{' '}
              <span className="cv-sc-item"><kbd>V</kbd> View</span> ·{' '}
              <span className="cv-sc-item"><kbd>T</kbd> Paper/Night</span>
            </p>
            <button type="button" className="cv-footer-top-btn" onClick={scrollTop}>
              Back to top ↑
            </button>
          </div>
        </div>
      </div>

      <div ref={monumentRef} className="cv-footer-monument" aria-hidden="true">
        <span className="cv-fm-sans">Cosmic</span>
        <span className="cv-fm-serif">Vault.</span>
      </div>
    </footer>
  );
}
