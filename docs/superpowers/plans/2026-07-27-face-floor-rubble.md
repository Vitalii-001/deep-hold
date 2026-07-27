# Face-Floor Rubble Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Spec:** `docs/superpowers/specs/2026-07-27-face-floor-rubble-design.md`

**Goal:** Once the first miner breaks the starting rubble, the dig face floor carries a permanent scatter of broken stone, tinted to the current mine layer, slowly shuffling, throwing pick-synced chips left-up-right.

**Architecture:** Presentation only. The existing `Boulder` SVG is extracted from `RubblePile.tsx` into its own module and its fills become CSS custom properties (defaulting to today's grey, so the starting pile is untouched). A new `FaceRubble` component draws an authored scatter of those boulders inside `.mine-activity-layer` — the element already anchored at the dig face — and `MineActivityLayer` mounts it exactly when the blocking pile is gone. Colour comes from one pure resolver over `layers.ts`; the sparks reuse the existing `rubbleSpark` keyframes.

**Tech Stack:** Vite + React + TypeScript + Zustand; inline SVG; pure-CSS keyframes; vitest.

## Global Constraints

- Language of game copy: **English**. Communication with the user: **Ukrainian**.
- **No new runtime dependencies.**
- **No changes to `src/config/`, `src/game/`, save format, or `types.ts`.** This feature touches `src/ui/` and `src/styles.css` only. If a task seems to need a config change, stop and ask.
- **No `filter:` recolouring of the boulder SVG.** Tonal variation is done on the fills. `filter: brightness()` on the `<svg>` would drag the shared outline off `#3a342c`.
- Shared rock outline is `#3a342c` everywhere. Do not vary it per layer.
- Respect `prefers-reduced-motion: reduce` (no sparks, no shuffle, stones still present) and the `particlesEnabled` UI setting (gates sparks).
- Portal-safe / Chromebook budget: no new filters beyond the `drop-shadow` already used on `.rubble-heap`; no per-frame JS.
- Positions and sizes are **authored constants**, never `Math.random()` at render time — the same discipline as `ROCKS` in `RubblePile.tsx`. Randomness is allowed only for the shuffle *timing* jitter.
- Do NOT run `npm run test` / `npm run build` automatically (CLAUDE.md). The single-file `npx vitest run` commands written into the steps below, and the Task 5 checkpoint, are the only sanctioned runs.

---

## File Structure

| File | Responsibility |
|---|---|
| `src/ui/mine/Boulder.tsx` (new) | The one angular cartoon boulder SVG. Shape per variant, colour from `--rock-*`. |
| `src/ui/mine/RubblePile.tsx` (modify) | Drop its local `Boulder`, import the shared one. Visual no-op. |
| `src/ui/mine/faceRockTint.ts` (new) | `FACE_ROCK_TINT` override table + `faceRockTint(depth)` resolver. |
| `src/ui/mine/faceRockTint.test.ts` (new) | Unit tests for the resolver. |
| `src/ui/mine/FaceRubble.tsx` (new) | Slot pool, back/front bands, sparks, the shuffle. |
| `src/ui/mine/MineActivityLayer.tsx` (modify) | Mount `<FaceRubble/>` when the blocking pile is cleared. |
| `src/styles.css` (modify) | `--rock-*` derivation, `.face-rubble*`, `.face-rock`, `.face-spark`, `.mine-dwarfs` z-index, reduced-motion. |

---

## Task 1: Extract the shared Boulder and make it tintable

Deliverable: `RubblePile` renders from a shared, tintable `Boulder`, and looks **pixel-identical** to before.

**Files:**
- Create: `src/ui/mine/Boulder.tsx`
- Modify: `src/ui/mine/RubblePile.tsx` (remove lines 8–31, the `OUTLINE` const and local `Boulder`)
- Modify: `src/styles.css` (near the existing `.rubble-rock-svg` rule, currently around line 643)

**Interfaces:**
- Consumes: nothing from earlier tasks.
- Produces:
  - `export type BoulderVariant = 0 | 1 | 2`
  - `export function Boulder({ v }: { v: BoulderVariant }): JSX.Element` — renders `<svg viewBox="0 0 34 32" class="rubble-rock-svg v-{v}">`
  - CSS contract: an ancestor may set `--rock-tint`; unset means the original grey.

- [ ] **Step 1: Create `src/ui/mine/Boulder.tsx`**

The three `pts` / `lightPts` / `darkPts` / crack strings are copied verbatim from the current `RubblePile.tsx` so the shapes do not move. Only the fills change.

```tsx
// The one angular cartoon boulder used everywhere rock is drawn in the shaft:
// heptagon body, light top facet, dark right facet, one crack. `v` picks the
// shape variant.
//
// Colour is NOT baked in. An ancestor sets --rock-tint and the facets derive
// from it in CSS (see .rubble-rock-svg in styles.css); with --rock-tint unset
// the defaults reproduce the original grey exactly. That is what lets the
// starting RubblePile stay grey while FaceRubble tints per mine layer.
const OUTLINE = '#3a342c';

export type BoulderVariant = 0 | 1 | 2;

export function Boulder({ v }: { v: BoulderVariant }) {
  const pts =
    v === 1
      ? '4,26 3,15 10,6 22,4 30,10 29,22 20,29 10,29'
      : v === 2
        ? '5,25 4,13 13,5 24,6 30,14 28,24 18,29 9,28'
        : '4,24 6,12 15,4 25,7 30,16 27,26 16,29 8,27';
  const lightPts = v === 1 ? '10,6 22,4 24,13 12,15' : v === 2 ? '13,5 24,6 25,15 14,15' : '15,4 25,7 25,15 13,14';
  const darkPts = v === 1 ? '29,22 20,29 22,15 24,13' : v === 2 ? '30,14 28,24 18,29 25,15' : '30,16 27,26 16,29 25,15';
  const crack = v === 1 ? 'M15 15 l3 6 -2 5' : v === 2 ? 'M16 15 l-2 6 3 5' : 'M14 15 l2 6 -2 6';
  return (
    <svg viewBox="0 0 34 32" className={`rubble-rock-svg v-${v}`} aria-hidden="true">
      <polygon points={pts} fill="var(--rock-base)" stroke={OUTLINE} strokeWidth="1.8" strokeLinejoin="round" />
      <polygon points={lightPts} fill="var(--rock-light)" />
      <polygon points={darkPts} fill="var(--rock-dark)" />
      <path d={crack} stroke={OUTLINE} strokeWidth="1.2" fill="none" strokeLinecap="round" />
    </svg>
  );
}
```

- [ ] **Step 2: Add the colour derivation to `src/styles.css`**

Put this immediately after the existing `.rubble-rock-svg { display: block; width: 100%; height: 100%; }` rule (around line 643):

```css
/* Boulder tinting. --rock-tint is the INPUT (a consumer sets it; unset = the
   original grey). The variant adds a small tonal jitter, then the two facets
   derive from the result. A custom property cannot reference itself, which is
   exactly why the input and output names differ.
   The 74% / 84% ratios reproduce the previously hand-authored facet greys:
   base #9c968c -> #b6b1aa / #837e76 vs the old #b5afa4 / #837d74. */
.rubble-rock-svg {
  --rock-base: var(--rock-tint, #9c968c);
  --rock-light: color-mix(in srgb, var(--rock-base) 74%, #fff);
  --rock-dark: color-mix(in srgb, var(--rock-base) 84%, #000);
}
.rubble-rock-svg.v-1 { --rock-base: color-mix(in srgb, var(--rock-tint, #9c968c) 94%, #000); }
.rubble-rock-svg.v-2 { --rock-base: color-mix(in srgb, var(--rock-tint, #9c968c) 92%, #fff); }
```

- [ ] **Step 3: Rewrite `RubblePile.tsx` to use the shared Boulder**

Delete the `const OUTLINE = '#3a342c';` line and the whole local `Boulder` function (currently lines 8–31). Replace the import block at the top with:

```tsx
import { type CSSProperties } from 'react';
import { Boulder, type BoulderVariant } from './Boulder';
```

Then change the `ROCKS` array's element type so it uses the shared variant type — replace

```tsx
const ROCKS: { x: number; b: number; s: number; v: 0 | 1 | 2; hideAt: number }[] = [
```

with

```tsx
const ROCKS: { x: number; b: number; s: number; v: BoulderVariant; hideAt: number }[] = [
```

Leave the array contents, the `SPARKS` array and the `RubblePile` function body untouched.

- [ ] **Step 4: Typecheck**

Run: `npx tsc --noEmit`
Expected: no errors.

- [ ] **Step 5: Visually confirm the extraction changed nothing**

Start the dev server (`npm run dev`) if it is not already up, then capture the starting rubble on a fresh save:

```bash
node scripts/shot.mjs "http://localhost:5173" /tmp/rubble-after.png 1280 820
```

A fresh save starts at 20 m blocked by rubble, so the pile is on screen with no setup. Compare against the pile as you remember it: same grey, same three tones, same dark outline. Any visible colour shift means the `color-mix` ratios in Step 2 were mistyped.

- [ ] **Step 6: Commit**

```bash
git add src/ui/mine/Boulder.tsx src/ui/mine/RubblePile.tsx src/styles.css
git commit -m "refactor(ui): extract the shared tintable Boulder from RubblePile"
```

---

## Task 2: Layer tint resolver (TDD)

Deliverable: a pure function mapping depth to the colour the face debris should be.

**Files:**
- Create: `src/ui/mine/faceRockTint.ts`
- Test: `src/ui/mine/faceRockTint.test.ts`

**Interfaces:**
- Consumes: `layerAtDepth`, `LAYERS` from `../../config/layers` (read-only — `layers.ts` is NOT modified).
- Produces:
  - `export const FACE_ROCK_TINT: Record<string, string>`
  - `export function faceRockTint(depth: number): string`

Depth reference for the tests, from `src/config/layers.ts`: `dirt` 0, `stone` 25, `mushroom` 50, `iron` 75, `coal` 120, `gold` 200, `flooded` 300, `gems` 450, `obsidian` 700, `ruins` 1000.

- [ ] **Step 1: Write the failing test**

Create `src/ui/mine/faceRockTint.test.ts`:

```ts
import { expect, test } from 'vitest';
import { FACE_ROCK_TINT, faceRockTint } from './faceRockTint';
import { LAYERS, layerAtDepth } from '../../config/layers';

test('overridden layers use the art-direction tint, not the band colour', () => {
  expect(faceRockTint(130)).toBe(FACE_ROCK_TINT.coal);
  expect(faceRockTint(210)).toBe(FACE_ROCK_TINT.gold);
  expect(faceRockTint(720)).toBe(FACE_ROCK_TINT.obsidian);
  // the whole point of an override is that it differs from the band colour
  expect(faceRockTint(130)).not.toBe(layerAtDepth(130).color);
  expect(faceRockTint(720)).not.toBe(layerAtDepth(720).color);
});

test('layers without an override fall through to the band colour', () => {
  expect(faceRockTint(20)).toBe(layerAtDepth(20).color); // Topsoil
  expect(faceRockTint(30)).toBe(layerAtDepth(30).color); // Stone
  expect(faceRockTint(80)).toBe(layerAtDepth(80).color); // Iron Veins
  expect(faceRockTint(460)).toBe(layerAtDepth(460).color); // Gem Hollows
});

test('every layer resolves to a usable hex colour', () => {
  // A layer added to config later must work here with no edit — that is the
  // reason the table holds overrides only, not a full mapping.
  for (const layer of LAYERS) {
    expect(faceRockTint(layer.depth)).toMatch(/^#[0-9a-f]{6}$/i);
  }
});

test('every override key names a real layer', () => {
  const ids = new Set(LAYERS.map((l) => l.id));
  for (const id of Object.keys(FACE_ROCK_TINT)) {
    expect(ids.has(id)).toBe(true); // a typo'd key would silently never apply
  }
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `npx vitest run src/ui/mine/faceRockTint.test.ts`
Expected: FAIL — cannot resolve `./faceRockTint`.

- [ ] **Step 3: Create `src/ui/mine/faceRockTint.ts`**

```ts
import { layerAtDepth } from '../../config/layers';

// Colour of the broken stone on the dig-face floor (spec 2026-07-27).
//
// The default is the layer's own band colour, so the debris always matches the
// rock being cut and a newly added layer needs no edit here. The table below
// holds ONLY the layers whose band colour fails as a rock read at the face.
//
// This lives in UI, not src/config: tint is art direction, not balance — same
// rule that puts the discovery emblem/mood map in ui/events/eventPresentation.
export const FACE_ROCK_TINT: Record<string, string> = {
  coal: '#6b635a', // band #4a443e vanishes against the dark shaft interior
  obsidian: '#4a3d5c', // band #241a2e is near-black on near-black
  gold: '#a8933f', // band #c9a227 reads as treasure rather than as spoil
};

export function faceRockTint(depth: number): string {
  const layer = layerAtDepth(depth);
  return FACE_ROCK_TINT[layer.id] ?? layer.color;
}
```

- [ ] **Step 4: Run the test to verify it passes**

Run: `npx vitest run src/ui/mine/faceRockTint.test.ts`
Expected: PASS, 4 tests.

- [ ] **Step 5: Commit**

```bash
git add src/ui/mine/faceRockTint.ts src/ui/mine/faceRockTint.test.ts
git commit -m "feat(ui): layer tint resolver for face-floor rubble"
```

---

## Task 3: The static debris field

Deliverable: layer-tinted stone visible on the floor under the crew as soon as the starting rubble breaks, with pick-synced sparks. No shuffle yet.

**Files:**
- Create: `src/ui/mine/FaceRubble.tsx`
- Modify: `src/ui/mine/MineActivityLayer.tsx`
- Modify: `src/styles.css`

**Interfaces:**
- Consumes: `Boulder`, `BoulderVariant` (Task 1); `faceRockTint` (Task 2).
- Produces: `export function FaceRubble({ tint, sparking }: { tint: string; sparking: boolean }): JSX.Element`
  - `tint` — a hex colour, set as `--rock-tint` on the wrapper.
  - `sparking` — whether chips fly (caller passes `miners > 0 && particlesEnabled`).
  - Also exports `SLOTS`, `INITIAL_VISIBLE` for Task 4 to build on. Do not export anything else.

- [ ] **Step 1: Create `src/ui/mine/FaceRubble.tsx`**

```tsx
import { type CSSProperties } from 'react';
import { Boulder, type BoulderVariant } from './Boulder';

// Broken stone on the dig-face floor (spec 2026-07-27). Mounted inside
// .mine-activity-layer, which is already anchored at the face depth — so this
// rides the descent with no positioning logic of its own.
//
// Two bands: `back` sits behind the crew (they read as standing ON the debris),
// `front` is a couple of pebbles over the boots so they are not pasted on top
// of a flat floor. Positions are authored, never rolled at render time.

type Band = 'back' | 'front';

interface Slot {
  x: number; // % across the band
  b: number; // bottom offset in px (negative = nearer the viewer, in front)
  s: number; // size in px
  v: BoulderVariant;
  band: Band;
}

// 16 slots, 10 shown at once (8 back + 2 front). The spare 6 are what Task 4's
// shuffle rotates in, so the field changes without ever moving a stone.
export const SLOTS: Slot[] = [
  // back band — the debris spread, biggest pieces off-centre
  { x: 8, b: 2, s: 26, v: 0, band: 'back' },
  { x: 16, b: 0, s: 20, v: 2, band: 'back' },
  { x: 24, b: 4, s: 30, v: 1, band: 'back' },
  { x: 32, b: 0, s: 22, v: 0, band: 'back' },
  { x: 40, b: 3, s: 34, v: 2, band: 'back' },
  { x: 48, b: 0, s: 18, v: 1, band: 'back' },
  { x: 56, b: 5, s: 28, v: 0, band: 'back' },
  { x: 63, b: 0, s: 24, v: 2, band: 'back' },
  { x: 71, b: 2, s: 32, v: 1, band: 'back' },
  { x: 79, b: 0, s: 20, v: 0, band: 'back' },
  { x: 87, b: 3, s: 26, v: 2, band: 'back' },
  { x: 94, b: 0, s: 16, v: 1, band: 'back' },
  // front band — small pebbles only, over the boots
  { x: 30, b: -4, s: 16, v: 1, band: 'front' },
  { x: 52, b: -6, s: 14, v: 0, band: 'front' },
  { x: 68, b: -4, s: 18, v: 2, band: 'front' },
  { x: 44, b: -5, s: 15, v: 1, band: 'front' },
];

export const INITIAL_VISIBLE = [0, 2, 3, 4, 6, 7, 8, 10, 12, 14];

// Chips off the stone, on the pick strike. --dx spreads them left / up / right;
// --sp is the phase so the field never flashes in unison. Both are consumed by
// the existing rubbleSpark keyframes.
const SPARKS: { x: number; dx: number; ph: number }[] = [
  { x: 16, dx: -6, ph: 0.61 },
  { x: 24, dx: -11, ph: 0.08 },
  { x: 40, dx: 7, ph: 0.45 },
  { x: 56, dx: -8, ph: 0.72 },
  { x: 71, dx: 12, ph: 0.26 },
  { x: 87, dx: 9, ph: 0.9 },
];

export function FaceRubble({ tint, sparking }: { tint: string; sparking: boolean }) {
  const visible = INITIAL_VISIBLE;

  const band = (which: Band) => (
    <div className={`face-rubble-${which}`}>
      {visible
        .filter((i) => SLOTS[i].band === which)
        .map((i) => {
          const slot = SLOTS[i];
          return (
            <span
              key={i}
              className="face-rock"
              style={{ left: `${slot.x}%`, bottom: slot.b, width: slot.s, height: slot.s }}
            >
              <Boulder v={slot.v} />
            </span>
          );
        })}
    </div>
  );

  return (
    <div className="face-rubble" style={{ '--rock-tint': tint } as CSSProperties} aria-hidden="true">
      {band('back')}
      {band('front')}
      {sparking &&
        SPARKS.map((sp, i) => (
          <i
            key={`s${i}`}
            className="face-spark"
            style={{ left: `${sp.x}%`, '--dx': `${sp.dx}px`, '--sp': sp.ph } as CSSProperties}
          />
        ))}
    </div>
  );
}
```

- [ ] **Step 2: Add the CSS**

Insert immediately after the existing `@media (prefers-reduced-motion: reduce) { .rubble-spark { ... } }` block (currently around line 660), before the `.mine-activity-layer.mine-abandoned::before` rule:

```css
/* Debris on the dig-face floor once the starting pile is broken (spec
   2026-07-27). Bounded band so the fixed-px stones read as a spread and never
   as a thin row on a wide screen.
   The 55% / 42% are NOT eyeballed. .mine-activity-layer spans 8%..92% of the
   world and .shaft-interior spans 33%..75%, so the shaft's centre sits at
   (0.54 - 0.08) / 0.84 = 54.8% across this layer and its width is
   0.42 / 0.84 = 50% of it. Those ratios are fixed, so the band tracks the
   shaft column at every viewport. Measured at 1280px: band 334..634 inside a
   shaft of 301..665, around a crew of 386..600 — debris a little wider than
   the dwarves, well clear of the rock walls.
   (A plain `left: 50%` would centre on 448 and spill 72px past the shaft's
   left wall onto the layer band. `.mine-rubble` above still does exactly that;
   out of scope here, noted for a later pass.) */
.face-rubble {
  position: absolute; left: 55%; transform: translateX(-50%);
  width: min(42%, 300px); bottom: -6px; height: 44px;
  pointer-events: none;
}
/* The crew sits between the two bands — see the .mine-dwarfs z-index below. */
.face-rubble-back {
  position: absolute; inset: 0; z-index: 2;
  filter: drop-shadow(0 2px 3px rgba(0, 0, 0, 0.5));
}
.face-rubble-front {
  position: absolute; inset: 0; z-index: 5;
  filter: drop-shadow(0 1px 2px rgba(0, 0, 0, 0.45));
}
.face-rock { position: absolute; transform: translateX(-50%); }
.face-rock .rubble-rock-svg { display: block; width: 100%; height: 100%; }
```

Then extend the two existing spark rules so `.face-spark` shares them. Change

```css
.rubble-spark {
```

to

```css
.rubble-spark, .face-spark {
```

and change

```css
@media (prefers-reduced-motion: reduce) {
  .rubble-spark { animation: none; opacity: 0; }
}
```

to

```css
@media (prefers-reduced-motion: reduce) {
  .rubble-spark, .face-spark { animation: none; opacity: 0; }
}
```

- [ ] **Step 3: Give the face crew an explicit z-index**

Without this the back band paints **over** the dwarves: `.mine-dwarfs` is positioned with `z-index: auto`, which paints at level 0, below the band's `z-index: 2`. Find the existing rule (currently around line 676):

```css
.mine-dwarfs {
  position: absolute; left: 50%; top: -40px; width: 0; height: 0;
  transform: translateY(var(--shaft-face-worker-sit-offset));
}
```

and add the z-index line:

```css
.mine-dwarfs {
  position: absolute; left: 50%; top: -40px; width: 0; height: 0;
  transform: translateY(var(--shaft-face-worker-sit-offset));
  /* between .face-rubble-back (2) and .face-rubble-front (5): the crew stands
     on the debris, with a few pebbles in front of their boots */
  z-index: 3;
}
```

- [ ] **Step 4: Mount it in `MineActivityLayer.tsx`**

Add to the imports:

```tsx
import { FaceRubble } from './FaceRubble';
import { faceRockTint } from './faceRockTint';
```

`rubbleBlocked` and `particlesEnabled` already exist in the component; `miners` does too. Directly after the existing rubble block —

```tsx
      {/* Abandoned-shaft rubble blocking the face until the first miner breaks it */}
      {rubbleBlocked && (
        <div className={`mine-rubble stage-${rubbleStage}`} aria-hidden="true">
          <RubblePile stage={rubbleStage} sparking={miners > 0 && particlesEnabled} />
        </div>
      )}
```

— add its counterpart:

```tsx
      {/* ...and the broken stone it leaves behind, from that moment on */}
      {!rubbleBlocked && (
        <FaceRubble tint={faceRockTint(depthQ)} sparking={miners > 0 && particlesEnabled} />
      )}
```

- [ ] **Step 5: Typecheck**

Run: `npx tsc --noEmit`
Expected: no errors.

- [ ] **Step 6: Look at it**

With the dev server up, capture a cleared face (the seeded-save helper below is the same one used for the shaft-worker alignment fix). Write it to `shot-face.tmp.mjs` in the repo root — it must live inside the project so `playwright` resolves:

```js
import { chromium } from 'playwright';
const depth = +(process.env.DH_DEPTH ?? 30);
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 820 } });
await page.addInitScript((d) => {
  localStorage.setItem('deep-hold-save', JSON.stringify({
    version: 9, savedAt: Date.now(),
    state: {
      depth: d, rubbleProgress: 99,
      workers: { miner: 3, smith: 0, brewer: 2, scout: 0 },
      resources: { stone: 500, ore: 0, ingot: 0, gold: 0, gem: 0, ale: 200 },
      onboarding: { introSeen: true },
      discoveriesSeen: ['coldSpring','mushroomNook','ironShrine','clanBanner','goldenDoor','crystalChoir'],
      pendingDiscoveryId: null,
    },
  }));
}, depth);
await page.goto('http://localhost:5173', { waitUntil: 'networkidle' });
await page.waitForTimeout(1600);
await page.evaluate(() => document.querySelectorAll('.modal-backdrop, .proclamation-layer, .toast-layer').forEach((e) => e.remove()));
const clip = await page.evaluate(() => {
  const r = document.querySelector('.mine-activity-layer').getBoundingClientRect();
  return { x: Math.max(0, r.x - 30), y: Math.max(0, r.y - 150), width: r.width + 60, height: 200 };
});
await page.screenshot({ path: process.argv[2] ?? 'face.png', clip, scale: 'css' });
await browser.close();
```

Run: `DH_DEPTH=30 node shot-face.tmp.mjs /tmp/face-stone.png`

Expected: grey-toned stone scattered under the crew's boots, the dwarves drawn over the back band, two small pebbles in front, sparks flicking off in time with the picks.

- [ ] **Step 7: Commit**

```bash
rm -f shot-face.tmp.mjs
git add src/ui/mine/FaceRubble.tsx src/ui/mine/MineActivityLayer.tsx src/styles.css
git commit -m "feat(ui): layer-tinted broken stone on the dig-face floor"
```

---

## Task 4: The breathing shuffle

Deliverable: every ~8 s one stone fades out and a different one fades in, in the same band, so the field looks worked rather than painted.

**Files:**
- Modify: `src/ui/mine/FaceRubble.tsx`
- Modify: `src/styles.css`

**Interfaces:**
- Consumes: `SLOTS`, `INITIAL_VISIBLE` from Task 3 (already in this file).
- Produces: no new exports. `FaceRubble`'s props are unchanged.

- [ ] **Step 1: Add the shuffle constants and helpers**

In `FaceRubble.tsx`, change the React import to

```tsx
import { useEffect, useRef, useState, type CSSProperties } from 'react';
```

and add below the `SPARKS` array:

```tsx
const SHUFFLE_BASE_MS = 8000;
const SHUFFLE_JITTER_MS = 2000; // +/- this, so the swaps never land on a beat
const SWAP_OUT_MS = 500; // must match the faceRockOut animation duration

// Rotating pickers rather than random ones: the field looks equally unplanned,
// and a deterministic walk cannot pick the same slot twice in a row or starve a
// corner of the band.
function pickOutgoing(visible: number[], n: number): number {
  return visible[n % visible.length];
}

function pickIncoming(visible: number[], band: Band, n: number): number | null {
  const hidden = SLOTS.map((_, i) => i).filter((i) => !visible.includes(i) && SLOTS[i].band === band);
  if (hidden.length === 0) return null;
  return hidden[n % hidden.length];
}

function prefersReducedMotion(): boolean {
  return typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
}
```

- [ ] **Step 2: Replace the static `visible` with shuffling state**

Replace the line

```tsx
  const visible = INITIAL_VISIBLE;
```

with:

```tsx
  const [visible, setVisible] = useState<number[]>(INITIAL_VISIBLE);
  const [leaving, setLeaving] = useState<number | null>(null);
  // The timer reads the current field through refs, never through the state
  // closure: the effect runs once and must not be torn down on every swap.
  const visibleRef = useRef(INITIAL_VISIBLE);
  const rotation = useRef(0);

  useEffect(() => {
    // CSS can silence the fade but not the swap, and an instant pop is worse
    // than a still field — so under reduced motion we simply never start.
    if (prefersReducedMotion()) return;
    let nextTimer: ReturnType<typeof setTimeout> | undefined;
    let outTimer: ReturnType<typeof setTimeout> | undefined;

    const schedule = () => {
      const delay = SHUFFLE_BASE_MS + (Math.random() * 2 - 1) * SHUFFLE_JITTER_MS;
      nextTimer = setTimeout(run, delay);
    };

    const run = () => {
      const cur = visibleRef.current;
      const out = pickOutgoing(cur, rotation.current);
      const incoming = pickIncoming(cur, SLOTS[out].band, rotation.current);
      rotation.current += 1;
      if (incoming === null) {
        schedule(); // band is full — nothing to swap in, try again next tick
        return;
      }
      setLeaving(out);
      outTimer = setTimeout(() => {
        const next = cur.map((i) => (i === out ? incoming : i));
        visibleRef.current = next;
        setVisible(next);
        setLeaving(null);
      }, SWAP_OUT_MS);
      schedule();
    };

    schedule();
    return () => {
      if (nextTimer) clearTimeout(nextTimer);
      if (outTimer) clearTimeout(outTimer);
    };
  }, []);
```

- [ ] **Step 3: Mark the outgoing stone in the render**

In the `band` helper, change the `<span>`'s className from

```tsx
              className="face-rock"
```

to

```tsx
              className={`face-rock ${leaving === i ? 'leaving' : ''}`}
```

- [ ] **Step 4: Add the fade keyframes to `src/styles.css`**

Append to the `.face-rock` rule added in Task 3 and add the keyframes after it:

```css
.face-rock { position: absolute; transform: translateX(-50%); animation: faceRockIn 0.5s ease-out both; }
.face-rock.leaving { animation: faceRockOut 0.5s ease-in both; }
@keyframes faceRockIn {
  from { opacity: 0; transform: translateX(-50%) scale(0.55); }
  to { opacity: 1; transform: translateX(-50%) scale(1); }
}
@keyframes faceRockOut {
  from { opacity: 1; transform: translateX(-50%) scale(1); }
  to { opacity: 0; transform: translateX(-50%) scale(0.5); }
}
@media (prefers-reduced-motion: reduce) {
  .face-rock, .face-rock.leaving { animation: none; opacity: 1; }
}
```

- [ ] **Step 5: Typecheck**

Run: `npx tsc --noEmit`
Expected: no errors.

- [ ] **Step 6: Watch it breathe**

With the dev server up and a cleared face on screen (Task 3 Step 6's seeded save), watch for ~30 s. Expected: roughly every 8 s one stone shrinks away and a different one grows in somewhere else in the same band; the count stays at 8 back + 2 front; no stone ever slides.

- [ ] **Step 7: Commit**

```bash
git add src/ui/mine/FaceRubble.tsx src/styles.css
git commit -m "feat(ui): slow shuffle so the face debris field breathes"
```

---

## Task 5: Verification pass and tint tuning

Deliverable: every layer's tint confirmed by eye, responsive and reduced-motion cases checked, full suite green.

**Files:**
- Possibly modify: `src/ui/mine/faceRockTint.ts` (override hexes only)
- Possibly modify: `src/styles.css` (band height/width only)

- [ ] **Step 1: Capture one frame per representative layer**

Recreate `shot-face.tmp.mjs` from Task 3 Step 6, then:

```bash
DH_DEPTH=20  node shot-face.tmp.mjs /tmp/face-topsoil.png
DH_DEPTH=30  node shot-face.tmp.mjs /tmp/face-stone.png
DH_DEPTH=60  node shot-face.tmp.mjs /tmp/face-mushroom.png
DH_DEPTH=80  node shot-face.tmp.mjs /tmp/face-iron.png
DH_DEPTH=130 node shot-face.tmp.mjs /tmp/face-coal.png
DH_DEPTH=210 node shot-face.tmp.mjs /tmp/face-gold.png
DH_DEPTH=320 node shot-face.tmp.mjs /tmp/face-flooded.png
DH_DEPTH=460 node shot-face.tmp.mjs /tmp/face-gems.png
DH_DEPTH=720 node shot-face.tmp.mjs /tmp/face-obsidian.png
```

For each: does it read as broken rock of that layer, distinct from the layer band behind it, with the outline still legible? Coal, obsidian and gold are the three the override table exists for — check those hardest. Adjust only the hexes in `FACE_ROCK_TINT` if one fails; do not add per-layer CSS.

- [ ] **Step 2: Check the handover moment**

Delete the save and play the opening for real:

```js
localStorage.removeItem('deep-hold-save'); location.reload();
```

Hire the first miner and watch the face. Expected: the blocking pile breaks over ~6 swings, vanishes, and the debris field is there in the same frame — no gap, no flash of bare floor.

- [ ] **Step 3: Compare against the owner's reference frame**

The owner's reference for this feature is `2026-07-27 00_57_06-Greenshot.png` in
the repo root (untracked). It shows the three-dwarf crew standing on the dashed
dig-face line with the floor bare — the state this feature fills in. Open it
beside `/tmp/face-stone.png` and check the debris sits under the crew and
inside the shaft column, not spilling onto the rock walls either side.

- [ ] **Step 4: Responsive check**

Run the Task 3 capture at two more viewports by editing the `newPage` viewport in the temp script: `800x450` and `390x844`. Expected at both: the band stays centred under the crew, stones do not collide with the `.mine-face-hud` chip (top-left) or the depth label, and nothing overflows the mine frame.

- [ ] **Step 5: Reduced-motion check**

In the temp script, create the page with `chromium.launch()` then `browser.newPage({ reducedMotion: 'reduce' })`. Expected: stones present and tinted, no sparks, and no swapping if you watch for 30 s.

- [ ] **Step 6: Full suite and build**

This is the sanctioned checkpoint (see Global Constraints).

Run: `npm run test`
Expected: all pass. Only `faceRockTint.test.ts` is new; nothing else in the suite touches this code.

Run: `npm run build`
Expected: green, no TS errors.

- [ ] **Step 7: Commit any tuning, then clean up**

```bash
rm -f shot-face.tmp.mjs
git add -A src/ui/mine/faceRockTint.ts src/styles.css
git commit -m "fix(ui): tune face-rubble tints and band from the screenshot pass"
```

---

## Self-review notes

**Spec coverage.** §A placement and lifecycle → Task 3 Steps 1/3/4 (mount condition, z-order, persistence, spark gate). §B geometry → Task 1 (extraction, variable contract, variant jitter, no `filter`) + Task 3 Step 1 (scatter, sizes 14–34px, authored positions). §C shuffle → Task 4 in full, including the reduced-motion opt-out. §D colour → Task 2 (resolver, override table, UI-not-config placement) + Task 1 Step 2 (the `color-mix` derivation). §E sparks → Task 3 Steps 1–2 (reused `rubbleSpark`, `--dx` spread, reduced-motion selector). §F verification → Tasks 1/3/4 inline looks + Task 5. Budget and out-of-scope carry no tasks by design.

**Type consistency.** `BoulderVariant` is defined in Task 1 and consumed by name in Task 1 Step 3 (`RubblePile`'s `ROCKS`) and Task 3 Step 1 (`Slot.v`). `Band` is defined in Task 3 and consumed by `pickIncoming` in Task 4. `SLOTS` / `INITIAL_VISIBLE` are exported in Task 3 and used in Task 4. `faceRockTint(depth: number): string` is defined in Task 2 and called in Task 3 Step 4 with `depthQ`, which is a `number` already in scope in `MineActivityLayer`. `FaceRubble`'s props (`tint`, `sparking`) match between Task 3's definition and its call site.

**Two things worth flagging to a reviewer.** First, the `.mine-dwarfs` z-index in Task 3 Step 3 is load-bearing, not cosmetic — omit it and the debris paints over the crew. Second, `SWAP_OUT_MS` in Task 4 must stay equal to the `faceRockOut` duration in CSS; if one is tuned, tune both.