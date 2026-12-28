import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';

export type PrintEdition = 'paper' | 'night';

const STORAGE_KEY = 'cv_obs_edition_v1';

interface EditionContextValue {
  edition: PrintEdition;
  toggleEdition: (originEvent?: React.MouseEvent<HTMLElement>) => void;
}

const EditionContext = createContext<EditionContextValue>({
  edition: 'paper',
  toggleEdition: () => {},
});

export function useEdition(): EditionContextValue {
  return useContext(EditionContext);
}

function readStoredEdition(): PrintEdition {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    return raw === 'night' ? 'night' : 'paper';
  } catch {
    return 'paper';
  }
}

export function EditionProvider({ children }: { children: React.ReactNode }) {
  const [edition, setEdition] = useState<PrintEdition>(() => readStoredEdition());

  useEffect(() => {
    document.documentElement.setAttribute('data-edition', edition);
  }, [edition]);

  const toggleEdition = useCallback((originEvent?: React.MouseEvent<HTMLElement>) => {
    const next: PrintEdition = edition === 'paper' ? 'night' : 'paper';

    const applyUpdate = () => {
      document.documentElement.setAttribute('data-edition', next);
      try {
        window.localStorage.setItem(STORAGE_KEY, next);
      } catch {
        // Ignore storage errors
      }
      setEdition(next);
    };

    const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const docWithVT = document as Document & {
      startViewTransition?: (cb: () => void) => { ready: Promise<void> };
    };

    if (!prefersReduced && typeof docWithVT.startViewTransition === 'function' && originEvent) {
      const rect = originEvent.currentTarget.getBoundingClientRect();
      const x = rect.left + rect.width / 2;
      const y = rect.top + rect.height / 2;
      const maxRadius = Math.hypot(
        Math.max(x, window.innerWidth - x),
        Math.max(y, window.innerHeight - y)
      );
      document.documentElement.style.setProperty('--vt-x', `${x}px`);
      document.documentElement.style.setProperty('--vt-y', `${y}px`);
      document.documentElement.style.setProperty('--vt-r', `${maxRadius}px`);
      docWithVT.startViewTransition(applyUpdate);
      return;
    }

    applyUpdate();
  }, [edition]);

  const value = useMemo<EditionContextValue>(
    () => ({ edition, toggleEdition }),
    [edition, toggleEdition]
  );

  return <EditionContext.Provider value={value}>{children}</EditionContext.Provider>;
}
