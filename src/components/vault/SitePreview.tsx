import { useState } from 'react';

interface SitePreviewProps {
  url: string;
  name: string;
  domain: string;
  rgb: string;
  className?: string;
}

export function SitePreview({ url, name, domain, rgb, className = '' }: SitePreviewProps) {
  const [loaded, setLoaded] = useState(false);
  const [errored, setErrored] = useState(false);

  const thumbUrl = `https://image.thum.io/get/width/640/crop/400/noanimate/${encodeURIComponent(url)}`;
  const initial = (name.trim()[0] || domain[0] || 'V').toUpperCase();

  return (
    <div
      className={`cv-site-preview ${loaded && !errored ? 'is-loaded' : ''} ${className}`}
      style={{ '--tool-rgb': rgb } as React.CSSProperties}
      data-cursor="OPEN ↗"
    >
      {/* Crafted Procedural Fallback (visible while loading or if blocked) */}
      <div className="cv-sp-fallback" aria-hidden="true">
        <div className="cv-sp-mesh" />
        <div className="cv-sp-chrome">
          <span className="cv-sp-dots">
            <i />
            <i />
            <i />
          </span>
          <span className="cv-sp-host">{domain}</span>
        </div>
        <span className="cv-sp-watermark">{initial}</span>
      </div>

      {!errored && (
        <img
          src={thumbUrl}
          alt={`${name} live preview`}
          loading="lazy"
          decoding="async"
          className="cv-sp-img"
          onLoad={() => setLoaded(true)}
          onError={() => setErrored(true)}
        />
      )}
    </div>
  );
}
