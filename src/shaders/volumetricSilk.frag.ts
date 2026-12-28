export const volumetricSilkFragmentShader = /* glsl */ `
  precision highp float;

  varying vec2 vUv;

  uniform float uTime;
  uniform vec2 uResolution;
  uniform float uEdition;       // 0.0 = Paper (#EFEAE0), 1.0 = Night (#07070A)
  uniform float uScrollProgress;
  uniform vec2 uTrail[16];
  uniform float uTrailStrength[16];
  uniform vec2 uRippleOrigin;
  uniform float uRippleTime;

  float hash21(vec2 p) {
    p = fract(p * vec2(127.1, 311.7));
    p += dot(p, p + 34.23);
    return fract(p.x * p.y);
  }

  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    float a = hash21(i);
    float b = hash21(i + vec2(1.0, 0.0));
    float c = hash21(i + vec2(0.0, 1.0));
    float d = hash21(i + vec2(1.0, 1.0));
    return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
  }

  float fbm(vec2 p) {
    float v = 0.0;
    float a = 0.5;
    mat2 m = mat2(0.80, 0.60, -0.60, 0.80);
    for (int i = 0; i < 5; i++) {
      v += a * noise(p);
      p = m * p * 2.02 + vec2(1.7, 9.2);
      a *= 0.5;
    }
    return v;
  }

  void main() {
    vec2 res = max(uResolution, vec2(1.0));
    vec2 aspect = vec2(res.x / res.y, 1.0);
    vec2 p = (vUv - 0.5) * aspect;

    float scrollEase = clamp(uScrollProgress, 0.0, 1.0);
    p.y *= mix(1.0, 1.38, scrollEase);
    p.y += scrollEase * 0.22;

    // 16-point trailing cursor displacement wake
    vec2 wakeWarp = vec2(0.0);
    float wakeEnergy = 0.0;
    for (int i = 0; i < 16; i++) {
      float s = uTrailStrength[i];
      if (s > 0.005) {
        vec2 tp = (uTrail[i] - 0.5) * aspect;
        vec2 d = p - tp;
        float dist2 = dot(d, d);
        float w = exp(-dist2 * 10.5) * s;
        wakeWarp += normalize(d + vec2(0.0001)) * w * 0.046;
        wakeEnergy += w;
      }
    }
    wakeEnergy = clamp(wakeEnergy * 0.78, 0.0, 1.0);

    // Expanding click pressure wave
    vec2 rp = (uRippleOrigin - 0.5) * aspect;
    float rDist = length(p - rp);
    float rWaveRadius = uRippleTime * 0.92;
    float rRing = exp(-pow((rDist - rWaveRadius) * 7.5, 2.0)) * exp(-uRippleTime * 1.45);
    vec2 rippleWarp = normalize(p - rp + vec2(0.0001)) * rRing * 0.085;

    vec2 q = p + wakeWarp + rippleWarp;
    float t = uTime * 0.11;

    // Multi-octave domain-warped FBM volumetric silk folds
    vec2 w1 = vec2(
      fbm(q * 1.35 + vec2(t * 0.55, -t * 0.35)),
      fbm(q * 1.35 + vec2(-t * 0.42, t * 0.48) + vec2(5.2, 1.3))
    );

    vec2 w2 = vec2(
      fbm(q * 1.65 + w1 * 1.85 + vec2(t * 0.25, t * 0.18) + vec2(1.7, 9.2)),
      fbm(q * 1.65 + w1 * 1.85 + vec2(-t * 0.22, -t * 0.32) + vec2(8.3, 2.8))
    );

    float h = fbm(q * 1.55 + w2 * 1.65);

    // Compute approximate surface normal for silky specular highlights
    float eps = 0.012;
    float hx = fbm((q + vec2(eps, 0.0)) * 1.55 + w2 * 1.65);
    float hy = fbm((q + vec2(0.0, eps)) * 1.55 + w2 * 1.65);
    vec3 normal = normalize(vec3((h - hx) * 7.5, (h - hy) * 7.5, 1.0));
    vec3 lightDir = normalize(vec3(-0.35, 0.55, 0.78));
    vec3 viewDir = vec3(0.0, 0.0, 1.0);
    vec3 halfVec = normalize(lightDir + viewDir);

    float diff = clamp(dot(normal, lightDir), 0.0, 1.0);
    float spec = pow(clamp(dot(normal, halfVec), 0.0, 1.0), 18.0);
    float shear = clamp(length(vec2(h - hx, h - hy)) * 22.0, 0.0, 1.0);

    // Paper Edition — Warm Archival Alabaster (#EFEAE0) + Sumi Watercolor Ink Clouds
    vec3 paperBase = vec3(0.9373, 0.9176, 0.8784);
    vec3 sumiWash = vec3(0.76, 0.74, 0.70);
    vec3 vermilionPaper = vec3(0.851, 0.220, 0.118);

    float cloud = smoothstep(0.28, 0.82, h);
    vec3 paperCol = mix(paperBase, sumiWash, cloud * 0.42);
    paperCol += vec3(0.06, 0.055, 0.045) * spec * 0.28;
    paperCol = mix(paperCol, vermilionPaper, smoothstep(0.55, 0.96, shear + wakeEnergy * 0.35) * 0.14);
    paperCol = mix(paperCol, vermilionPaper, rRing * 0.18);

    // Night Edition — Deep Obsidian (#07070A) + Liquid Silver Silk + Ember Shear Ridges
    vec3 nightBase = vec3(0.0275, 0.0275, 0.0392);
    vec3 obsidianFold = vec3(0.115, 0.118, 0.138);
    vec3 silverSilk = vec3(0.32, 0.33, 0.37);
    vec3 ember = vec3(0.933, 0.353, 0.235);

    vec3 nightCol = mix(nightBase, obsidianFold, cloud * (0.55 + diff * 0.45));
    nightCol += silverSilk * spec * 0.42;
    nightCol += ember * smoothstep(0.38, 0.94, shear + wakeEnergy * 0.62) * 0.44;
    nightCol += ember * rRing * 0.46;

    vec3 col = mix(paperCol, nightCol, uEdition);

    // Subtle film/paper grain to prevent banding
    float grain = (hash21(vUv * res * 0.6) - 0.5);
    col += grain * mix(0.022, 0.018, uEdition);

    // Calm vignette + smooth melt into canvas below
    vec3 targetBg = mix(vec3(0.9373, 0.9176, 0.8784), vec3(0.0431, 0.0431, 0.0549), uEdition);
    float bottomFade = smoothstep(0.0, 0.30, vUv.y);
    col = mix(targetBg, col, bottomFade * (1.0 - scrollEase * 0.68));

    gl_FragColor = vec4(col, 1.0);
  }
`;
