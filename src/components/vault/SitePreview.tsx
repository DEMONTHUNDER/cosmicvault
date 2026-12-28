interface SitePreviewProps {
  url: string;
  name: string;
  domain: string;
  rgb: string;
  className?: string;
}

/**
 * Zero-CLS, zero-ORB-error editorial preview surface.
 * Uses a crafted procedural mesh + browser chrome hairline + serif watermark
 * so every card renders instantaneously with zero HTTP 400 / broken image frames.
 */
export function SitePreview({ name, domain, rgb, className = '' }: SitePreviewProps) {
  const initial = (name.trim()[0] || domain[0] || 'V').toUpperCase();

  return (
    <div
      className={`cv-site-preview ${className}`}
      style={{ '--tool-rgb': rgb } as React.CSSProperties}
      data-cursor="OPEN ↗"
    >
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
    </div>
  );
}
