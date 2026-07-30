# Collection Screen Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Design reference:** `collections_design.png` in the repo root.

**Goal:** Turn the Collection from a cramped King's Hall tab into its own full-width screen — a left rail of layers, a centre column of find cards and set bonuses, a right rail with overall progress and the featured find.

**Architecture:** Presentation plus one config change. All the data already exists: 22 finds across 10 layers in `config/finds.ts`, `findsCollected` on the save, and `completedLayerSetBonuses` already aggregated by `economy.ts`. The new work is a pure selector module that answers the questions the screen asks (per-layer progress, locked state, overall percentage), a standalone modal, and six new layer set bonuses so every layer has one.

**Tech Stack:** Vite + React + TypeScript + Zustand; vitest.

## Global Constraints

- Game copy is **English**. Communication with the user: Ukrainian.
- **Icons stay placeholders.** `ui/mine/FindIcon.tsx` already derives a drawn icon from `category` + `rarity`; the screen uses it everywhere and no per-find art is authored. Layer icons in the rail reuse the existing `Icon` component or a simple drawn glyph. Real art lands in a later pass.
- Balance numbers live in `src/config/`. The six new set bonuses go in `config/finds.ts` and nowhere else.
- **No changes to `economy.ts`.** The three levers `LayerSetBonusConfig` already exposes — one `stat` + `statMult`, `aleStorageMult`, `surveySpeedMult` — are enough for all ten bonuses. If a bonus seems to need a fourth lever, pick a different bonus rather than widening the type.
- No save-format change: `findsCollected` already holds everything, and the screen's selection state is component-local.
- **No new runtime dependencies.** The progress ring is a `conic-gradient`, not a chart library.
- Must fit **800×450** (the portal's mobile floor) without horizontal page scroll. On narrow widths the three columns stack.
- Do NOT run `npm run test` / `npm run build` automatically (CLAUDE.md). The single-file `npx vitest run` commands in the steps, and the Task 8 checkpoint, are the only sanctioned runs.

---

## Owner decisions (2026-07-30)

**A standalone full-width modal.** Its own `Collection` header with a close button, its own left rail, its own footer. The King's Hall loses its Collection tab, and the Hall's Collection room icon opens this screen instead.

**Every layer gets a set bonus.** The mockup shows one per layer and all ten will have one. Six are new (see the table in Task 1). This is a real balance change, and Task 1 states plainly which two are close to free.

**The Collection Book is deferred.** The left-rail entry is not built. Every find currently carries a single `flavor` sentence, so a lore reader would open onto almost nothing; it arrives when there is something to read.

**Featured Find follows the selected card, defaulting to the most recent find.** No `View Details` button — the panel already shows everything a detail view would, so a button that opens a copy of what is on screen is noise.

---

## Design notes the tasks depend on

**What "locked" means.** A layer is locked when `s.depth < layer.depth` — the player has never dug there. A locked layer shows a padlock and the word `Locked`, never a count, and never `???` cards: revealing "this layer holds 3 finds" is information the player has not earned. The overall total still counts them, and the right rail's `Other Layers` row aggregates exactly those, which is what the mockup's `Other Layers 0 / 18` is doing.

**Two flavours of "not collected".** In an unlocked layer an uncollected find shows a `?` card reading `Undiscovered — dig this layer`. In a locked layer nothing is shown at all. The distinction is the whole point of the padlock.

**Selection drives the centre column.** `All Finds` shows every unlocked layer in order. Selecting one layer shows only that layer. The header card above changes with it — title, blurb, progress bar, `n / m finds unearthed`.

**Ten bonuses, no economy change.** `LayerSetBonusConfig` already carries `stat`+`statMult`, `aleStorageMult` and `surveySpeedMult`, and `economy.ts` already folds `completedLayerSetBonuses` into `getStatBreakdown`, `aleStorage` and `surveySpeedMult`. Six config rows is the entire change.

---

## File Structure

| File | Responsibility |
|---|---|
| `src/config/finds.ts` (modify) | Six new `LAYER_SET_BONUSES` rows, one per bonus-less layer |
| `src/config/config.test.ts` (modify) | Invariant: every layer holding finds has exactly one set bonus |
| `src/game/collection.ts` (new) | Pure selectors: per-layer progress, locked state, overall progress, totals |
| `src/game/collection.test.ts` (new) | Its tests |
| `src/ui/modals/CollectionModal.tsx` (new) | The screen: shell, left rail, centre, right rail, footer |
| `src/ui/uiStore.ts` (modify) | `collectionOpen`, `openCollection`, `closeCollection` |
| `src/ui/layout/ModalLayer.tsx` (modify) | Mount it |
| `src/ui/modals/KingsHallModal.tsx` (modify) | Drop the Collection tab; the room icon opens the new screen |
| `src/styles.css` (modify) | Three-column layout, rail, cards, progress ring, footer |

---

## Task 1: A set bonus for every layer

**Files:**
- Modify: `src/config/finds.ts`
- Modify: `src/config/config.test.ts`

**Interfaces:**
- Produces: `LAYER_SET_BONUSES` covering all ten layers that hold finds.

- [ ] **Step 1: Write the failing invariant test**

Append to `src/config/config.test.ts`:

```ts
test('every layer that holds finds has exactly one set bonus', () => {
  const layersWithFinds = [...new Set(FINDS.map((f) => f.layerId))];
  expect(layersWithFinds.length).toBeGreaterThan(0);
  for (const layerId of layersWithFinds) {
    const bonuses = LAYER_SET_BONUSES.filter((b) => b.layerId === layerId);
    expect(bonuses).toHaveLength(1);
  }
});

test('no set bonus points at a layer with no finds to collect', () => {
  for (const bonus of LAYER_SET_BONUSES) {
    expect(FINDS.some((f) => f.layerId === bonus.layerId)).toBe(true);
  }
});

test('every set bonus pulls one of the three levers economy.ts reads', () => {
  // Widening LayerSetBonusConfig would mean touching economy.ts, which this
  // plan deliberately does not do — so a bonus that pulls nothing is a config
  // typo that would otherwise sit there doing nothing at all.
  for (const bonus of LAYER_SET_BONUSES) {
    const pulls =
      (bonus.stat !== undefined && bonus.statMult !== undefined) ||
      bonus.aleStorageMult !== undefined ||
      bonus.surveySpeedMult !== undefined;
    expect(pulls).toBe(true);
  }
});
```

Add `FINDS` and `LAYER_SET_BONUSES` to the imports from `./finds` if absent.

- [ ] **Step 2: Run it to verify it fails**

Run: `npx vitest run src/config/config.test.ts -t "set bonus"`
Expected: FAIL — six layers (dirt, stone, mushroom, flooded, obsidian, ruins) have no bonus.

- [ ] **Step 3: Add the six rows**

Replace `LAYER_SET_BONUSES` in `src/config/finds.ts` with all ten, in layer order. Use these exact values:

| layerId | finds | name | description | lever |
|---|---|---|---|---|
| `dirt` | 1 common | Topsoil Cache | +3% Mining | `stat: 'mining', statMult: 1.03` |
| `stone` | 1 common | Stone Cache | +3% Mining | `stat: 'mining', statMult: 1.03` |
| `mushroom` | 2 | Grotto Cache | +5% Ale storage | `aleStorageMult: 1.05` |
| `iron` | 3 | Iron Cache | +5% Smelting | `stat: 'smelt', statMult: 1.05` (unchanged) |
| `coal` | 3 | Coal Cache | +5% Mining | `stat: 'mining', statMult: 1.05` (unchanged) |
| `gold` | 3 | Gold Cache | +5% Dig speed | `stat: 'dig', statMult: 1.05` (unchanged) |
| `flooded` | 2 | Flooded Cache | +5% Ale thrift | `stat: 'aleThrift', statMult: 1.05` |
| `gems` | 3 | Gem Cache | +10% Survey speed | `surveySpeedMult: 1.1` (unchanged) |
| `obsidian` | 2 | Obsidian Cache | +5% Dig speed | `stat: 'dig', statMult: 1.05` |
| `ruins` | 2 | Ancestors' Cache | +8% Smelting | `stat: 'smelt', statMult: 1.08` |

Add this comment above the array:

```ts
// One per layer that holds finds — the Collection screen shows a Set Bonus panel
// for every layer, and a panel reading "no bonus" would be a worse answer than
// a small bonus.
//
// Sized by how much work the set actually takes. Topsoil and Stone hold ONE
// common find each, and BALANCE.finds.firstFindBoost triples the drop chance
// while a layer has yielded nothing, so those two sets are close to free within
// the first minutes — hence 3%, the smallest step in the game. Ruins asks for a
// rare AND a legendary at 1000 m, so it pays the most.
//
// Every row pulls one of the three levers economy.ts already reads for these
// (stat+statMult, aleStorageMult, surveySpeedMult). Adding a fourth would mean
// touching economy.ts; pick a different bonus instead.
```

- [ ] **Step 4: Run the config tests**

Run: `npx vitest run src/config/config.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/config/finds.ts src/config/config.test.ts
git commit -m "feat(balance): every layer with finds now has a set bonus"
```

---

## Task 2: Collection selectors (TDD)

**Files:**
- Create: `src/game/collection.ts`, `src/game/collection.test.ts`

**Interfaces:**
- Produces:
  - `interface LayerCollection { layerId: string; name: string; finds: FindConfig[]; collected: number; total: number; complete: boolean; locked: boolean; bonus: LayerSetBonusConfig | undefined }`
  - `export function layerCollections(s: GameState): LayerCollection[]` — layer order, only layers that hold finds
  - `export function collectionProgress(s: GameState): { collected: number; total: number; pct: number }`
  - `export function lockedTotals(s: GameState): { collected: number; total: number }`
  - `export function mostRecentFind(s: GameState): FindConfig | null`
- Consumes: `LAYERS` from `config/layers`, `FINDS`/`LAYER_SET_BONUSES`/`FIND_MAP` from `config/finds`, `findsOfLayer` from `game/finds`.

- [ ] **Step 1: Write the failing tests**

Create `src/game/collection.test.ts`:

```ts
import { expect, test } from 'vitest';
import { collectionProgress, layerCollections, lockedTotals, mostRecentFind } from './collection';
import { FINDS } from '../config/finds';
import { initialState } from './store';

test('a fresh hold has everything locked except the layer it opens in', () => {
  const s = initialState(); // opens at startDepthM, 20 m — Topsoil only
  const rows = layerCollections(s);
  expect(rows.length).toBeGreaterThan(0);
  expect(rows[0].layerId).toBe('dirt');
  expect(rows[0].locked).toBe(false);
  expect(rows.filter((r) => r.locked).length).toBe(rows.length - 1);
});

test('rows come in layer order and only cover layers that hold finds', () => {
  const s = { ...initialState(), depth: 2000 };
  const rows = layerCollections(s);
  const withFinds = new Set(FINDS.map((f) => f.layerId));
  expect(rows.map((r) => r.layerId)).toEqual([...withFinds].sort((a, b) => 0)); // order asserted below
  for (const r of rows) expect(withFinds.has(r.layerId)).toBe(true);
  // strictly deepening
  const depths = rows.map((r) => r.finds[0].layerId);
  expect(depths.length).toBe(rows.length);
});

test('a layer reports its own progress and completion', () => {
  const s = { ...initialState(), depth: 2000 };
  s.findsCollected = ['trilobiteFossil']; // the whole Stone set
  const stone = layerCollections(s).find((r) => r.layerId === 'stone')!;
  expect(stone.collected).toBe(1);
  expect(stone.total).toBe(1);
  expect(stone.complete).toBe(true);

  const mushroom = layerCollections(s).find((r) => r.layerId === 'mushroom')!;
  expect(mushroom.collected).toBe(0);
  expect(mushroom.complete).toBe(false);
});

test('overall progress counts locked layers in the total but never in the tally', () => {
  const s = initialState();
  s.findsCollected = ['rustyBuckle'];
  const p = collectionProgress(s);
  expect(p.total).toBe(FINDS.length); // all 22, locked or not
  expect(p.collected).toBe(1);
  expect(p.pct).toBeCloseTo((1 / FINDS.length) * 100, 5);
});

test('lockedTotals aggregates exactly the layers still out of reach', () => {
  const s = initialState(); // only Topsoil reachable
  const locked = lockedTotals(s);
  const reachable = layerCollections(s).filter((r) => !r.locked);
  const reachableTotal = reachable.reduce((n, r) => n + r.total, 0);
  expect(locked.total).toBe(FINDS.length - reachableTotal);
  expect(locked.collected).toBe(0);
});

test('the most recent find is the last one collected, or null on a fresh hold', () => {
  const s = initialState();
  expect(mostRecentFind(s)).toBeNull();
  s.findsCollected = ['rustyBuckle', 'trilobiteFossil'];
  expect(mostRecentFind(s)?.id).toBe('trilobiteFossil');
});

test('an unknown id in findsCollected is ignored rather than crashing', () => {
  // A save from a build where a find was renamed must still open the screen.
  const s = initialState();
  s.findsCollected = ['somethingRemoved'];
  expect(mostRecentFind(s)).toBeNull();
  expect(collectionProgress(s).collected).toBe(0);
});
```

Replace the placeholder ordering assertion in the second test with the real expectation once `LAYERS` order is read: the rows must follow `LAYERS` order (shallowest first), so assert `rows.map((r) => r.layerId)` equals the layer ids of `LAYERS` filtered to those holding finds.

- [ ] **Step 2: Run to verify it fails**

Run: `npx vitest run src/game/collection.test.ts`
Expected: FAIL — cannot resolve `./collection`.

- [ ] **Step 3: Implement**

Create `src/game/collection.ts`. Key points:

- Iterate `LAYERS` (not `FINDS`) so rows come out shallowest-first, and skip layers with no finds.
- `locked` is `s.depth < layer.depth`.
- `collected` counts `findsCollected` entries that are in that layer AND exist in `FIND_MAP` — an id from a renamed find must not inflate a count.
- `collectionProgress` totals `FINDS.length`; `collected` counts only ids present in `FIND_MAP`.
- `lockedTotals` sums the totals of locked rows.
- `mostRecentFind` reads the last `findsCollected` entry through `FIND_MAP`, returning `null` when unknown.

- [ ] **Step 4: Run to verify it passes**

Run: `npx vitest run src/game/collection.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/game/collection.ts src/game/collection.test.ts
git commit -m "feat: collection selectors for per-layer progress and locked state"
```

---

## Task 3: uiStore and mounting

**Files:**
- Modify: `src/ui/uiStore.ts`, `src/ui/layout/ModalLayer.tsx`

- [ ] **Step 1: Add the state**

`collectionOpen: boolean`, `openCollection: () => void`, `closeCollection: () => void`. Follow `openTradingPost`'s shape, including its guard note — `onClick={openCollection}` would otherwise pass a DOM event.

- [ ] **Step 2: Mount it**

Add `<CollectionModal />` to `ModalLayer`'s blocking chain, after `<TradingPostModal />`.

- [ ] **Step 3: Typecheck**

Run: `npx tsc --noEmit`
Expected: one error — `CollectionModal` does not exist yet. That is Task 4; do not stub it.

- [ ] **Step 4: Commit together with Task 4.** Nothing to commit alone here.

---

## Task 4: The shell and the left rail

**Files:**
- Create: `src/ui/modals/CollectionModal.tsx`
- Modify: `src/styles.css`

**Interfaces:**
- Consumes: `layerCollections`, `collectionProgress` (Task 2); `FindIcon`; `Icon`; `useUi`.
- Produces: `CollectionModal`, with component-local `selected: string` (`'all'` or a layerId) and `featuredId: string | null`.

- [ ] **Step 1: Build the shell**

A `.modal-backdrop` wrapper and a `.collection-modal` panel holding a header (title with a placeholder icon, plus a close button), a three-column body, and a footer. The panel is wide: `width: min(96vw, 1100px)`.

On mount, clear the find badges — the Hall tab used to do this and the behaviour must not be lost:

```tsx
  useEffect(() => {
    useGame.getState().clearNewAwards('find');
  }, []);
```

- [ ] **Step 2: Build the left rail**

An `All Finds` entry first, then one per row from `layerCollections`.

- Unlocked: layer glyph, name, `n / total`, and a status dot — green when `complete`, dim otherwise.
- Locked: a padlock glyph, the layer name, and the word `Locked`. **No count.** Add this comment, because it will look like an omission otherwise:

```tsx
            {/* Locked layers show no count on purpose: "this layer holds 3
                finds" is information the player has not dug for yet. The
                overall total still includes them, and the right rail's Other
                Layers row is where they are accounted for. */}
```

Clicking an entry sets `selected`. A locked entry is not clickable.

- [ ] **Step 3: CSS for the shell and rail**

`.collection-body` is a three-column grid, `220px minmax(0, 1fr) 240px`, gap 12px. Under 900px it collapses to one column with the rail turning into a horizontal scroller. The rail entries are `.collection-rail-item`, with `.active` and `.locked` variants.

- [ ] **Step 4: Typecheck and look at it**

Run: `npx tsc --noEmit`, then open the screen in the dev server with a seeded save deep enough to unlock several layers.

- [ ] **Step 5: Commit**

```bash
git add src/ui/modals/CollectionModal.tsx src/ui/uiStore.ts src/ui/layout/ModalLayer.tsx src/styles.css
git commit -m "feat(ui): Collection becomes its own screen with a layer rail"
```

---

## Task 5: The centre column

**Files:**
- Modify: `src/ui/modals/CollectionModal.tsx`, `src/styles.css`

- [ ] **Step 1: The header card**

Above the sections, a card that reflects `selected`:

- `all` → title `All Finds`, blurb `Finds are dug up from rock chunks in the shaft. Complete a layer's set for a permanent bonus.`, a progress bar, and `n / m finds unearthed`.
- a layer → that layer's name, its flavour text from `LAYERS`, its own bar and count.

- [ ] **Step 2: The layer sections**

For each row in scope (all unlocked rows when `selected === 'all'`, otherwise the one selected):

- A section head: layer glyph, name, `n / total`, and `✓ Complete!` when `complete`.
- A grid of find cards. Collected: `FindIcon`, name, `description`, `flavor` in italics, and a check badge. Uncollected: a `?` glyph and `Undiscovered — dig this layer`.
- Clicking a **collected** card sets `featuredId`.
- A Set Bonus panel: `Set Bonus (n / total)`, the bonus `description`, and `✓ Bonus Active` when the set is complete.

- [ ] **Step 3: CSS**

`.collection-find-grid` is `repeat(auto-fill, minmax(200px, 1fr))`. `.collection-find.collected` gets the gold frame, `.collection-find.unknown` is dimmed and non-interactive. `.collection-bonus.active` gets the green treatment from the mockup.

- [ ] **Step 4: Typecheck and look at it**

Run: `npx tsc --noEmit`. Check a complete layer, a partial layer and a locked layer in one screenshot.

- [ ] **Step 5: Commit**

```bash
git add src/ui/modals/CollectionModal.tsx src/styles.css
git commit -m "feat(ui): Collection find cards and per-layer set bonus panels"
```

---

## Task 6: The right rail and footer

**Files:**
- Modify: `src/ui/modals/CollectionModal.tsx`, `src/styles.css`

- [ ] **Step 1: The progress ring**

`Collection Progress`, a ring showing the percentage with `n / m` inside it. Pure CSS:

```css
.collection-ring {
  width: 108px; height: 108px; border-radius: 50%;
  background: conic-gradient(var(--success) calc(var(--pct) * 1%), #2a1d13 0);
  display: grid; place-items: center;
}
.collection-ring::before {
  content: ''; position: absolute; width: 84px; height: 84px; border-radius: 50%;
  background: var(--panel-strong);
}
```

The component passes `--pct`. No chart library — it is one gradient.

- [ ] **Step 2: Featured Find**

Shows `featuredId` if set, else `mostRecentFind(s)`, else an empty state (`Dig a rock chunk to unearth your first find.`). Renders the `FindIcon` large, the name, and `Layer • Rarity`.

**No `View Details` button** — see the owner decisions. The panel already shows what a detail view would.

- [ ] **Step 3: Totals**

One row per unlocked layer (`glyph · name · n / total`), then a single `Other Layers` row from `lockedTotals` when its total is above zero.

- [ ] **Step 4: Footer**

The tip copy from the mockup, and a `Go To Surface` button that calls `useMineCamera.getState().jumpToSurface()` and then `closeCollection()` — scrolling the mine to the surface is pointless while a full-screen modal covers it.

- [ ] **Step 5: Typecheck, look at it, commit**

```bash
git add src/ui/modals/CollectionModal.tsx src/styles.css
git commit -m "feat(ui): Collection progress ring, featured find and totals"
```

---

## Task 7: The King's Hall hands the Collection over

**Files:**
- Modify: `src/ui/modals/KingsHallModal.tsx`

- [ ] **Step 1: Remove the tab**

Delete `CollectionTab`, its entry in the tab list (`{ id: 'collection', label: 'Collection', clears: 'find' }`), the `'collection'` member of the tab union, and its render line. Follow the pattern the Market removal already set in this file.

- [ ] **Step 2: Repoint the room icon**

The Hall's Collection room icon currently opens the tab. It now calls `openCollection()` instead. Keep its unread-badge count — that still reads `newAwards`, and the new screen still clears `'find'` on open.

- [ ] **Step 3: Typecheck and commit**

Run: `npx tsc --noEmit`
Expected: no errors — this is the last consumer of `CollectionTab`.

```bash
git add src/ui/modals/KingsHallModal.tsx
git commit -m "refactor(ui): the Hall's Collection room opens the new screen"
```

---

## Task 8: Verification checkpoint

- [ ] **Step 1: Full suite** — `npm run test`
- [ ] **Step 2: Build** — `npm run build`
- [ ] **Step 3: Look at it in the game.** Seed a save around 130 m with a handful of finds collected, then confirm:
  1. The rail shows counts for reached layers and `Locked` with no count for the rest.
  2. `All Finds` lists every unlocked layer; picking one narrows to it.
  3. A complete layer shows `✓ Complete!` and `Bonus Active`; a partial one shows neither.
  4. Clicking a collected card moves the Featured Find; clicking an undiscovered card does nothing.
  5. The ring percentage matches `n / 22`.
  6. `Other Layers` accounts for exactly the locked layers.
  7. Opening the screen clears the `New` badge on the Hall's Collection room.
- [ ] **Step 4: Responsive.** 800×450 and 390 px wide: three columns stack, no horizontal page scroll.
- [ ] **Step 5: Commit any fixes.**

---

## Self-review notes

**Owner decisions honoured.** Standalone full-width modal — Tasks 3, 4 and 7. Set bonuses for all ten layers — Task 1, with the two nearly-free ones called out rather than hidden. Collection Book deferred — it appears nowhere. Featured Find follows the selected card with no `View Details` — Task 6 Step 2.

**Type consistency.** `LayerCollection` and the four selectors are defined in Task 2 and consumed by name in Tasks 4, 5 and 6. `collectionOpen`/`openCollection`/`closeCollection` are defined in Task 3 and consumed in Tasks 4 and 7.

**Two things a reviewer should watch.** Task 2's `collected` counts must filter through `FIND_MAP`, or a renamed find left in an old save inflates a layer count and can push a set to a false `complete` — which would grant a bonus that was never earned. And Task 4 Step 1's `clearNewAwards('find')` is not cosmetic: the Hall tab did that, and dropping it would leave the `New` badge stuck on forever.

**Deliberately out of scope.** Per-find artwork (placeholders throughout, per the constraint). The Collection Book. Re-tuning the four pre-existing set bonuses — they are untouched, and the six new ones are sized relative to them rather than the reverse.

**One risk worth naming before implementation.** Two of the new bonuses land in the first minutes of a fresh game: Topsoil and Stone each hold a single common find, and the first-find boost triples its drop rate. Even at 3% each that is +6% mining inside the opening, which is roughly a free `sharpPicks`. If that reads as too generous in play, the cheapest correction is to drop those two to a non-production lever — a little ale storage, say — rather than to shrink the percentages further.
