import { useEffect, useMemo, useRef, useState } from 'react';
import { Minus, Plus, RotateCcw } from 'lucide-react';
import type { TopicDef, VaultItem } from '../../types/vault';
import { getToolPigmentRgb } from '../../lib/toolPigment';
import { useEdition } from '../motion/EditionProvider';
import { playGlass, playTick } from '../../lib/sound';
import { scoreItemRank } from '../../lib/vaultData';

interface SpatialAtlasProps {
  topics: TopicDef[];
  items: VaultItem[];
  sfwOnly: boolean;
  activeTopic: string;
  onSelectTopic: (topicId: string) => void;
  onQuickLook: (item: VaultItem) => void;
  onOpenInSpread: (topicId: string) => void;
}

interface DomainNode {
  id: string;
  label: string;
  count: number;
  x: number;
  y: number;
  radius: number;
  rgb: string;
  top3: VaultItem[];
  stars: Array<{ ang: number; dist: number; size: number }>;
}

interface ToolNode {
  item: VaultItem;
  x: number;
  y: number;
  radius: number;
  rgb: string;
}

export function SpatialAtlas({
  topics,
  items,
  sfwOnly,
  activeTopic,
  onSelectTopic,
  onQuickLook,
  onOpenInSpread,
}: SpatialAtlasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const { edition } = useEdition();
  const editionRef = useRef(edition);

  const focusedTopicId = activeTopic !== 'all' ? activeTopic : null;
  const [hoveredDomain, setHoveredDomain] = useState<{ node: DomainNode; sx: number; sy: number } | null>(null);
  const [hoveredTool, setHoveredTool] = useState<{ node: ToolNode; sx: number; sy: number } | null>(null);

  const camRef = useRef({ x: 0, y: 0, zoom: 1, tx: 0, ty: 0, tZoom: 1 });
  const focusedRef = useRef<string | null>(focusedTopicId);
  const hoveredToolRef = useRef<ToolNode | null>(null);

  useEffect(() => {
    editionRef.current = edition;
  }, [edition]);

  useEffect(() => {
    focusedRef.current = focusedTopicId;
    camRef.current.tx = 0;
    camRef.current.ty = 0;
    camRef.current.tZoom = focusedTopicId ? 1.05 : (canvasRef.current && canvasRef.current.clientWidth < 520 ? 0.48 : canvasRef.current && canvasRef.current.clientWidth < 860 ? 0.72 : 1);
    setHoveredDomain(null);
    setHoveredTool(null);
    hoveredToolRef.current = null;
  }, [focusedTopicId]);

  const domainTopics = useMemo(
    () => topics.filter((t) => t.id !== 'all' && (!sfwOnly || !t.nsfw)),
    [topics, sfwOnly]
  );

  // Build deterministic orbital layout for all domains
  const domainNodes = useMemo<DomainNode[]>(() => {
    const byTopic = new Map<string, VaultItem[]>();
    for (const it of items) {
      const list = byTopic.get(it.topic);
      if (list) list.push(it);
      else byTopic.set(it.topic, [it]);
    }
    const maxCount = Math.max(1, ...domainTopics.map((t) => byTopic.get(t.id)?.length || 1));

    return domainTopics.map((topic, idx) => {
      const list = byTopic.get(topic.id) || [];
      const top3 = [...list].sort((a, b) => scoreItemRank(b) - scoreItemRank(a)).slice(0, 3);
      const ringIdx = idx < 5 ? 0 : 1;
      const countInRing = ringIdx === 0 ? Math.min(5, domainTopics.length) : Math.max(1, domainTopics.length - 5);
      const posInRing = ringIdx === 0 ? idx : idx - 5;
      const angle = (posInRing / countInRing) * Math.PI * 2 - Math.PI / 2 + (ringIdx === 1 ? 0.35 : 0);
      const orbitDist = ringIdx === 0 ? 172 : 308;
      const rScale = Math.sqrt(Math.max(1, list.length) / maxCount);

      const stars = Array.from({ length: Math.min(26, Math.max(8, Math.round(list.length / 80))) }, (_, si) => ({
        ang: (si / 26) * Math.PI * 2 + (idx * 0.7),
        dist: 38 + rScale * 26 + ((si * 17) % 34),
        size: si % 3 === 0 ? 2.1 : 1.3,
      }));

      return {
        id: topic.id,
        label: topic.shortLabel,
        count: list.length,
        x: Math.cos(angle) * orbitDist,
        y: Math.sin(angle) * orbitDist * 0.76,
        radius: 34 + rScale * 22,
        rgb: topic.accentRgb,
        top3,
        stars,
      };
    });
  }, [domainTopics, items]);

  // Build cluster tool nodes when diving into a single domain
  const toolNodes = useMemo<ToolNode[]>(() => {
    if (!focusedTopicId) return [];
    const domainNode = domainNodes.find((d) => d.id === focusedTopicId);
    if (!domainNode) return [];

    const pool = items
      .filter((it) => it.topic === focusedTopicId)
      .sort((a, b) => scoreItemRank(b) - scoreItemRank(a))
      .slice(0, 64);

    return pool.map((it, idx) => {
      const goldenAngle = idx * 2.3999632;
      const dist = 26 + Math.sqrt(idx + 1) * 32;
      return {
        item: it,
        x: Math.cos(goldenAngle) * dist,
        y: Math.sin(goldenAngle) * dist * 0.84,
        radius: idx < 3 ? 11 : idx < 12 ? 8 : 5.5,
        rgb: getToolPigmentRgb(it.domain || it.name),
      };
    });
  }, [focusedTopicId, domainNodes, items]);

  const focusedDomain = useMemo(
    () => domainNodes.find((d) => d.id === focusedTopicId) || null,
    [domainNodes, focusedTopicId]
  );

  // Refs for animation loop access
  const domainNodesRef = useRef(domainNodes);
  const toolNodesRef = useRef(toolNodes);
  useEffect(() => {
    domainNodesRef.current = domainNodes;
  }, [domainNodes]);
  useEffect(() => {
    toolNodesRef.current = toolNodes;
  }, [toolNodes]);

  const resetCamera = () => {
    playTick();
    onSelectTopic('all');
    camRef.current.tx = 0;
    camRef.current.ty = 0;
    camRef.current.tZoom = 1;
  };

  const adjustZoom = (factor: number) => {
    playTick();
    const cam = camRef.current;
    cam.tZoom = Math.max(0.65, Math.min(3.5, cam.tZoom * factor));
  };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let width = 0;
    let height = 0;
    let rafId: number | null = null;
    let dragging = false;
    let movedDist = 0;
    let lastX = 0;
    let lastY = 0;
    let t = 0;

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = canvas.clientWidth || 1000;
      height = canvas.clientHeight || 580;
      canvas.width = Math.max(1, Math.floor(width * dpr));
      canvas.height = Math.max(1, Math.floor(height * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      if (!focusedRef.current) {
        const autoZoom = width < 520 ? 0.48 : width < 860 ? 0.72 : 0.92;
        camRef.current.zoom = autoZoom;
        camRef.current.tZoom = autoZoom;
      }
    };
    resize();

    const screenToWorld = (sx: number, sy: number) => {
      const cam = camRef.current;
      return {
        x: (sx - width / 2) / cam.zoom + cam.x,
        y: (sy - height / 2) / cam.zoom + cam.y,
      };
    };

    const onPointerDown = (e: PointerEvent) => {
      dragging = true;
      movedDist = 0;
      lastX = e.clientX;
      lastY = e.clientY;
      canvas.style.cursor = 'grabbing';
      try {
        canvas.setPointerCapture(e.pointerId);
      } catch {
        // Safe fallback
      }
    };

    const onPointerMove = (e: PointerEvent) => {
      const rect = canvas.getBoundingClientRect();
      const sx = e.clientX - rect.left;
      const sy = e.clientY - rect.top;

      if (dragging) {
        const dx = e.clientX - lastX;
        const dy = e.clientY - lastY;
        lastX = e.clientX;
        lastY = e.clientY;
        movedDist += Math.hypot(dx, dy);
        camRef.current.tx -= dx / camRef.current.zoom;
        camRef.current.ty -= dy / camRef.current.zoom;
        return;
      }

      const w = screenToWorld(sx, sy);
      if (focusedRef.current) {
        let hit: ToolNode | null = null;
        for (const tn of toolNodesRef.current) {
          if (Math.hypot(w.x - tn.x, w.y - tn.y) <= tn.radius + 9 / camRef.current.zoom) {
            hit = tn;
            break;
          }
        }
        setHoveredDomain(null);
        hoveredToolRef.current = hit;
        setHoveredTool(hit ? { node: hit, sx, sy } : null);
        canvas.style.cursor = hit ? 'pointer' : 'grab';
      } else {
        let hit: DomainNode | null = null;
        for (const dn of domainNodesRef.current) {
          if (Math.hypot(w.x - dn.x, w.y - dn.y) <= dn.radius + 10) {
            hit = dn;
            break;
          }
        }
        setHoveredTool(null);
        setHoveredDomain(hit ? { node: hit, sx, sy } : null);
        canvas.style.cursor = hit ? 'pointer' : 'grab';
      }
    };

    const onPointerUp = (e: PointerEvent) => {
      if (!dragging) return;
      dragging = false;
      canvas.style.cursor = 'grab';
      if (movedDist > 6) return; // Was a pan drag, not a click

      const rect = canvas.getBoundingClientRect();
      const w = screenToWorld(e.clientX - rect.left, e.clientY - rect.top);

      if (focusedRef.current) {
        for (const tn of toolNodesRef.current) {
          if (Math.hypot(w.x - tn.x, w.y - tn.y) <= tn.radius + 10 / camRef.current.zoom) {
            playGlass();
            onQuickLook(tn.item);
            return;
          }
        }
      } else {
        for (const dn of domainNodesRef.current) {
          if (Math.hypot(w.x - dn.x, w.y - dn.y) <= dn.radius + 12) {
            playGlass();
            onSelectTopic(dn.id);
            setHoveredDomain(null);
            return;
          }
        }
      }
    };

    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      e.stopPropagation();
      const factor = e.deltaY > 0 ? 0.9 : 1.12;
      const cam = camRef.current;
      cam.tZoom = Math.max(0.4, Math.min(3.5, cam.tZoom * factor));
    };

    const render = () => {
      if (document.hidden) {
        rafId = requestAnimationFrame(render);
        return;
      }

      const cam = camRef.current;
      cam.x += (cam.tx - cam.x) * 0.12;
      cam.y += (cam.ty - cam.y) * 0.12;
      cam.zoom += (cam.tZoom - cam.zoom) * 0.12;
      t += 0.012;

      const isNight = editionRef.current === 'night';
      const inkRgb = isNight ? '236, 231, 221' : '20, 20, 22';
      const accent = isNight ? '#EE5A3C' : '#D9381E';
      const bg = isNight ? '#07070A' : '#EFEAE0';

      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, width, height);

      // Subtle atmospheric center glow
      const glow = ctx.createRadialGradient(width / 2, height / 2, 20, width / 2, height / 2, Math.max(width, height) * 0.55);
      glow.addColorStop(0, isNight ? 'rgba(238,90,60,0.06)' : 'rgba(20,20,22,0.035)');
      glow.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, width, height);

      ctx.save();
      ctx.translate(width / 2, height / 2);
      ctx.scale(cam.zoom, cam.zoom);
      ctx.translate(-cam.x, -cam.y);

      if (!focusedRef.current) {
        // Draw orbital reference rings
        ctx.strokeStyle = `rgba(${inkRgb}, 0.055)`;
        ctx.lineWidth = 1 / cam.zoom;
        ctx.beginPath();
        ctx.ellipse(0, 0, 172, 172 * 0.76, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.beginPath();
        ctx.ellipse(0, 0, 308, 308 * 0.76, 0, 0, Math.PI * 2);
        ctx.stroke();

        // Draw delicate radial constellation threads
        ctx.strokeStyle = `rgba(${inkRgb}, 0.06)`;
        ctx.beginPath();
        for (const dn of domainNodesRef.current) {
          ctx.moveTo(0, 0);
          ctx.lineTo(dn.x, dn.y);
        }
        ctx.stroke();

        // Draw domain orbs + orbiting star clouds
        for (const dn of domainNodesRef.current) {
          const breathe = Math.sin(t * 1.4 + dn.x * 0.02) * 2.5;
          const r = dn.radius + breathe * 0.4;

          // Star cloud
          ctx.fillStyle = `rgba(${inkRgb}, 0.25)`;
          for (const st of dn.stars) {
            const sa = st.ang + t * 0.14;
            ctx.beginPath();
            ctx.arc(dn.x + Math.cos(sa) * st.dist, dn.y + Math.sin(sa) * st.dist * 0.8, st.size / cam.zoom, 0, Math.PI * 2);
            ctx.fill();
          }

          // Orb radial halo
          const orbGrad = ctx.createRadialGradient(dn.x, dn.y, r * 0.2, dn.x, dn.y, r * 1.85);
          orbGrad.addColorStop(0, `rgba(${dn.rgb}, 0.26)`);
          orbGrad.addColorStop(1, 'rgba(0,0,0,0)');
          ctx.fillStyle = orbGrad;
          ctx.beginPath();
          ctx.arc(dn.x, dn.y, r * 1.85, 0, Math.PI * 2);
          ctx.fill();

          // Orb body
          ctx.beginPath();
          ctx.arc(dn.x, dn.y, r, 0, Math.PI * 2);
          ctx.fillStyle = isNight ? 'rgba(18,18,24,0.88)' : 'rgba(246,242,234,0.92)';
          ctx.fill();
          ctx.strokeStyle = `rgba(${dn.rgb}, 0.72)`;
          ctx.lineWidth = 1.4 / cam.zoom;
          ctx.stroke();

          // Label + count — auto-fit font so text NEVER touches or crosses ring border
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          const baseFs = 11.2 / Math.sqrt(cam.zoom);
          ctx.font = `600 ${baseFs}px "Plus Jakarta Sans", sans-serif`;
          const maxTextW = r * 1.62;
          const measuredW = ctx.measureText(dn.label).width;
          const fitFs = measuredW > maxTextW ? baseFs * (maxTextW / measuredW) : baseFs;
          ctx.fillStyle = isNight ? '#ECE7DD' : '#141416';
          ctx.font = `600 ${fitFs.toFixed(2)}px "Plus Jakarta Sans", sans-serif`;
          ctx.fillText(dn.label, dn.x, dn.y - 5);
          ctx.fillStyle = accent;
          ctx.font = `500 ${9.2 / Math.sqrt(cam.zoom)}px "JetBrains Mono", monospace`;
          ctx.fillText(dn.count.toLocaleString(), dn.x, dn.y + 10);
        }
      } else {
        // Focused Domain Tool Cluster with Zoom-Based LOD & Label Collision Avoidance
        const hoveredTn = hoveredToolRef.current;
        ctx.strokeStyle = `rgba(${inkRgb}, 0.075)`;
        ctx.lineWidth = 1 / cam.zoom;
        ctx.beginPath();
        for (const tn of toolNodesRef.current) {
          ctx.moveTo(0, 0);
          ctx.lineTo(tn.x, tn.y);
        }
        ctx.stroke();

        // Highlight tether for hovered node
        if (hoveredTn) {
          ctx.strokeStyle = accent;
          ctx.lineWidth = 1.4 / cam.zoom;
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.lineTo(hoveredTn.x, hoveredTn.y);
          ctx.stroke();
        }

        // Bounding-box collision registry in screen space so no two labels ever overlap
        const placedBoxes: Array<{ x1: number; y1: number; x2: number; y2: number }> = [];
        const maxAutoLabels = cam.zoom > 2.2 ? 42 : cam.zoom > 1.6 ? 20 : 7;

        for (let i = 0; i < toolNodesRef.current.length; i++) {
          const tn = toolNodesRef.current[i];
          const isHover = hoveredTn?.item.url === tn.item.url;
          const drawR = isHover ? tn.radius * 1.45 : tn.radius;

          ctx.beginPath();
          ctx.arc(tn.x, tn.y, drawR, 0, Math.PI * 2);
          ctx.fillStyle = isHover ? accent : `rgba(${tn.rgb}, ${i < 12 ? 0.88 : 0.48})`;
          ctx.fill();

          if (i < maxAutoLabels || isHover) {
            const label = tn.item.name.length > 18 ? `${tn.item.name.slice(0, 17)}…` : tn.item.name;
            const fontSize = 10.5 / Math.sqrt(cam.zoom);
            ctx.font = `${isHover ? 600 : 500} ${fontSize}px "Plus Jakarta Sans", sans-serif`;
            const tw = ctx.measureText(label).width;
            const lx = tn.x + drawR + 6;
            const ly = tn.y;
            const box = {
              x1: lx - 2,
              y1: ly - fontSize * 0.72,
              x2: lx + tw + 4,
              y2: ly + fontSize * 0.72,
            };

            const collides = !isHover && placedBoxes.some(
              (b) => !(box.x2 < b.x1 || box.x1 > b.x2 || box.y2 < b.y1 || box.y1 > b.y2)
            );

            if (!collides) {
              placedBoxes.push(box);
              ctx.textAlign = 'left';
              ctx.textBaseline = 'middle';
              ctx.fillStyle = isHover ? accent : `rgba(${inkRgb}, ${i < 8 ? 0.94 : 0.7})`;
              ctx.fillText(label, lx, ly);
            }
          }
        }
      }

      ctx.restore();
      rafId = requestAnimationFrame(render);
    };

    window.addEventListener('resize', resize, { passive: true });
    canvas.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('pointerup', onPointerUp);
    canvas.addEventListener('wheel', onWheel, { passive: false });
    canvas.style.cursor = 'grab';

    rafId = requestAnimationFrame(render);

    return () => {
      if (rafId !== null) cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
      canvas.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      canvas.removeEventListener('wheel', onWheel);
    };
  }, [onQuickLook]);

  return (
    <div className="cv-atlas-stage" data-lenis-prevent>
      <canvas
        ref={canvasRef}
        className="cv-atlas-canvas"
        data-cursor="DRAG · ZOOM"
        aria-label="Interactive Spatial Atlas"
      />

      {/* Top-Left Breadcrumb Pill */}
      <div className="cv-atlas-crumb">
        <button type="button" onClick={resetCamera}>
          Atlas
        </button>
        <span>/</span>
        <strong>{focusedDomain ? focusedDomain.label : 'All Domains'}</strong>
        {focusedDomain && (
          <button
            type="button"
            className="cv-atlas-open-spread"
            onClick={() => {
              playTick();
              onOpenInSpread(focusedDomain.id);
            }}
          >
            Open in Spread ↗
          </button>
        )}
      </div>

      {/* Top-Right Zoom HUD */}
      <div className="cv-atlas-hud">
        <button type="button" onClick={() => adjustZoom(1.25)} aria-label="Zoom in">
          <Plus size={14} strokeWidth={1.8} />
        </button>
        <button type="button" onClick={() => adjustZoom(0.8)} aria-label="Zoom out">
          <Minus size={14} strokeWidth={1.8} />
        </button>
        <button type="button" onClick={resetCamera} aria-label="Reset camera">
          <RotateCcw size={13} strokeWidth={1.8} />
        </button>
      </div>

      {/* Bottom-Left Subtle Hint */}
      <div className="cv-atlas-hint">
        {focusedDomain
          ? 'Drag to pan · Scroll to zoom · Click any tool node for Quick-Look'
          : 'Drag to pan · Scroll to zoom · Click cluster to dive'}
      </div>

      {/* Magnetic Hover Glass Tooltip */}
      {hoveredDomain && (
        <div
          className="cv-atlas-tooltip"
          style={{
            left: Math.min(window.innerWidth - 260, hoveredDomain.sx + 18),
            top: Math.max(18, hoveredDomain.sy - 12),
          }}
        >
          <div className="cv-atlas-tt-head">
            <strong>{hoveredDomain.node.label}</strong>
            <span className="tabular-nums">{hoveredDomain.node.count.toLocaleString()} tools</span>
          </div>
          {hoveredDomain.node.top3.map((it) => (
            <div key={it.url} className="cv-atlas-tt-item">
              {it.name} <span>{it.domain}</span>
            </div>
          ))}
        </div>
      )}

      {hoveredTool && (
        <div
          className="cv-atlas-tooltip"
          style={{
            left: Math.min(window.innerWidth - 260, hoveredTool.sx + 18),
            top: Math.max(18, hoveredTool.sy - 12),
          }}
        >
          <div className="cv-atlas-tt-head">
            <strong>{hoveredTool.node.item.name}</strong>
          </div>
          <div className="cv-atlas-tt-item">{hoveredTool.node.item.domain}</div>
          <div className="cv-atlas-tt-sub">Click to Quick-Look</div>
        </div>
      )}
    </div>
  );
}
