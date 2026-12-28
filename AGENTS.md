---
description: Creative engineering, motion architecture, modularity, and performance rules for CosmicVault
---

# Creative Engineering Rules — CosmicVault

1. **NO AI SLOP / NO GENERIC SAAS DEFAULTS:**
   - Never wrap cards, tags, icons, and buttons in repetitive `1px` rounded gray boxes.
   - Never use flat solid-white pill badges on every card.
   - Never use `transition-all duration-200` as the only motion language.

2. **REAL MOTION ARCHITECTURE:**
   - Use `Lenis` for smooth inertia scrolling synced with `GSAP ScrollTrigger` or `motion` scroll progress.
   - Every major hero visual or background MUST use GPU-accelerated rendering (Three.js / WebGL / custom GLSL fragment shaders or high-FPS Canvas 2D), pausing automatically via `IntersectionObserver` when off-screen.
   - Use spring physics (`cubic-bezier(0.22, 1, 0.36, 1)` or spring stiffness/damping) and pointer-velocity reaction on interactive surfaces.

3. **MODULAR STUDIO FILE STRUCTURE:**
   - Split shaders (`*.frag` / `*.vert`), 3D scenes, scroll choreography hooks, pigment extraction utilities, and tactile UI components into small, dedicated files (aim for clean studio-grade separation, never 800-line monolithic page files).

4. **EDITORIAL CONTRAST & SCALE:**
   - Use bold scale tension: oversized display typography (`-0.04em` to `-0.05em` tracking) contrasted against crisp monospace micro-telemetry (`tabular-nums`).
   - Rest states must be calm and uncluttered; reveal secondary controls and living brand color (`--brand-rgb`) dynamically on hover, drag, or focus.

5. **PERFORMANCE FLOOR:**
   - Strict virtualization (`@tanstack/react-virtual`) for the 20,400-item directory.
   - GPU-composited animations only (`transform`, `opacity`, WebGL uniforms). Full `prefers-reduced-motion` support.
