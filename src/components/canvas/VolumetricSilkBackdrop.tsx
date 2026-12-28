import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { volumetricSilkVertexShader } from '../../shaders/volumetricSilk.vert';
import { volumetricSilkFragmentShader } from '../../shaders/volumetricSilk.frag';
import { useEdition } from '../motion/EditionProvider';
import { playRipple } from '../../lib/sound';

const TRAIL_LEN = 16;

interface VolumetricSilkBackdropProps {
  hostRef: React.RefObject<HTMLElement | null>;
  scrollProgressRef: React.MutableRefObject<number>;
  onInteract?: () => void;
}

export function VolumetricSilkBackdrop({
  hostRef,
  scrollProgressRef,
  onInteract,
}: VolumetricSilkBackdropProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const { edition } = useEdition();
  const editionTargetRef = useRef<number>(edition === 'night' ? 1 : 0);
  const onInteractRef = useRef(onInteract);

  useEffect(() => {
    editionTargetRef.current = edition === 'night' ? 1 : 0;
  }, [edition]);

  useEffect(() => {
    onInteractRef.current = onInteract;
  }, [onInteract]);

  useEffect(() => {
    const container = containerRef.current;
    const host = hostRef.current;
    if (!container || !host) return;

    const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: false,
        alpha: false,
        powerPreference: 'high-performance',
        depth: false,
        stencil: false,
      });
    } catch {
      return;
    }

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setClearColor(editionTargetRef.current > 0.5 ? 0x07070a : 0xefeae0, 1);
    renderer.domElement.setAttribute('aria-hidden', 'true');
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

    const trailPoints = Array.from({ length: TRAIL_LEN }, () => new THREE.Vector2(0.5, 0.5));
    const trailStrengths = new Array<number>(TRAIL_LEN).fill(0);

    const uniforms = {
      uTime: { value: 0 },
      uResolution: { value: new THREE.Vector2(1, 1) },
      uEdition: { value: editionTargetRef.current },
      uScrollProgress: { value: 0 },
      uTrail: { value: trailPoints },
      uTrailStrength: { value: trailStrengths },
      uRippleOrigin: { value: new THREE.Vector2(0.5, 0.5) },
      uRippleTime: { value: 99 },
    };

    const geometry = new THREE.PlaneGeometry(2, 2);
    const material = new THREE.ShaderMaterial({
      vertexShader: volumetricSilkVertexShader,
      fragmentShader: volumetricSilkFragmentShader,
      uniforms,
      depthWrite: false,
      depthTest: false,
    });
    scene.add(new THREE.Mesh(geometry, material));

    const updateSize = () => {
      const w = host.clientWidth || window.innerWidth;
      const h = host.clientHeight || window.innerHeight;
      renderer.setSize(w, h, false);
      uniforms.uResolution.value.set(w, h);
    };
    updateSize();

    let trailCursor = 0;
    let lastEmitTime = 0;
    let hasInteracted = false;
    let currentEdition = editionTargetRef.current;
    let currentScroll = 0;
    let rippleTime = 99;

    const markInteracted = () => {
      if (!hasInteracted) {
        hasInteracted = true;
        onInteractRef.current?.();
      }
    };

    const onPointerMove = (e: PointerEvent) => {
      const rect = host.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      const nx = THREE.MathUtils.clamp((e.clientX - rect.left) / rect.width, 0, 1);
      const ny = THREE.MathUtils.clamp(1.0 - (e.clientY - rect.top) / rect.height, 0, 1);

      const now = performance.now();
      if (now - lastEmitTime >= 22) {
        lastEmitTime = now;
        trailPoints[trailCursor].set(nx, ny);
        trailStrengths[trailCursor] = 1.0;
        trailCursor = (trailCursor + 1) % TRAIL_LEN;
      }
      markInteracted();
    };

    const onClick = (e: MouseEvent) => {
      if ((e.target as HTMLElement).closest('input, button, a, .cv-hero-dropdown')) return;
      const rect = host.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      const nx = THREE.MathUtils.clamp((e.clientX - rect.left) / rect.width, 0, 1);
      const ny = THREE.MathUtils.clamp(1.0 - (e.clientY - rect.top) / rect.height, 0, 1);
      uniforms.uRippleOrigin.value.set(nx, ny);
      rippleTime = 0.0;
      playRipple();
      markInteracted();
    };

    let isVisible = true;
    let isHidden = document.hidden;
    let rafId: number | null = null;
    const clock = new THREE.Clock();

    const stopLoop = () => {
      if (rafId !== null) {
        cancelAnimationFrame(rafId);
        rafId = null;
      }
    };

    const tick = () => {
      if (!isVisible || isHidden) {
        rafId = null;
        return;
      }

      const dt = Math.min(clock.getDelta(), 0.05);
      uniforms.uTime.value += dt;

      currentEdition = THREE.MathUtils.lerp(currentEdition, editionTargetRef.current, 0.14);
      currentScroll = THREE.MathUtils.lerp(currentScroll, scrollProgressRef.current, 0.1);
      uniforms.uEdition.value = currentEdition;
      uniforms.uScrollProgress.value = currentScroll;

      // Decay trailing ring buffer smoothly
      for (let i = 0; i < TRAIL_LEN; i++) {
        trailStrengths[i] *= 0.945;
      }

      if (rippleTime < 6.0) {
        rippleTime += dt;
        uniforms.uRippleTime.value = rippleTime;
      }

      renderer.render(scene, camera);
      rafId = requestAnimationFrame(tick);
    };

    const startLoop = () => {
      if (prefersReduced || rafId !== null || !isVisible || isHidden) return;
      clock.getDelta();
      rafId = requestAnimationFrame(tick);
    };

    const observer = new IntersectionObserver(
      (entries) => {
        isVisible = Boolean(entries[0]?.isIntersecting);
        if (isVisible) startLoop();
        else stopLoop();
      },
      { threshold: 0.01 }
    );
    observer.observe(host);

    const onVisibility = () => {
      isHidden = document.hidden;
      if (isHidden) stopLoop();
      else startLoop();
    };

    window.addEventListener('resize', updateSize, { passive: true });
    host.addEventListener('pointermove', onPointerMove, { passive: true });
    host.addEventListener('click', onClick);
    document.addEventListener('visibilitychange', onVisibility);

    // Draw initial serene silk frame
    uniforms.uTime.value = 3.2;
    renderer.render(scene, camera);
    startLoop();

    return () => {
      stopLoop();
      observer.disconnect();
      window.removeEventListener('resize', updateSize);
      host.removeEventListener('pointermove', onPointerMove);
      host.removeEventListener('click', onClick);
      document.removeEventListener('visibilitychange', onVisibility);
      geometry.dispose();
      material.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [hostRef, scrollProgressRef]);

  return <div ref={containerRef} className="cv-silk-backdrop" aria-hidden="true" />;
}
