import { useState } from 'react';

interface InkMarkProps {
  name: string;
  domain: string;
}

function getMonogram(name: string, domain: string): string {
  const clean = name.replace(/[^a-zA-Z0-9\s]/g, '').trim();
  const words = clean.split(/\s+/).filter(Boolean);
  if (words.length >= 2) return (words[0][0] + words[1][0]).toUpperCase();
  if (words.length === 1 && words[0].length >= 1) return words[0].slice(0, 1).toUpperCase();
  return (domain[0] || 'V').toUpperCase();
}

export function InkMark({ name, domain }: InkMarkProps) {
  const [useSeal, setUseSeal] = useState(false);
  const src = `https://www.google.com/s2/favicons?domain=${encodeURIComponent(domain)}&sz=64`;
  const monogram = getMonogram(name, domain);

  return (
    <span className="cv-ink-mark" aria-hidden="true">
      {!useSeal ? (
        <img
          src={src}
          alt=""
          width={24}
          height={24}
          loading="lazy"
          decoding="async"
          onError={() => setUseSeal(true)}
          onLoad={(e) => {
            if (e.currentTarget.naturalWidth < 28) {
              setUseSeal(true);
            }
          }}
        />
      ) : (
        <span className="cv-ink-monogram">{monogram}</span>
      )}
    </span>
  );
}
