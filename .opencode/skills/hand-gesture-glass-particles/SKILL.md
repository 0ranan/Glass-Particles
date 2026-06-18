---
name: hand-gesture-glass-particles
description: Use when working on this project's real-time interactive 3D glass particle system — Three.js InstancedMesh glass-refraction ShaderMaterial driven by MediaPipe HandLandmarker two-hand gestures. Covers module layout, the GLSL3 glass shader, hand tracking, gesture-to-scale mapping, procedural cube-map environment, and known pitfalls (THREE.GLSL3 output color space, Timer import, MediaPipe ROI/dispose).
---

# Hand-Gesture Glass Particles — Technical Reference

Real-time interactive 3D particle system: a webcam tracks both hands, the
distance between the two palms controls particle scaling, and each particle is
a glass sphere rendered with a custom refraction `ShaderMaterial`.

## Stack (pinned)

- `three@0.184.0` — rendering, `InstancedMesh`, `ShaderMaterial` (GLSL3)
- `@mediapipe/tasks-vision@0.10.35` — `HandLandmarker`, `FilesetResolver`
- `lil-gui@0.21.0` — live tuning panel
- `vite@8.0.16` + `vite-plugin-glsl@1.6.0` — dev/build, `.glsl` imports as strings

Run: `npm run dev` (opens `localhost:5173`). Build: `npm run build`.

## Module map (`src/`)

| File | Responsibility |
| --- | --- |
| `main.js` | Orchestration. Init modules, lil-gui, start button, rAF loop: `detect → setDistance → update scale → particles.update → render → overlay.draw`. |
| `scene.js` | `createScene(canvas)` → renderer (sRGB, ACES tone map), camera, `OrbitControls`, lights, resize handler. |
| `env.js` | `createEnvironment(renderer)` → procedural gradient sky + glowing color blobs baked once via `CubeCamera` into `WebGLCubeRenderTarget`; returns `{ envMap, dispose }`. Zero external assets. |
| `glassMaterial.js` | `createGlassMaterial(envMap)` → `ShaderMaterial` with `glslVersion: THREE.GLSL3` and glass uniforms. |
| `shaders/glass.vert.glsl` | Instance world transform; outputs world normal + view dir. |
| `shaders/glass.frag.glsl` | Per-channel `refract()` (dispersion) + `reflect()`, Schlick Fresnel mix, glass tint, manual linear→sRGB. |
| `particles.js` | `createParticles(envMap, count=2000)` → `InstancedMesh` of icospheres; spherical-shell layout; `update(dt, gestureScale)` does spin + sine drift + scale, writes instance matrices. |
| `handTracking.js` | `HandTracker`: `init()` (CDN wasm + model), `startCamera(videoEl)`, `detect()` → updates `result` and `handsDistance` (normalized palm-to-palm distance, `null` when <2 hands). |
| `gestureMapper.js` | `GestureMapper`: `setDistance(d)` maps distance→target scale; `update()` exponential smoothing. Holds last value when `d == null`. |
| `overlay.js` | `Overlay`: draws video-frame skeleton (21 landmarks) on the preview canvas. |

## How the pieces connect

1. `main.js` builds scene + env, then `createParticles(env.envMap)` so the glass
   shader samples the baked cube map.
2. Start button: `tracker.init()` → `tracker.startCamera(video)` → reveal GUI.
3. Per frame: `tracker.detect()` sets `handsDistance`; `mapper.setDistance(...)`
   updates target; `mapper.update()` returns smoothed scale; `particles.update(dt, scale)`.

## Glass refraction shader (the core effect)

- Vertex: `modelMatrix * instanceMatrix` for world position; world normal via
  `mat3(modelInstance) * normal`; view dir = `cameraPosition - worldPos`.
- Fragment: three IORs offset by `uDispersion` → three `refract()` calls, sample
  cube map R/G/B separately for chromatic aberration; `reflect()` for reflection;
  Schlick Fresnel (`pow(1 - cosTheta, uFresnelPower)`) blends refraction↔reflection;
  add `uTint` and edge highlight.
- Uniforms (tunable in GUI): `uIor`, `uDispersion`, `uFresnelPower`,
  `uReflectivity`, `uTint`, `uTintStrength`.

## Gesture → scale mapping

- Palm center = mean of landmarks `[0,5,9,13,17]` per hand.
- `handsDistance` = 2D Euclidean distance between the two palm centers (normalized 0–1).
- Map `[minDist, maxDist] → [minScale, maxScale]` (defaults 0.1–0.7 → 0.3×–3×),
  then exponential smoothing (`smoothing` default 0.12).

## Known pitfalls (already handled — keep handled)

- **GLSL3 output color space**: with `THREE.GLSL3` the fragment output is a custom
  `out vec4 fragColor`, so `#include <colorspace_fragment>` (which references
  `gl_FragColor`) does NOT compile. Use the manual branchless linear→sRGB
  conversion in `glass.frag.glsl`. Do not reintroduce the include.
- **Timer import**: `THREE.Clock` is deprecated in r184. Import `Timer` from
  `'three'` (it is exported from the main entry), NOT from `three/addons/...`.
- **MediaPipe ROI error**: `detectForVideo` throws `roi width/height must be > 0`
  if the video has no valid frame yet. Guard in `detect()` with
  `readyState >= 2 && videoWidth > 0 && videoHeight > 0`, and wrap the call in
  try/catch so a single bad frame never halts rendering.
- **Gesture mapper div-by-zero**: GUI sliders for `minDist`/`maxDist` can overlap.
  Normalize with min/max and clamp the span (`Math.max(span, 1e-3)`) to avoid
  `NaN` propagating into instance matrices (which makes particles vanish permanently).
- **Camera/secure context**: `getUserMedia` requires `localhost` or HTTPS. Preview
  is CSS-mirrored (`scaleX(-1)`) for a selfie view.
- **Cleanup**: `HandTracker.dispose`, `particles.dispose`, `env.dispose` exist but
  are not wired to teardown; fine for a single-page demo. Hook into `beforeunload`
  if adding SPA navigation/HMR stability.

## Conventions

- ES modules, named factory functions returning `{ ... }` objects (not classes)
  except for the stateful `HandTracker`/`GestureMapper`/`Overlay`.
- Shaders live in `src/shaders/*.glsl`, imported via `vite-plugin-glsl`.
- Reusable scratch math objects (`_m`, `_q`, `_pos`, …) are module-level to avoid
  per-frame allocation in `particles.js`.
