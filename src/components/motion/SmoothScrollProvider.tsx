import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import Lenis from 'lenis';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';

gsap.registerPlugin(ScrollTrigger);

export interface SmoothScrollContextValue {
  lenis: Lenis | null;
  stopScroll: () => void;
  startScroll: () => void;
}

const SmoothScrollContext = createContext<SmoothScrollContextValue>({
  lenis: null,
  stopScroll: () => {},
  startScroll: () => {},
});

export function useSmoothScroll(): SmoothScrollContextValue {
  return useContext(SmoothScrollContext);
}

interface SmoothScrollProviderProps {
  children: React.ReactNode;
}

declare global {
  interface Window {
    __cosmicScroll?: {
      lenis: Lenis | null;
      stopScroll: () => void;
      startScroll: () => void;
    };
  }
}

export function SmoothScrollProvider({ children }: SmoothScrollProviderProps) {
  const [lenis, setLenis] = useState<Lenis | null>(null);
  const lenisRef = useRef<Lenis | null>(null);

  const stopScroll = useCallback(() => {
    lenisRef.current?.stop();
  }, []);

  const startScroll = useCallback(() => {
    lenisRef.current?.start();
  }, []);

  useEffect(() => {
    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReducedMotion) {
      window.__cosmicScroll = {
        lenis: null,
        stopScroll: () => {},
        startScroll: () => {},
      };
      return () => {
        delete window.__cosmicScroll;
      };
    }

    const instance = new Lenis({
      lerp: 0.09,
      smoothWheel: true,
      wheelMultiplier: 0.95,
      touchMultiplier: 1.5,
      autoRaf: false,
    });

    lenisRef.current = instance;
    setLenis(instance);

    const onLenisScroll = () => {
      ScrollTrigger.update();
    };
    instance.on('scroll', onLenisScroll);

    const tick = (time: number) => {
      instance.raf(time * 1000);
    };

    gsap.ticker.add(tick);
    gsap.ticker.lagSmoothing(0);

    window.__cosmicScroll = {
      lenis: instance,
      stopScroll: () => instance.stop(),
      startScroll: () => instance.start(),
    };

    return () => {
      gsap.ticker.remove(tick);
      instance.off('scroll', onLenisScroll);
      instance.destroy();
      lenisRef.current = null;
      setLenis(null);
      delete window.__cosmicScroll;
    };
  }, []);

  const value = useMemo<SmoothScrollContextValue>(
    () => ({ lenis, stopScroll, startScroll }),
    [lenis, stopScroll, startScroll]
  );

  return (
    <SmoothScrollContext.Provider value={value}>
      {children}
    </SmoothScrollContext.Provider>
  );
}
