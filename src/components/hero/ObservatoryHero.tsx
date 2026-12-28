import React, { useEffect, useMemo, useRef, useState } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { ArrowDown, ArrowUpRight, Search, X } from 'lucide-react';
import { VolumetricSilkBackdrop } from '../canvas/VolumetricSilkBackdrop';
import { InkMark } from '../vault/InkMark';
import { playGlass, playTick } from '../../lib/sound';
import { matchesSmartQuery, parseSmartQuery } from '../../lib/smartSearch';
import type { VaultItem } from '../../types/vault';

gsap.registerPlugin(ScrollTrigger);

interface ObservatoryHeroProps {
  totalCount: number;
  items: VaultItem[];
  query: string;
  onQueryChange: (next: string) => void;
  onEnterIndex: () => void;
  onOpenPalette: () => void;
  onInspect: (item: VaultItem) => void;
  searchLineRef: React.RefObject<HTMLDivElement | null>;
}

export function ObservatoryHero({
  totalCount: _totalCount,
  items,
  query,
  onQueryChange,
  onEnterIndex,
  onOpenPalette,
  onInspect,
  searchLineRef,
}: ObservatoryHeroProps) {
  const heroRef = useRef<HTMLElement | null>(null);
  const contentRef = useRef<HTMLDivElement | null>(null);
  const mastheadRef = useRef<HTMLHeadingElement | null>(null);
  const scrollProgressRef = useRef(0);
  const [interacted, setInteracted] = useState(false);
  const [focused, setFocused] = useState(false);
  const [activeIdx, setActiveIdx] = useState(0);

  useEffect(() => {
    const hero = heroRef.current;
    const masthead = mastheadRef.current;
    const content = contentRef.current;
    if (!hero || !masthead || !content) return;

    const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) return;

    const ctx = gsap.context(() => {
      gsap.from(masthead, {
        yPercent: 108,
        duration: 1.05,
        ease: 'power4.out',
        clearProps: 'transform',
      });

      ScrollTrigger.create({
        trigger: hero,
        start: 'top top',
        end: 'bottom top',
        scrub: true,
        onUpdate: (self) => {
          scrollProgressRef.current = self.progress;
        },
      });

      gsap.to(content, {
        yPercent: -16,
        scale: 0.94,
        opacity: 0.22,
        ease: 'none',
        scrollTrigger: {
          trigger: hero,
          start: 'top top',
          end: 'bottom top',
          scrub: true,
        },
      });
    }, hero);

    return () => ctx.revert();
  }, []);

  const previewMatches = useMemo(() => {
    const raw = query.trim();
    if (!raw) return [];
    const parsed = parseSmartQuery(raw);
    const out: VaultItem[] = [];
    for (let i = 0; i < items.length && out.length < 5; i++) {
      if (matchesSmartQuery(items[i], parsed)) out.push(items[i]);
    }
    return out;
  }, [items, query]);

  useEffect(() => {
    setActiveIdx(0);
  }, [query]);

  const showDropdown = focused && query.trim().length > 0 && previewMatches.length > 0;

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!showDropdown) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      playTick();
      setActiveIdx((i) => Math.min(i + 1, previewMatches.length - 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      playTick();
      setActiveIdx((i) => Math.max(i - 1, 0));
    } else if (e.key === 'Enter' && previewMatches[activeIdx]) {
      e.preventDefault();
      playGlass();
      if (e.metaKey || e.ctrlKey) {
        window.open(previewMatches[activeIdx].url, '_blank', 'noopener,noreferrer');
      } else {
        onInspect(previewMatches[activeIdx]);
      }
      setFocused(false);
    } else if (e.key === 'Escape') {
      setFocused(false);
    }
  };

  return (
    <section ref={heroRef} id="top" className="cv-ink-hero" aria-label="Cosmic Vault">
      <VolumetricSilkBackdrop
        hostRef={heroRef}
        scrollProgressRef={scrollProgressRef}
        onInteract={() => setInteracted(true)}
      />

      <div ref={contentRef} className="cv-hero-content">
        <div className="cv-hero-eyebrow">
          <span className="cv-live-pulse" aria-hidden="true" />
          <span>EDITION II · THE OPEN WEB INDEX · ZERO ADS</span>
        </div>

        <div className="cv-masthead-clip">
          <h1 ref={mastheadRef} className="cv-hero-masthead">
            <span className="cv-masthead-sans">Cosmic</span>
            <span className="cv-masthead-serif">
              Vault
              <span className="cv-masthead-seal" aria-hidden="true" />
            </span>
          </h1>
        </div>

        <p className="cv-hero-sub">
          An open, living index spanning every corner of the web — vast, curated, and quietly free of noise.
        </p>

        <div ref={searchLineRef} className="cv-hero-search-wrap">
          <label className={`cv-open-search ${focused ? 'is-focused' : ''}`}>
            <Search size={16} strokeWidth={1.6} aria-hidden="true" />
            <input
              type="search"
              value={query}
              onFocus={() => setFocused(true)}
              onBlur={() => window.setTimeout(() => setFocused(false), 160)}
              onKeyDown={handleKeyDown}
              onChange={(e) => onQueryChange(e.target.value)}
              placeholder="Search tools, streams, archives…"
              aria-label="Search Cosmic Vault"
            />
            {query && (
              <button
                type="button"
                className="cv-search-clear"
                onClick={() => onQueryChange('')}
                aria-label="Clear search"
              >
                <X size={15} strokeWidth={1.8} />
              </button>
            )}
            <button
              type="button"
              className="cv-quiet-kbd"
              onClick={onOpenPalette}
              aria-label="Open command palette (Command+K)"
              title="Open command palette (⌘K)"
            >
              ⌘K
            </button>
            <span className="cv-search-beam" aria-hidden="true" />
          </label>

          {showDropdown && (
            <div className="cv-hero-dropdown" role="listbox" aria-label="Live search matches">
              {previewMatches.map((item, idx) => (
                <button
                  key={item.id + item.url}
                  type="button"
                  role="option"
                  aria-selected={idx === activeIdx}
                  className={`cv-hero-drop-row ${idx === activeIdx ? 'is-active' : ''}`}
                  onMouseEnter={() => setActiveIdx(idx)}
                  onMouseDown={(e) => {
                    e.preventDefault();
                    playGlass();
                    onInspect(item);
                    setFocused(false);
                  }}
                >
                  <InkMark name={item.name} domain={item.domain} />
                  <span className="cv-drop-text">
                    <strong>{item.name}</strong>
                    <span>{item.domain}</span>
                  </span>
                  <span className="cv-drop-topic">
                    {item.topicLabel}
                    <ArrowUpRight size={12} strokeWidth={1.7} aria-hidden="true" />
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="cv-hero-foot-cues">
          <button
            type="button"
            className="cv-enter-index"
            onClick={() => {
              playTick();
              onEnterIndex();
            }}
          >
            <ArrowDown size={13} strokeWidth={1.8} aria-hidden="true" />
            <span>Enter the Index</span>
          </button>
          <span className={`cv-ripple-hint ${interacted ? 'is-hidden' : ''}`}>
            [ Move cursor to part silk · Click to ripple ]
          </span>
          <a
            href="https://x.com/CosmicKotei"
            target="_blank"
            rel="noopener noreferrer"
            className="cv-hero-x-line"
          >
            Curated by @CosmicKotei · DM to suggest a new section ↗
          </a>
        </div>
      </div>
    </section>
  );
}
