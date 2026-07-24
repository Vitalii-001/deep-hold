# Remove the Haul Cart Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Mined stone and layer secondaries land in `resources` in the tick they are produced; the haul-cycle cart is deleted from the simulation, the state, the save format and the mine visual.

**Architecture:** `systems/mining.ts` writes into `ctx.resources` instead of the `cartBuffer` staging object, and `applyCartSystem` leaves the tick pipeline. The cart state machine, its `BALANCE.cart` knobs, its `GameState` fields and its SVG layer are deleted outright rather than neutered — a zero-delay pass-through buffer would be dead structure every future feature has to route around. A save migration credits whatever was mid-haul so returning players lose nothing.

**Tech Stack:** Vite + React 18 + TypeScript (strict, `noUnusedLocals`) + Zustand; Vitest.

**Spec:** `docs/superpowers/specs/2026-07-24-remove-haul-cart-design.md`

## Global Constraints

- Run tests with `npx vitest run <path>` for a single file and `npx vitest run` for the suite. The project rule in `CLAUDE.md` forbids running tests/build unprompted — the runs written into this plan are the exception, authorised by approving the plan. Do not run anything the steps do not ask for.
- Typecheck with `npx tsc --noEmit`. `noUnusedLocals` and `noUnusedParameters` are on: an import left behind after a deletion is a build failure, not a warning.
- Balance values do not change. The cart delayed income, it never reduced it; steady-state rates are identical before and after.
- Do not touch the `haulage` bottleneck id/label/hint in `src/game/forecast.ts`, the `oreCarts` upgrade in `src/config/upgrades.ts`, or the `cleanHaulage` trophy in `src/config/trophies.ts`. None is wired to the cart mechanic.
- The word "cartoon" appears throughout the codebase and is unrelated. When grepping for leftovers, exclude it.
- Commit after every task.

---

### Task 1: Mining credits resources in the same tick

The behavioural core. Everything else in this plan is deletion that follows from it.

**Files:**
- Modify: `src/game/systems/mining.ts`
- Test: `src/game/tick.test.ts:18-22` (helper), `:62-89` (assertions)

**Interfaces:**
- Consumes: `TickContext` from `src/game/systems/context.ts` — `resources: Record<ResourceId, number>` (every resource key is present, so `+=` needs no `?? 0`), `prev`, `dt`, `now`, `workMult`, and the delta hooks `stoneMined` / `oreMined` / `goldMined`.
- Produces: `applyMiningSystem(ctx: TickContext): TickContext`, unchanged signature. After this task `ctx.cartBuffer` has no writer.

- [ ] **Step 1: Point the tick tests at `resources`**

In `src/game/tick.test.ts`, delete the `minedTotal` helper and its comment (lines 18-22):

```ts
// Mined output regardless of where the haul cycle put it: still at the face,
// on the cart, or already delivered.
function minedTotal(s: GameState, rid: 'stone' | 'ore' | 'gold' | 'gem'): number {
  return (s.cartBuffer[rid] ?? 0) + (s.cart.load?.[rid] ?? 0) + s.resources[rid];
}
```

Replace its five call sites with direct `resources` reads. Line 65 becomes:

```ts
  expect(next.resources.ore).toBeCloseTo(15 * 0.3); // 30% of base mined (balanced)
```

Lines 73-76 become:

```ts
  expect(sel.resources.ore).toBeGreaterThan(balanced.resources.ore);
  expect(sel.resources.stone).toBeLessThan(balanced.resources.stone);
  expect(bulk.resources.stone).toBeGreaterThan(balanced.resources.stone);
  expect(bulk.resources.ore).toBeLessThan(balanced.resources.ore);
```

- [ ] **Step 2: Replace the haul-delay test with its opposite**

Still in `src/game/tick.test.ts`, replace the whole test at lines 80-89 (`cart credits mined stone only after the haul completes`) with:

```ts
test('mined output is credited in the same tick — no haul delay', () => {
  const s = state({ depth: 100, workers: { miner: 2, smith: 0, brewer: 0, scout: 0 } });
  const next = simulateTick(s, 5, NOW, never);
  // 2 miners * 0.5/s * 1.5 morale * 5s = 7.5 base mined. Balanced keeps all of
  // it as stone and adds 30% of it as the iron layer's ore — both land now.
  expect(next.resources.stone).toBeCloseTo(7.5);
  expect(next.resources.ore).toBeCloseTo(2.25);
});
```

- [ ] **Step 3: Run the test file and watch it fail**

Run: `npx vitest run src/game/tick.test.ts`

Expected: FAIL. The new test reports `expected 0 to be close to 7.5` — mining is still parking its output in `cartBuffer`, and the `layer yields` / `selective vs bulk` tests fail the same way.

- [ ] **Step 4: Credit resources directly in the mining system**

Replace the body of `src/game/systems/mining.ts` (keep the imports as they are):

```ts
// Miners produce stone plus the current layer's secondary yields, both scaled
// by the mining method (value-over-volume: Selective trades stone for veins,
// Bulk the other way) and the layer's Rich Vein survey bonus if rolled.
export function applyMiningSystem(ctx: TickContext): TickContext {
  const s = ctx.prev;
  // Mined output is credited straight away — mining runs in parallel with
  // everything else, there is no transport step between the face and the ledger.
  const res = ctx.resources;

  const layer = layerAtDepth(s.depth);
  const method = currentMethod(s);
  const baseMined = s.workers.miner * WORKERS.miner.baseRate * statMult(s, 'mining', ctx.now) * ctx.workMult * ctx.dt;
  const stone = baseMined * method.stoneMult;
  res.stone += stone;
  ctx.stoneMined = stone;

  const richVein = s.surveyBonuses[layer.id] === 'richVein' ? SURVEY.richVeinYieldMult : 1;
  for (const [rid, ratio] of Object.entries(layer.baseYield)) {
    const gained = baseMined * (ratio as number) * method.secondaryMult * richVein;
    res[rid as ResourceId] += gained;
    if (rid === 'ore') ctx.oreMined += gained;
    if (rid === 'gold') ctx.goldMined += gained;
  }

  return ctx;
}
```

- [ ] **Step 5: Run the test file and watch it pass**

Run: `npx vitest run src/game/tick.test.ts`

Expected: PASS, all tests in the file.

- [ ] **Step 6: Commit**

```bash
git add src/game/systems/mining.ts src/game/tick.test.ts
git commit -m "feat: mining credits resources in the same tick"
```

---

### Task 2: Delete the cart from the pipeline, state and config

With nothing writing to `cartBuffer` and nothing reading it, the machinery is dead. Remove it in one piece so the tree never sits half-migrated: `GameState` shrinking and the test fixtures that build a `GameState` must move together, or `npx tsc --noEmit` breaks.

**Files:**
- Delete: `src/game/cart.ts`, `src/game/systems/cart.ts`, `src/game/cart.test.ts`
- Modify: `src/game/tick.ts:7,25`, `src/game/systems/context.ts:1,14-15,47-48,71-72`, `src/game/types.ts:48-59,63-64`, `src/game/store.ts:27,41-42`, `src/config/balance.ts:42-54`
- Test: `src/game/economy.test.ts:16-17`, `src/game/offline.test.ts:26-32`

**Interfaces:**
- Consumes: `applyMiningSystem` writing to `ctx.resources` (Task 1).
- Produces: `GameState` with no `cart` / `cartBuffer` fields, `TickContext` with no `cart` / `cartBuffer` fields, no `BALANCE.cart` key, and no `CartState` / `CartPhase` exported types. Task 3's migration relies on these fields being absent from `initialState()`.

- [ ] **Step 1: Delete the cart modules**

```bash
git rm src/game/cart.ts src/game/systems/cart.ts src/game/cart.test.ts
```

- [ ] **Step 2: Drop the cart step from the tick pipeline**

In `src/game/tick.ts`, remove the import on line 7 (`import { applyCartSystem } from './systems/cart';`) and the call on line 25 (`ctx = applyCartSystem(ctx);`). The pipeline becomes `ale → mining → processing → dig → progression`.

- [ ] **Step 3: Shrink the tick context**

In `src/game/systems/context.ts`:

Line 1 — `CartState` and `Cost` are now unused, and `noUnusedLocals` will reject them:

```ts
import type { GameState, ResourceId } from '../types';
```

Remove from the `TickContext` interface (lines 14-15):

```ts
  cartBuffer: Cost; // mining output lands here; the cart system delivers it
  cart: CartState;
```

Remove from `createTickContext` (lines 47-48):

```ts
    cartBuffer: { ...s.cartBuffer },
    cart: s.cart,
```

Remove from `finalize` (lines 71-72):

```ts
    cartBuffer: ctx.cartBuffer,
    cart: ctx.cart,
```

- [ ] **Step 4: Shrink `GameState`**

In `src/game/types.ts`, delete the `CartPhase` type, the `CartState` interface and their comment (lines 48-59), and the two `GameState` fields (lines 63-64):

```ts
  cartBuffer: Cost; // mined-but-undelivered output waiting at the dig face
  cart: CartState;
```

Keep `export type Cost` (line 10) — orders, finds and market all use it.

- [ ] **Step 5: Shrink the initial state**

In `src/game/store.ts`, remove the import on line 27 (`import { idleCart } from './cart';`) and the two fields in `initialState()` (lines 41-42):

```ts
    cartBuffer: {},
    cart: idleCart(),
```

- [ ] **Step 6: Remove the cart balance block**

In `src/config/balance.ts`, delete lines 42-54: the whole `cart: { ... }` block plus the two comment lines above it. The two lines above *that* ("Loose Chunk hotspot (MINE_SCREEN.md Pass 1)…") are a stale orphan — the config they describe is `mineInteractions` further down — so they go with it. After the edit `rally: { ... }` is followed directly by the `// Daily Decree` comment.

- [ ] **Step 7: Clean the test fixtures**

In `src/game/economy.test.ts`, delete lines 16-17 from `baseState`:

```ts
    cartBuffer: {},
    cart: { phase: 'loading', phaseLeftSec: 0, tripDepth: 0, load: null, lastDelivery: null },
```

In `src/game/offline.test.ts`, the first test no longer has to account for a load in transit. Replace lines 26-32 — the three comment lines, `expected`, `inFlight` and the two assertions that add it back — with:

```ts
  // live: 2 * 0.5 * 1.5 * bonus /s; offline x0.5 over 3600s. Mining credits
  // resources directly now, so `gained` is the whole yield — conservation is exact.
  const expected = 2 * 0.5 * 1.5 * bonus * 0.5 * 3600;
  expect(summary.gained.stone).toBeCloseTo(expected, 0);
  expect(state.resources.stone).toBeCloseTo(expected, 0);
```

Lines 33-35 (`elapsedSec`, `metersDug`, `bestOfflineYield`) stay exactly as they are.

- [ ] **Step 8: Run the full suite**

Run: `npx vitest run`

Expected: PASS. If a file still imports `./cart`, the failure names it — remove that import too.

- [ ] **Step 9: Typecheck**

Run: `npx tsc --noEmit`

Expected: no output (clean). A "declared but never read" error means an import survived its usage; delete it.

- [ ] **Step 10: Commit**

```bash
git add -A src/game src/config/balance.ts
git commit -m "refactor: delete the haul cart from state, config and pipeline"
```

---

### Task 3: Save migration v8 pays out the in-flight haul

An existing v7 save can hold resources in `cartBuffer` and on `cart.load`. Without a migration those are silently lost on the next load, because Task 2 removed the fields that carried them.

**Files:**
- Modify: `src/game/save.ts:10` (version), `:44-53` (migration table)
- Test: `src/game/save.test.ts`

**Interfaces:**
- Consumes: `initialState()` with no `cart` / `cartBuffer` (Task 2) — this is what keeps the removed keys from reappearing through the `{ ...init, ...saved }` merge in `loadGame`.
- Produces: `SAVE_VERSION = 8` and `MIGRATIONS[8]`. Migrations run on the raw persisted object *before* the `initialState` merge, so every field is untyped and may be missing.

- [ ] **Step 1: Write the failing migration test**

Append to `src/game/save.test.ts`:

```ts
test('v8 migration credits the in-flight haul and drops the cart fields', () => {
  const v7 = {
    version: 7,
    savedAt: 3,
    state: {
      resources: { stone: 100, ore: 5, ingot: 0, gold: 0, gem: 0, ale: 20 },
      cartBuffer: { stone: 12, ore: 3 },
      cart: { phase: 'up', phaseLeftSec: 2, tripDepth: 80, load: { stone: 30, gold: 1 }, lastDelivery: null },
    },
  };
  mem.set(SAVE_KEY, JSON.stringify(v7));
  const loaded = loadGame()!.state as unknown as Record<string, unknown>;
  const res = loaded.resources as Record<string, number>;
  expect(res.stone).toBeCloseTo(142); // 100 + 12 at the face + 30 on the cart
  expect(res.ore).toBeCloseTo(8);
  expect(res.gold).toBeCloseTo(1);
  expect('cart' in loaded).toBe(false);
  expect('cartBuffer' in loaded).toBe(false);
});

test('v8 migration tolerates a save with no cart fields at all', () => {
  mem.set(SAVE_KEY, JSON.stringify({ version: 7, savedAt: 3, state: { depth: 55 } }));
  const loaded = loadGame()!.state;
  expect(loaded.depth).toBe(55);
  expect(loaded.resources.stone).toBe(15); // filled from initialState
});
```

- [ ] **Step 2: Run the tests and watch them fail**

Run: `npx vitest run src/game/save.test.ts`

Expected: FAIL. `SAVE_VERSION` is still 7, so both saves load unmigrated: the first test fails on `expected 100 to be close to 142`, and `'cartBuffer' in loaded` is still `true`. (The second test passes already — it is a regression guard for the migration about to be written.)

- [ ] **Step 3: Bump the version and add the migration**

In `src/game/save.ts`, line 10:

```ts
export const SAVE_VERSION = 8;
```

Add to the `MIGRATIONS` table, after the `7:` entry:

```ts
  // v8 (Phase 4, cart removal): mining credits resources directly. Pay out
  // whatever was still at the dig face or riding the cart, then drop the fields.
  8: (s) => {
    const { cart, cartBuffer, ...rest } = s;
    const resources: Record<string, number> = { ...(rest.resources as Record<string, number> | undefined) };
    const load = (cart as { load?: Record<string, number> | null } | undefined)?.load;
    for (const batch of [cartBuffer as Record<string, number> | undefined, load]) {
      if (!batch) continue;
      for (const [rid, v] of Object.entries(batch)) {
        if (typeof v === 'number') resources[rid] = (resources[rid] ?? 0) + v;
      }
    }
    return { ...rest, resources };
  },
```

- [ ] **Step 4: Run the save tests**

Run: `npx vitest run src/game/save.test.ts`

Expected: PASS, including the existing `v1 save migrates through the whole chain to the current version` — a v1 save has no `resources`, and the spread of `undefined` yields `{}`, which the `initialState` merge then fills.

- [ ] **Step 5: Run the full suite and typecheck**

Run: `npx vitest run` then `npx tsc --noEmit`

Expected: PASS and clean.

- [ ] **Step 6: Commit**

```bash
git add src/game/save.ts src/game/save.test.ts
git commit -m "feat: save v8 migration credits the in-flight haul"
```

---

### Task 4: Remove the cart visual and mark the old spec superseded

The simulation no longer has a cart; a sprite riding the shaft would be telling the player about a mechanic that does not exist.

**Files:**
- Delete: `src/ui/mine/MineCartLayer.tsx`
- Modify: `src/ui/MineWorld.tsx:8,179-180`, `src/styles.css:726-746,858-859`, `src/ui/mine/MineActivityLayer.tsx:14,128`, `docs/superpowers/specs/2026-07-19-cart-courier-design.md:1-6`

**Interfaces:**
- Consumes: nothing from Tasks 1-3 at the type level; `MineCartLayer` is the last reader of `useGame((s) => s.cart…)`, so this task is what makes the store selectors in `src/ui` consistent with the state shape from Task 2.
- Produces: no exported symbols. `MineActivityLayer` keeps its existing props (`{ workerFloorPx?: number }`).

- [ ] **Step 1: Delete the cart layer component**

```bash
git rm src/ui/mine/MineCartLayer.tsx
```

- [ ] **Step 2: Unmount it from the mine world**

In `src/ui/MineWorld.tsx`, remove the import on line 8 (`import { MineCartLayer } from './mine/MineCartLayer';`) and the render site at lines 179-180:

```tsx
        {/* haul-cycle cart riding the painted pipe */}
        <MineCartLayer />
```

Leave the surrounding `MineChunks` and `dig-face` blocks untouched. The painted pipe on the shaft wall stays — it is part of the `shaft-interior` tile art, not a cart asset.

- [ ] **Step 3: Remove the cart styles**

In `src/styles.css`, delete lines 726-745 — the `/* Haul-cycle cart: … */` comment block through `.cart-float { left: 84%; }` — leaving one blank line before `.mine-dust span`. Then, inside the `@media (prefers-reduced-motion: reduce)` block, delete lines 858-859:

```css
  .mine-cart-rig { transition: none; }
  .cart-pile--grow .cart-pile, .cart-pile--dump .cart-pile { animation: none; transform: scaleY(1); }
```

- [ ] **Step 4: Fix the stale copy in the activity layer**

In `src/ui/mine/MineActivityLayer.tsx`, line 14, drop "cart" from the header comment:

```tsx
// face — dwarf tokens, floating resource deltas and bottleneck hints.
```

Line 128 — the `haulage` bottleneck is "miners at capacity, build a Mine Shaft", which the cart tag never described. Reword the tag only; the id, label and hint in `forecast.ts` stay as they are:

```tsx
      {bottleneckId === 'haulage' && <span className="mine-bottleneck-hint hint-haulage">⛏ Crew capped</span>}
```

Leave the `hint-haulage` class name — it is styled in `styles.css` and matches the bottleneck id.

- [ ] **Step 5: Verify nothing references the cart any more**

Run: `npx tsc --noEmit`

Expected: clean.

Run: `git grep -in "cart" -- "src/*.ts" "src/*.tsx" "src/*.css" | grep -vi "cartoon\|oreCarts\|Haulage"`

Expected: no output. Any hit is a leftover reference — remove it.

- [ ] **Step 6: Mark the superseded spec**

In `docs/superpowers/specs/2026-07-19-cart-courier-design.md`, replace line 3 with:

```markdown
Date: 2026-07-19. Status: SUPERSEDED by
`docs/superpowers/specs/2026-07-24-remove-haul-cart-design.md` (2026-07-24) —
the cart was removed and mining now credits resources directly. Kept for the
record; do not implement.
```

Leave the rest of the document as historical record. `CLAUDE.md` and `AGENTS.md` never described the cart mechanic, so they need no edit.

- [ ] **Step 7: Run the full suite**

Run: `npx vitest run`

Expected: PASS.

- [ ] **Step 8: Commit**

```bash
git add -A src/ui src/styles.css docs/superpowers/specs/2026-07-19-cart-courier-design.md
git commit -m "feat: remove the cart visual from the mine"
```

- [ ] **Step 9: Owner visual check**

Ask the owner to run `npm run dev` and confirm in the mine: no cart on the shaft pipe, floating `+N 🪨` texts at the dig face now flow evenly instead of pulsing once per haul, and the bottleneck tag reads "⛏ Crew capped" when miners hit the cap. This is the only check the test suite cannot make — the project has no component tests, and the owner is the visual reviewer.
