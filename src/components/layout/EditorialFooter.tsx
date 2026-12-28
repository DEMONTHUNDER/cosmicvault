import { useSmoothScroll } from '../motion/SmoothScrollProvider';
import { playTick } from '../../lib/sound';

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
    <footer className="cv-editorial-footer" role="contentinfo">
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
              <kbd>⌘K</kbd> Search · <kbd>Space</kbd> Quick-Look · <kbd>V</kbd> Switch View · <kbd>T</kbd> Paper/Night
            </p>
            <button type="button" className="cv-footer-top-btn" onClick={scrollTop}>
              Back to top ↑
            </button>
          </div>
        </div>
      </div>

      <div className="cv-footer-monument" aria-hidden="true">
        <span className="cv-fm-sans">Cosmic</span>
        <span className="cv-fm-serif">Vault.</span>
      </div>
    </footer>
  );
}
