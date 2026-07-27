# Special Moments (event frame) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Give Deep Hold's special moments a shared "event frame" identity — a non-blocking Royal Proclamation banner for achievements and a reworked, atmospheric Discovery modal — driven by hand-drawn SVG emblems, while stripping operational-toast noise.

**Architecture:** Presentation-only. A new `src/ui/events/` unit holds the emblem SVGs, the presentation map (discovery → emblem/mood/color), and the proclamation banner. A `proclamations` queue is added to `uiStore` alongside `toasts`. Watchers/AwardCelebration route honor-tier events to the banner; the Discovery modal is restyled with the cave frame + emblem + Steward voice. No config, balance, save/load, or simulation logic changes.

**Tech Stack:** Vite + React + TypeScript + Zustand; inline-SVG (RockChunkIcon style); pure-CSS keyframes.

## Global Constraints

- Language of game copy: **English**. Communication with user: Ukrainian.
- **No new runtime dependencies.**
- **No CSS filters to recolor PNG/WebP.** Emblems are inline SVG.
- Presentation lives in UI; **balance/config (`src/config/*`) is not touched** — discovery emblem/mood mapping lives in `src/ui/events/eventPresentation.ts`, keyed by discovery id.
- Do not change reward numbers, discovery sums, cave-in chances, or any simulation logic.
- Portal-safe: banner is **non-blocking**; no heavy blur/large shadows (Chromebook). Respect `prefers-reduced-motion` and high-contrast mode.
- Palette tokens (added 2026-07-21) are the source of truth for mood glows: `--rare --grass --warning --royal --gold --crystal --danger --quest-glow`, plus `--cave-surface --text-on-dark --gold-light --gold-dark`.
- Do NOT run `npm run test` / `npm run build` automatically — only at the explicit checkpoints in this plan (final build) or on user request (per CLAUDE.md).

---

## File Structure

| File | Responsibility |
|---|---|
| `src/ui/events/eventPresentation.ts` (new) | Types + maps: `MoodId`, `EmblemKind`, `DISCOVERY_PRESENTATION`, `MOOD_COLOR`, `discoveryPresentation(id, depth)` fallback helper |
| `src/ui/events/EventEmblem.tsx` (new) | One component, prop `kind: EmblemKind` → 9 drawn inline-SVG emblems |
| `src/ui/events/ProclamationBanner.tsx` (new) | Top-center unfurling banner; reads `uiStore.proclamations` |
| `src/ui/uiStore.ts` (modify) | `proclamations`, `pushProclamation`, `dismissProclamation` |
| `src/ui/uiStore.test.ts` (modify) | Queue unit tests |
| `src/ui/Watchers.tsx` (modify) | Honor events → `pushProclamation`; remove hire/upgrade toasts |
| `src/ui/AwardCelebration.tsx` (modify) | Awards → `pushProclamation` |
| `src/ui/modals/DiscoveryModal.tsx` (modify) | Cave frame + emblem + Steward + risk-marked options |
| `src/ui/layout/ModalLayer.tsx` (modify) | Mount `<ProclamationBanner/>` |
| `src/styles.css` (modify) | `.proclamation*`, `.discovery-modal*` rework, keyframes, mood glow, reduced-motion/high-contrast |

---

## Task 1: Proclamation queue in uiStore (TDD)

**Files:**
- Modify: `src/ui/uiStore.ts`
- Test: `src/ui/uiStore.test.ts`

**Interfaces:**
- Produces:
  - `interface Proclamation { id: number; title: string; detail?: string; emblem: EmblemKind; mood: MoodId; icon?: string }`
  - `pushProclamation(p: Omit<Proclamation,'id'>): void` — enqueues, caps to 3 (drops oldest)
  - `dismissProclamation(id: number): void`
  - `proclamations: Proclamation[]`
- Consumes: `EmblemKind`, `MoodId` from `src/ui/events/eventPresentation.ts` (Task 2). To avoid a task-order dependency, uiStore imports these **types** only; if Task 2 isn't done yet, temporarily inline `type EmblemKind = string; type MoodId = string;` — but this plan orders Task 2 before wiring, and uiStore only needs the type import which is erased at runtime, so import from `./events/eventPresentation` directly.

- [ ] **Step 1: Write the failing test** — append to `src/ui/uiStore.test.ts`:

```ts
test('pushProclamation enqueues and caps at 3, dismiss removes by id', () => {
  const s = useUi.getState();
  // reset
  useUi.setState({ proclamations: [] });
  s.pushProclamation({ title: 'A', emblem: 'decree', mood: 'royal' });
  s.pushProclamation({ title: 'B', emblem: 'decree', mood: 'royal' });
  s.pushProclamation({ title: 'C', emblem: 'decree', mood: 'gold' });
  s.pushProclamation({ title: 'D', emblem: 'decree', mood: 'gold' });
  const q = useUi.getState().proclamations;
  expect(q.length).toBe(3); // capped
  expect(q.map((p) => p.title)).toEqual(['B', 'C', 'D']); // oldest dropped
  const midId = q[1].id;
  useUi.getState().dismissProclamation(midId);
  expect(useUi.getState().proclamations.map((p) => p.title)).toEqual(['B', 'D']);
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/ui/uiStore.test.ts -t "pushProclamation"`
Expected: FAIL (`pushProclamation is not a function`).

- [ ] **Step 3: Implement in `uiStore.ts`**

Add the import at top (types are erased at runtime, safe even before Task 2 file exists — but Task 2 runs first):
```ts
import type { EmblemKind, MoodId } from './events/eventPresentation';
```
Add to the `UiStore` interface:
```ts
  proclamations: Proclamation[];
  pushProclamation: (p: Omit<Proclamation, 'id'>) => void;
  dismissProclamation: (id: number) => void;
```
Add the type near `ConfirmationRequest`:
```ts
export interface Proclamation {
  id: number;
  title: string;
  detail?: string;
  emblem: EmblemKind;
  mood: MoodId;
  icon?: string; // award icon id; when absent the banner draws the emblem
}
```
Add a module-scoped id counter next to `let toastId = 0;`:
```ts
let proclamationId = 0;
```
In the store body add initial state `proclamations: []` and actions:
```ts
  pushProclamation: (p) =>
    set((u) => ({ proclamations: [...u.proclamations, { ...p, id: ++proclamationId }].slice(-3) })),
  dismissProclamation: (id) => set((u) => ({ proclamations: u.proclamations.filter((x) => x.id !== id) })),
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run src/ui/uiStore.test.ts -t "pushProclamation"`
Expected: PASS. (Note: this step needs Task 2's file to exist for the type import — do Task 2 first, then return. If executing strictly in order, move this Step 4 run to after Task 2.)

- [ ] **Step 5: Commit**

```bash
git add src/ui/uiStore.ts src/ui/uiStore.test.ts
git commit -m "feat(ui): proclamation queue in uiStore"
```

---

## Task 2: Event presentation map

**Files:**
- Create: `src/ui/events/eventPresentation.ts`

**Interfaces:**
- Produces: `MoodId`, `EmblemKind` (union types), `DISCOVERY_PRESENTATION`, `MOOD_COLOR`, `discoveryPresentation(id: string, depth: number): { emblem: EmblemKind; mood: MoodId }`
- Consumes: `layerAtDepth` from `../../config/layers`

- [ ] **Step 1: Create the file** exactly:

```ts
import { layerAtDepth } from '../../config/layers';

// Presentation-only mapping for special-moment surfaces (spec
// 2026-07-21-special-moments-design.md). Lives in UI, NOT config: emblem/mood
// are art direction, not balance.
export type MoodId = 'spring' | 'fungus' | 'iron' | 'clan' | 'gold' | 'crystal' | 'gate' | 'strange' | 'royal';
export type EmblemKind = 'spring' | 'mushroom' | 'shrine' | 'banner' | 'door' | 'crystal' | 'gate' | 'vision' | 'decree';

interface EventPresentation {
  emblem: EmblemKind;
  mood: MoodId;
}

export const DISCOVERY_PRESENTATION: Record<string, EventPresentation> = {
  coldSpring: { emblem: 'spring', mood: 'spring' },
  mushroomNook: { emblem: 'mushroom', mood: 'fungus' },
  ironShrine: { emblem: 'shrine', mood: 'iron' },
  clanBanner: { emblem: 'banner', mood: 'clan' },
  goldenDoor: { emblem: 'door', mood: 'gold' },
  crystalChoir: { emblem: 'crystal', mood: 'crystal' },
  sealedGate: { emblem: 'gate', mood: 'gate' },
  singingMold: { emblem: 'vision', mood: 'strange' },
  blueVisions: { emblem: 'vision', mood: 'strange' },
};

// MoodId -> CSS glow color, all from the palette tokens.
export const MOOD_COLOR: Record<MoodId, string> = {
  spring: 'var(--rare)',
  fungus: 'var(--grass)',
  iron: 'var(--warning)',
  clan: 'var(--royal)',
  gold: 'var(--gold)',
  crystal: 'var(--crystal)',
  gate: 'var(--danger)',
  strange: 'var(--quest-glow)',
  royal: 'var(--royal)',
};

// Fallback for any discovery id not in the map: a plain decree emblem, mood
// picked loosely by depth (deeper = rarer feel). Keeps the modal robust if a
// new discovery is added to config without a presentation entry.
export function discoveryPresentation(id: string, depth: number): EventPresentation {
  const known = DISCOVERY_PRESENTATION[id];
  if (known) return known;
  const layer = layerAtDepth(depth);
  const mood: MoodId = layer.baseYield.gem ? 'crystal' : layer.baseYield.gold ? 'gold' : 'strange';
  return { emblem: 'decree', mood };
}
```

- [ ] **Step 2: Typecheck** (no unit test — pure data)

Run: `npx tsc --noEmit`
Expected: no errors from this file.

- [ ] **Step 3: Commit**

```bash
git add src/ui/events/eventPresentation.ts
git commit -m "feat(ui): event presentation map (emblem/mood/color)"
```

> After Task 2, return to **Task 1 Step 4** and run the uiStore test — it should pass now that the type import resolves.

---

## Task 3: EventEmblem — 9 drawn SVG emblems

**Files:**
- Create: `src/ui/events/EventEmblem.tsx`

**Interfaces:**
- Consumes: `EmblemKind` from `./eventPresentation`
- Produces: `EventEmblem({ kind }: { kind: EmblemKind })` — inline `<svg viewBox="0 0 40 40" className="event-emblem">`

**Drawing rules (match RockChunkIcon/FindIcon):** shared thick outline `#26170a` (`strokeWidth 1.6–2.4`), cartoon fills, `strokeLinejoin="round"`, `aria-hidden`. Each emblem is a `case` returning one `<svg>`. Sizing is CSS-driven (`.event-emblem { width:100%; height:100% }`), so the wrappers set px.

- [ ] **Step 1: Create the component** with a `switch (kind)`. Draw each emblem per the spec table:
  - `spring` — grey rock base (polygon) + blue water drop/stream (`--`-style path, fill `#5b86c9`) + light glint.
  - `mushroom` — brown stalk + green glowing cap (fill `#7fb355`, lighter speckles), soft inner highlight.
  - `shrine` — grey standing stone (rounded rect) with a carved hammer (dark outline hammer shape).
  - `banner` — wood pole (line) + torn purple banner (path with a jagged bottom edge, fill `#6C3FA3`) + a small crown/clan mark.
  - `door` — golden double-door (two rects, fill `#F3B72B`, stroke) with a thin bright vertical light slit down the middle.
  - `crystal` — cluster of 3 faceted purple crystals (polygons, fill `#8A55C7`, lighter front facets) + two short "note" ticks.
  - `gate` — massive stone gate arch (thick rounded shape) + a rune-lock circle in the centre.
  - `vision` — a stylized eye / spore: outer glow ring + iris (fill `#8A55C7`) + pupil; faint radiating dots.
  - `decree` — a rolled scroll (cream body `#FFF8E8` with rolled ends) + a red/gold wax seal circle at the bottom.

  Keep each SVG ~15–30 elements max. Palette hexes above are literal art fills (like RockChunkIcon) — do NOT tokenize every fill; only the outer mood-glow (Task 4/5 CSS) uses tokens.

- [ ] **Step 2: Typecheck**

Run: `npx tsc --noEmit`
Expected: no errors.

- [ ] **Step 3: Commit**

```bash
git add src/ui/events/EventEmblem.tsx
git commit -m "feat(ui): drawn SVG event emblems (9 kinds)"
```

---

## Task 4: Proclamation banner component + mount

**Files:**
- Create: `src/ui/events/ProclamationBanner.tsx`
- Modify: `src/ui/layout/ModalLayer.tsx`

**Interfaces:**
- Consumes: `uiStore.proclamations`, `dismissProclamation`; `EventEmblem`; `AssistantPortrait`; `Icon` (for `icon` awards); `MOOD_COLOR`.
- Produces: `<ProclamationBanner/>` (renders the head of the queue only).

- [ ] **Step 1: Create `ProclamationBanner.tsx`:**

```tsx
import { useEffect } from 'react';
import { useUi } from '../uiStore';
import { EventEmblem } from './EventEmblem';
import { AssistantPortrait } from '../AssistantPortrait';
import { Icon } from '../Icon';
import { MOOD_COLOR } from './eventPresentation';
import type { CSSProperties } from 'react';

// Non-blocking royal proclamation for honor-tier moments (spec 2026-07-21).
// Shows the head of the queue; auto-dismisses; the next unfurls after.
const SHOW_MS = 3200;

export function ProclamationBanner() {
  const current = useUi((u) => u.proclamations[0] ?? null);
  const dismiss = useUi((u) => u.dismissProclamation);

  useEffect(() => {
    if (!current) return;
    const h = setTimeout(() => dismiss(current.id), SHOW_MS);
    return () => clearTimeout(h);
  }, [current, dismiss]);

  if (!current) return null;

  return (
    <div className="proclamation-layer" aria-live="polite">
      <div
        key={current.id}
        className={`proclamation mood-${current.mood}`}
        style={{ '--mood': MOOD_COLOR[current.mood] } as CSSProperties}
        role="status"
        onClick={() => dismiss(current.id)}
      >
        <span className="proclamation-emblem" aria-hidden="true">
          {current.icon ? <Icon id={current.icon} /> : <EventEmblem kind={current.emblem} />}
        </span>
        <div className="proclamation-body">
          <p className="eyebrow">Royal Proclamation</p>
          <strong className="proclamation-title">{current.title}</strong>
          {current.detail && <span className="proclamation-detail">{current.detail}</span>}
        </div>
        <AssistantPortrait className="proclamation-steward" />
      </div>
    </div>
  );
}
```

- [ ] **Step 2: Mount in `ModalLayer.tsx`** — add import and render it next to `<Toasts/>` (outside the blocking modal chain, so it shows during normal play):

```tsx
import { ProclamationBanner } from '../events/ProclamationBanner';
```
In the returned fragment, add `<ProclamationBanner />` right after `<Toasts />` (or after `<AwardCelebration />`):
```tsx
      <Toasts />
      <AwardCelebration />
      <ProclamationBanner />
      {blockingModal}
```

- [ ] **Step 3: Typecheck**

Run: `npx tsc --noEmit`
Expected: no errors.

- [ ] **Step 4: Commit**

```bash
git add src/ui/events/ProclamationBanner.tsx src/ui/layout/ModalLayer.tsx
git commit -m "feat(ui): royal proclamation banner + mount"
```

---

## Task 5: CSS — proclamation banner + mood glow

**Files:**
- Modify: `src/styles.css`

- [ ] **Step 1: Add styles** (near the toast/modal block). Requirements:
  - `.proclamation-layer` — `position: fixed; top: 12px; left: 50%; transform: translateX(-50%); z-index: 40; pointer-events: none;` (banner sits above toasts z-20, below blocking modals z-30? — use z-40 so it's visible over panels; it's non-blocking via `pointer-events: none` on the layer, `auto` on the card).
  - `.proclamation` — `pointer-events: auto;` dark `--cave-surface` base; 2px gold/royal border (`border: 2px solid var(--gold-dark)`); `border-radius: 12px`; `display: flex; gap: 12px; align-items: center; padding: 8px 14px;` `max-width: min(92vw, 520px);` mood glow: `box-shadow: 0 0 0 2px color-mix(in srgb, var(--mood) 40%, transparent), 0 6px 18px var(--shadow);` (color-mix is supported in the target Chrome/Edge; if avoiding it, use `box-shadow: 0 0 18px var(--mood)` at low intensity — pick the plain form to stay Chromebook-cheap). Use: `box-shadow: 0 0 0 2px var(--gold-dark), 0 0 16px -2px var(--mood), 0 6px 16px var(--shadow);`
  - Text: `.proclamation-title { color: var(--gold-light); font-size: 1rem; }` `.proclamation-detail { color: var(--text-on-dark); font-size: 0.82rem; }` `.proclamation .eyebrow { color: var(--mood); }`
  - `.proclamation-emblem { width: 34px; height: 34px; flex: 0 0 auto; }` `.proclamation-emblem .event-emblem, .proclamation-emblem .icon { width: 34px; height: 34px; }`
  - `.proclamation-steward { width: 40px; height: 40px; border-radius: 50%; border: 2px solid var(--gold-dark); flex: 0 0 auto; margin-left: auto; }`
  - Unfurl animation: `animation: proclaimUnfurl 0.42s cubic-bezier(0.2,1.3,0.4,1) both;` with
    ```css
    @keyframes proclaimUnfurl {
      0% { opacity: 0; transform: translateY(-8px) scaleX(0.6); }
      100% { opacity: 1; transform: translateY(0) scaleX(1); }
    }
    ```
    `transform-origin: top center;`
  - `.event-emblem { display: block; width: 100%; height: 100%; }`
  - reduced-motion: `@media (prefers-reduced-motion: reduce) { .proclamation { animation: none; } }`
  - high-contrast: within `.game-shell.high-contrast` scope isn't the banner's ancestor (banner is in ModalLayer, likely inside `.game-shell`? verify). If the banner is outside `.game-shell`, tokens still resolve from `:root`. No extra high-contrast rule needed unless contrast fails — leave as-is; verify by screenshot.

- [ ] **Step 2: Commit**

```bash
git add src/styles.css
git commit -m "style(ui): proclamation banner + mood glow"
```

---

## Task 6: Route honor events to the banner + strip noise

**Files:**
- Modify: `src/ui/Watchers.tsx`
- Modify: `src/ui/AwardCelebration.tsx`

**Interfaces:**
- Consumes: `pushProclamation` from `useUi`; `findCharterGoal`, `ORDER_MAP`, `MODIFIERS` (already imported in Watchers); `awardLabel`, `awardKindLabel` from `game/awardLabels`.

- [ ] **Step 1: Watchers — remove hire + upgrade toasts.** Delete the `prevWorkers` effect body's `pushToast` (remove the whole hire-toast effect) and the `seenUpgrades` upgrade-toast effect. Keep the refs only if still referenced elsewhere; otherwise remove them and their `useRef` declarations to avoid unused-var errors.

- [ ] **Step 2: Watchers — charter → banner.** Replace the charter effect's toasts:

```tsx
    for (const id of charterDone) {
      if (!seenCharter.current.includes(id)) {
        const found = findCharterGoal(id);
        if (!found) continue;
        pushProclamation({ title: 'Charter Goal Complete', detail: found.goal.text, emblem: 'decree', mood: 'royal' });
        if (found.chapter.goals.every((g) => charterDone.includes(g.id))) {
          pushProclamation({ title: found.chapter.title, detail: 'Chapter complete!', emblem: 'decree', mood: 'gold' });
        }
      }
    }
```
Add `const pushProclamation = useUi((u) => u.pushProclamation);` near `pushToast`.

- [ ] **Step 3: Watchers — orders + boons → banner.**
  - Orders effect: `pushProclamation({ title: 'Royal Order Complete', detail: ORDER_MAP[id]?.title ?? id, emblem: 'decree', mood: 'royal' });`
  - Modifiers effect: `pushProclamation({ title: 'Permanent Boon', detail: `${mod.name} — ${mod.description}`, emblem: 'decree', mood: 'gold' });`
  - Keep milestones, builds, cave-in, strike as `pushToast` (unchanged).

- [ ] **Step 4: AwardCelebration — awards → banner.** Replace the aggregated `pushToast(formatRoyalHonorToast(...))` calls with, for each fresh award, a proclamation:

```tsx
    for (const award of fresh) {
      pushProclamation({
        title: `New ${awardKindLabel(award.type)}`,
        detail: awardLabel(award),
        emblem: 'decree',
        mood: 'royal',
        icon: award.type === 'trophy' ? 'trophies' : award.type === 'artifact' ? 'artifacts' : undefined,
      });
    }
```
Add imports: `import { awardLabel, awardKindLabel } from '../game/awardLabels';` and `pushProclamation` from `useUi`; keep the offline-deferral logic (queue `fresh` until `!offlineSummary`, then push proclamations). Keep `sfx.coin()`.

- [ ] **Step 5: Typecheck**

Run: `npx tsc --noEmit`
Expected: no errors (watch for now-unused imports like `formatRoyalHonorToast` — remove them).

- [ ] **Step 6: Commit**

```bash
git add src/ui/Watchers.tsx src/ui/AwardCelebration.tsx
git commit -m "feat(ui): honor events to proclamation banner; drop hire/upgrade toast noise"
```

---

## Task 7: Discovery modal rework

**Files:**
- Modify: `src/ui/modals/DiscoveryModal.tsx`
- Modify: `src/styles.css`

**Interfaces:**
- Consumes: `discoveryPresentation`, `MOOD_COLOR` from `../events/eventPresentation`; `EventEmblem`; `AssistantPortrait`; `layerAtDepth` not needed (presentation helper handles fallback).

- [ ] **Step 1: Rework `DiscoveryModal.tsx` render.** Keep all logic (pendingId, chooseDiscovery, canAfford, pushToast on choose, sfx). Replace the inner markup:

```tsx
  const pres = discoveryPresentation(discovery.id, discovery.depth);
  return (
    <div className="modal-backdrop">
      <div
        className={`modal discovery-modal mood-${pres.mood}`}
        style={{ '--mood': MOOD_COLOR[pres.mood] } as CSSProperties}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="discovery-head">
          <span className="discovery-emblem" aria-hidden="true"><EventEmblem kind={pres.emblem} /></span>
          <div className="discovery-head-text">
            <p className="eyebrow">Your miners report — {discovery.depth} m</p>
            <h2>{discovery.name}</h2>
          </div>
          <AssistantPortrait className="discovery-steward" />
        </div>
        <p className="desc discovery-text">{discovery.text}</p>
        <div className="discovery-options">
          {discovery.options.map((opt) => {
            const affordable = !opt.cost || canAfford(resources, opt.cost);
            const risky = (opt.caveInChance ?? 0) > 0;
            return (
              <button
                key={opt.id}
                className={`discovery-option ${risky ? 'risky' : ''}`}
                disabled={!affordable}
                onClick={() => { chooseDiscovery(opt.id); pushToast(opt.toast); sfx.coin(); }}
              >
                <strong>{opt.label}</strong>
                <span className="desc">
                  {opt.hint}
                  {!affordable && ' — not enough resources'}
                </span>
                {risky && <span className="risk-tag">⚠ cave-in risk</span>}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
```
Add imports: `import type { CSSProperties } from 'react';`, `discoveryPresentation`, `MOOD_COLOR`, `EventEmblem`, `AssistantPortrait`.

- [ ] **Step 2: CSS — restyle `.discovery-modal`.** Requirements:
  - `.discovery-modal { background: var(--cave-surface); border-color: var(--gold-dark); color: var(--text-on-dark); box-shadow: 0 0 0 2px var(--gold-dark), 0 0 22px -4px var(--mood), 0 10px 24px var(--shadow); animation: discoveryReveal 0.4s cubic-bezier(0.2,1.2,0.4,1) both; }`
  - `.discovery-modal h2 { color: var(--gold-light); }`
  - `.discovery-modal .desc { color: var(--text-on-dark); opacity: 0.9; }` `.discovery-text { font-style: italic; }`
  - `.discovery-head { display: flex; align-items: center; gap: 12px; margin-bottom: 10px; }` `.discovery-emblem { width: 56px; height: 56px; flex: 0 0 auto; }` `.discovery-emblem .event-emblem { width: 56px; height: 56px; }` `.discovery-head-text { flex: 1 1 auto; min-width: 0; }` `.discovery-steward { width: 46px; height: 46px; border-radius: 50%; border: 2px solid var(--gold-dark); flex: 0 0 auto; }`
  - `.discovery-modal .eyebrow { color: var(--mood); }`
  - Options on the dark card: `.discovery-option { background: rgba(14,8,3,0.5); border-color: rgba(198,152,95,0.5); color: var(--text-on-dark); }` `.discovery-option .desc { color: var(--gold-light); font-weight: 600; }`
  - `.discovery-option.risky { border-color: var(--warning); }` `.risk-tag { color: var(--warning); font-size: 0.72rem; font-weight: 800; margin-top: 3px; }`
  - `@keyframes discoveryReveal { 0% { opacity: 0; transform: translateY(10px) scale(0.94); } 100% { opacity: 1; transform: translateY(0) scale(1); } }`
  - reduced-motion: `@media (prefers-reduced-motion: reduce) { .discovery-modal { animation: none; } }`

- [ ] **Step 3: Typecheck**

Run: `npx tsc --noEmit`
Expected: no errors.

- [ ] **Step 4: Commit**

```bash
git add src/ui/modals/DiscoveryModal.tsx src/styles.css
git commit -m "feat(ui): atmospheric discovery modal (cave frame, emblem, steward, risk options)"
```

---

## Task 8: Final verification

- [ ] **Step 1: Full test run**

Run: `npm run test`
Expected: all pass (only `uiStore.test.ts` gained a test; logic tests unchanged).

- [ ] **Step 2: Build**

Run: `npm run build`
Expected: green, no TS errors.

- [ ] **Step 3: Screenshot verification** (dev server + Playwright, per the `run` skill):
  - Discovery modal on 2–3 moods (e.g. seed `pendingDiscoveryId: 'mushroomNook'`, `'goldenDoor'`, `'sealedGate'`) — emblem, glow, Steward, risky option marked.
  - Proclamation banner: trigger a charter goal (gather 40 stone) and an award; confirm unfurl, gold title, Steward, non-blocking.
  - High-contrast mode + 800×450 + mobile 390px: readable, no horizontal overflow, mine stays dark.

- [ ] **Step 4: Commit any screenshot-driven fixes**, then report.

---

## Self-review notes

- **Spec coverage:** event frame (Tasks 2–5,7), banner (1,4,5,6), discovery rework (7), noise strip (6), 9 emblems (3), presentation-in-UI rule (2), tests (1,8). All covered.
- **Type consistency:** `EmblemKind`/`MoodId` defined in Task 2, imported by 1/3/4/7; `Proclamation` fields consistent across Task 1 (def), 4 (consume), 6 (produce). `pushProclamation(Omit<Proclamation,'id'>)` used identically in 6.
- **Task-order caveat:** Task 1's test import resolves only after Task 2's file exists — noted in Task 1 Step 4 and Task 2 tail. Do Task 2 immediately after Task 1's edit, before running Task 1's test.
