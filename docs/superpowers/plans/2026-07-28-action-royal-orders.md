# Action Royal Orders Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Royal Orders stop being a stockpile check and become work done during the order — eleven action orders whose timer and progress both freeze offline, plus two state orders that may finish while the player is away and whose targets are generated from the hold's current standing.

**Architecture:** The config goal becomes a tagged union (`liveDelta` / `liveDuration` / `state`) instead of a `progress(s)` closure over the stockpile. `ActiveOrder` carries its own frozen `target` and accumulated `progress`; the tick advances that progress from the same `TickContext` deltas `awards.ts` already consumes. Offline pausing needs no new code — `offline.ts` restores `activeOrders` wholesale, so a progress counter living inside the order is frozen for free, while state orders read live state and therefore still advance.

**Tech Stack:** Vite + React + TypeScript + Zustand; vitest.

## Global Constraints

- Game copy is **English**. Communication with the user: Ukrainian.
- Balance numbers live in `src/config/`. Nothing here hardcodes a target in game logic or UI.
- **`deliver` stays a separate axis from `progress`.** Progress gates *when* a claim is possible; deliver is *what it costs*. Deliver is always smaller than the production target — the player mines 800 and hands over 500.
- **Ale progress counts gross brewed, never net stock.** Dwarves drink in parallel, so stock movement understates the brewers' work. The same applies to every mined metric: they come from `TickContext` deltas, not from resource diffs.
- **No new runtime dependencies.**
- This task **does** change the save format (`ActiveOrder` gains fields). `SAVE_VERSION` is bumped once, in Task 2, with a migration. No other task touches it.
- Do NOT run `npm run test` / `npm run build` automatically (CLAUDE.md). The single-file `npx vitest run` commands in the steps, and the Task 8 checkpoint, are the only sanctioned runs.

---

## Design decisions (owner-approved, 2026-07-28)

Recorded so no task quietly re-litigates them.

**Progress lives in the order, not in a baseline.** A baseline captured at draw time and diffed against a cumulative record would lose the player's work across a session boundary: brew 70/100, close the game, and a re-baseline on return throws the 70 away. Storing the accumulated figure means the order reads 70/100 and 3:42 before closing and 70/100 and 3:42 after reopening.

**Offline freezes action orders completely.** Both the timer and the progress. This falls out of `offline.ts:57` restoring `s.activeOrders` after the simulation, so the implementation is "put the counter in the right place", not "write a pause".

**Two orders stay stateful and may complete offline:** `pushDeep` and `goldHoard`. Coming back to one finished big order plus two short live ones is the retention shape we want.

**Those two get personal targets fixed at draw time.** A fixed 300 m / 200 Gold in a random pool can be passed before the order is ever drawn; `drawable` then withholds it forever. For `goldHoard` that is severe — it grants a permanent modifier, so the modifier can become unreachable. Targets are generated from current standing instead:

- `pushDeep`: `Math.ceil((depth + 75) / 25) * 25` — always ahead, always a round number.
- `goldHoard`: `gold + scaledTarget` — always above what is already banked.

**Merry is continuous, method time is cumulative.** "Keep the hold merry for 2 minutes" resets on a strike; "Mine in Selective mode for 90 seconds" just totals up. Different verbs, different feel.

---

## File Structure

| File | Responsibility |
|---|---|
| `src/config/orders.ts` (modify) | `OrderGoal` union; all 13 templates restated as goals; deliver amounts retuned below target |
| `src/game/types.ts` (modify) | `ActiveOrder` gains `target` and `progress`; `GameRecords` gains `totalStoneMined`, `totalGemsMined`, `chunksCompleted` |
| `src/game/systems/context.ts` (modify) | `TickContext` gains `gemsMined` |
| `src/game/systems/mining.ts` (modify) | route gem yield into `ctx.gemsMined` |
| `src/game/records.ts` (modify) | seed the three new counters |
| `src/game/awards.ts` (modify) | accumulate the three new counters |
| `src/game/orderProgress.ts` (new) | one pure function advancing an `ActiveOrder`'s progress from a tick |
| `src/game/orderProgress.test.ts` (new) | its tests |
| `src/game/orders.ts` (modify) | target generation at draw; status reads stored target/progress; `drawable` no longer withholds by goal state |
| `src/game/store.ts` (modify) | `mineChunkClick` counts a completed chunk |
| `src/game/save.ts` (modify) | `SAVE_VERSION` bump + migration filling `target`/`progress` on in-flight orders |
| `src/ui/OrdersPanel.tsx` (modify) | two lines: Produced and Ready to ship |

---

## Task 1: The goal model in config

**Files:**
- Modify: `src/config/orders.ts`

**Interfaces:**
- Produces:
  - `export type OrderMetric = 'stoneMined' | 'oreMined' | 'goldMined' | 'gemsMined' | 'aleBrewed' | 'ingotsSmelted' | 'surveysCompleted' | 'chunksCompleted'`
  - `export type OrderCondition = 'merry' | 'selective' | 'bulk'`
  - `export type OrderGoal` — the three-armed union below
  - `OrderConfig.goal: OrderGoal` replaces `OrderConfig.progress`
  - `export function orderGoalTarget(goal: OrderGoal, s: GameState, factor: number): number`

- [ ] **Step 1: Replace the `progress` closure with a goal union**

In `src/config/orders.ts`, replace the `OrderConfig` interface's `progress` line and add the union above it:

```ts
// What an order actually asks for. Three kinds, because they behave
// differently offline and that difference is the whole point of the rework:
//
//  liveDelta    — work done DURING the order (stone mined, ale brewed). The
//                 count lives on the ActiveOrder and freezes while away.
//  liveDuration — time spent in a state during the order. Same freezing.
//  state        — a standing the hold reaches. Read from live state, so it
//                 keeps advancing offline; the player can come back to a
//                 finished one.
//
// A stockpile check is deliberately NOT expressible here. That was the old
// model, and it let a rich player close an order the instant it was drawn.
export type OrderMetric =
  | 'stoneMined'
  | 'oreMined'
  | 'goldMined'
  | 'gemsMined'
  | 'aleBrewed'
  | 'ingotsSmelted'
  | 'surveysCompleted'
  | 'chunksCompleted';

export type OrderCondition = 'merry' | 'selective' | 'bulk';

export type OrderGoal =
  | { kind: 'liveDelta'; metric: OrderMetric; target: number }
  | { kind: 'liveDuration'; condition: OrderCondition; targetSec: number; resetOnBreak: boolean }
  // `personalTarget` makes the goal relative to where the hold already stands
  // when the order is drawn. Without it a fixed target can be passed before the
  // order is ever offered, and `drawable` then withholds it forever — fatal for
  // goldHoard, which grants a permanent modifier.
  | { kind: 'state'; metric: 'depth' | 'goldStock'; personalTarget: (s: GameState) => number };
```

and in `OrderConfig` replace:

```ts
  progress: (s: GameState) => { current: number; target: number };
```

with:

```ts
  goal: OrderGoal;
```

- [ ] **Step 2: Add the target resolver**

Append to `src/config/orders.ts`:

```ts
// The target an instance is created with. Tier scaling is applied here, once,
// at draw time — the resulting number is then frozen onto the ActiveOrder so a
// mid-order config edit cannot move the goalposts under the player.
export function orderGoalTarget(goal: OrderGoal, s: GameState, factor: number): number {
  if (goal.kind === 'liveDuration') return goal.targetSec; // durations do not scale
  if (goal.kind === 'state') return goal.personalTarget(s);
  return Math.ceil(goal.target * factor);
}
```

- [ ] **Step 3: Restate all thirteen templates**

Replace each `progress:` line with its `goal:`, and retune `deliver` so it is meaningfully below the production target. Full replacement list — use these exact numbers:

| id | goal | deliver |
|---|---|---|
| `wallStone` | `{ kind: 'liveDelta', metric: 'stoneMined', target: 800 }` | `{ stone: 500 }` |
| `smithsOre` | `{ kind: 'liveDelta', metric: 'oreMined', target: 160 }` | `{ ore: 100 }` |
| `feastAle` | `{ kind: 'liveDelta', metric: 'aleBrewed', target: 200 }` | `{ ale: 120 }` |
| `armoryIngots` | `{ kind: 'liveDelta', metric: 'ingotsSmelted', target: 40 }` | `{ ingot: 25 }` |
| `ingotQuota` | `{ kind: 'liveDelta', metric: 'ingotsSmelted', target: 65 }` | `{ ingot: 40 }` |
| `surveyPact` | `{ kind: 'liveDelta', metric: 'surveysCompleted', target: 1 }` | (none) |
| `gemCut` | `{ kind: 'liveDelta', metric: 'gemsMined', target: 24 }` | `{ gem: 15 }` |
| `oreTithe` | `{ kind: 'liveDelta', metric: 'oreMined', target: 240 }` | `{ ore: 150 }` |
| `cellarTithe` | `{ kind: 'liveDelta', metric: 'aleBrewed', target: 200 }` | `{ ale: 120 }` |
| `goldTribute` | `{ kind: 'liveDelta', metric: 'goldMined', target: 240 }` | `{ gold: 150 }` |
| `gemTribute` | `{ kind: 'liveDelta', metric: 'gemsMined', target: 32 }` | `{ gem: 20 }` |
| `pushDeep` | `{ kind: 'state', metric: 'depth', personalTarget: (s) => Math.ceil((s.depth + 75) / 25) * 25 }` | (none) |
| `goldHoard` | `{ kind: 'state', metric: 'goldStock', personalTarget: (s) => s.resources.gold + 200 }` | (none) |

Also update each title so it names the action rather than the stockpile — e.g. `wallStone` becomes `'Mine 800 Stone for the walls'`, `feastAle` becomes `'Brew 200 Ale for a royal feast'` (already correct), `goldHoard` becomes `'Add 200 Gold to the treasury'`. Titles are English copy; keep them short enough for the card.

Add three new templates using the goal kinds that have no template yet, so the pool exercises them:

```ts
  {
    id: 'steadyShift',
    title: 'Keep the hold merry for 2 minutes',
    minDepth: 25,
    durationSec: 420,
    goal: { kind: 'liveDuration', condition: 'merry', targetSec: 120, resetOnBreak: true },
    reward: { resources: { stone: 200 } },
  },
  {
    id: 'carefulSeam',
    title: 'Work a seam carefully for 90 seconds',
    minDepth: 75,
    durationSec: 420,
    goal: { kind: 'liveDuration', condition: 'selective', targetSec: 90, resetOnBreak: false },
    reward: { resources: { ore: 40 } },
  },
  {
    id: 'looseRock',
    title: 'Clear 2 loose rock chunks',
    minDepth: 10,
    durationSec: 300,
    goal: { kind: 'liveDelta', metric: 'chunksCompleted', target: 2 },
    reward: { resources: { ale: 25 } },
  },
```

- [ ] **Step 4: Typecheck to find every consumer**

Run: `npx tsc --noEmit`
Expected: errors in `src/game/orders.ts` and `src/ui/OrdersPanel.tsx` where `config.progress` was called. These are fixed in Tasks 3 and 7 — leave them for now and move on; do not patch them here.

- [ ] **Step 5: Commit**

```bash
git add src/config/orders.ts
git commit -m "feat(config): royal order goals become actions, not stockpile checks"
```

---

## Task 2: ActiveOrder carries its target and progress

**Files:**
- Modify: `src/game/types.ts`
- Modify: `src/game/save.ts`
- Modify: `src/game/save.test.ts`

**Interfaces:**
- Produces: `ActiveOrder` with `target: number` and `progress: number`.

- [ ] **Step 1: Extend the type**

In `src/game/types.ts` replace the `ActiveOrder` interface:

```ts
export interface ActiveOrder {
  templateId: string;
  remainingSec: number; // game-time
  tier: number; // completions of this template when drawn; frozen for this instance
  // Frozen at draw time. State orders compute a personal target from the hold's
  // standing, so this cannot be derived from config alone after the fact.
  target: number;
  // Work done since the order was drawn. Lives here rather than as a baseline
  // diffed against a cumulative record so it survives a session boundary: 70/100
  // before closing the game is still 70/100 on return. Unused by state orders,
  // which read live state instead.
  progress: number;
}
```

- [ ] **Step 2: Write the failing migration test**

Append to `src/game/save.test.ts`:

```ts
test('v9 orders are migrated with a target and zeroed progress', () => {
  const v9 = {
    version: 9,
    savedAt: 1,
    state: {
      depth: 300,
      activeOrders: [
        { templateId: 'wallStone', remainingSec: 120, tier: 0 },
        { templateId: 'pushDeep', remainingSec: 300, tier: 0 },
      ],
    },
  };
  mem.set(SAVE_KEY, JSON.stringify(v9));
  const loaded = loadGame()!;
  for (const o of loaded.activeOrders) {
    expect(o.target).toBeGreaterThan(0);
    expect(o.progress).toBe(0);
  }
  // The in-flight timer is untouched by the migration.
  expect(loaded.activeOrders[0].remainingSec).toBe(120);
});
```

- [ ] **Step 3: Run it to verify it fails**

Run: `npx vitest run src/game/save.test.ts -t "v9 orders"`
Expected: FAIL — `target` is undefined.

- [ ] **Step 4: Bump the version and add the migration**

In `src/game/save.ts` change `export const SAVE_VERSION = 9;` to `10`, and add to `MIGRATIONS`:

```ts
  // v10: Royal Orders became action goals. In-flight orders predate the stored
  // target/progress, so give them this instance's target and a fresh count.
  // Zeroing progress is the honest choice: the old model never recorded work
  // done, so there is nothing to carry over, and starting the count at zero is
  // strictly kinder than declaring the order already failed.
  10: (s) => ({
    ...s,
    activeOrders: ((s.activeOrders as ActiveOrder[] | undefined) ?? []).map((o) => {
      const cfg = ORDER_MAP[o.templateId];
      return {
        ...o,
        target: cfg
          ? orderGoalTarget(cfg.goal, s as unknown as GameState, isScaling(cfg) ? ORDER_TIER_GROWTH ** (o.tier ?? 0) : 1)
          : 1,
        progress: 0,
      };
    }),
  }),
```

Add the imports `ORDER_MAP`, `ORDER_TIER_GROWTH`, `orderGoalTarget` from `../config/orders` and `isScaling` from `./orders`.

- [ ] **Step 5: Run the save tests**

Run: `npx vitest run src/game/save.test.ts`
Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add src/game/types.ts src/game/save.ts src/game/save.test.ts
git commit -m "feat: orders carry their own frozen target and live progress"
```

---

## Task 3: Draw and status against the stored target

**Files:**
- Modify: `src/game/orders.ts`
- Modify: `src/game/orders.test.ts`

**Interfaces:**
- Consumes: `orderGoalTarget`, `OrderGoal` (Task 1); `ActiveOrder.target/progress` (Task 2).
- Produces: `orderStatus` unchanged in shape — `current`/`target` now come from the order, not from a config closure.

- [ ] **Step 1: Freeze the target when the order is drawn**

In `refillOrders`, replace the push:

```ts
    active.push({ templateId: pick.id, remainingSec: pick.durationSec, tier: s.orderTiers[pick.id] ?? 0 });
```

with:

```ts
    const tier = s.orderTiers[pick.id] ?? 0;
    const factor = isScaling(pick) ? ORDER_TIER_GROWTH ** tier : 1;
    active.push({
      templateId: pick.id,
      remainingSec: pick.durationSec,
      tier,
      // Resolved once, here: a state order's target is personal to the hold's
      // standing right now, and every target must stay put for this instance.
      target: orderGoalTarget(pick.goal, s, factor),
      progress: 0,
    });
```

- [ ] **Step 2: Read status from the order**

Replace the body of `orderStatus` between `const config = ...` and the return:

```ts
export function orderStatus(s: GameState, order: ActiveOrder): OrderStatus | null {
  const config = ORDER_MAP[order.templateId];
  if (!config) return null;
  const factor = isScaling(config) ? ORDER_TIER_GROWTH ** order.tier : 1;
  const deliver = config.deliver ? scaleCost(config.deliver, factor, Math.ceil) : undefined;
  const reward = {
    resources: config.reward.resources ? scaleCost(config.reward.resources, factor, Math.round) : undefined,
    modifier: config.reward.modifier,
  };
  // State goals read live state — that is exactly why they can finish offline.
  // Everything else reads the counter frozen into the order.
  const current =
    config.goal.kind === 'state'
      ? config.goal.metric === 'depth'
        ? s.depth
        : s.resources.gold
      : order.progress;
  const target = order.target;
  const complete = current >= target;
  const claimable = complete && (!deliver || canAfford(s.resources, deliver));
  return { order, config, current, target, deliver, reward, complete, claimable };
}
```

- [ ] **Step 3: Stop withholding drawable orders by goal state**

In `drawable`, replace the trailing block:

```ts
    if (o.deliver) return true;
    const { current, target } = o.progress(s);
    return current < target;
```

with:

```ts
    // Nothing is withheld for being "already done" any more. Action goals start
    // at zero by construction, and state goals get a personal target above the
    // hold's current standing — so neither can spawn pre-completed. This is
    // what stops goldHoard's permanent modifier becoming unreachable once the
    // player banks 200 Gold before the order is ever offered.
    return true;
```

- [ ] **Step 4: Update the existing order tests**

`src/game/orders.test.ts` constructs `ActiveOrder` literals and asserts stockpile progress. Update every literal to include `target` and `progress`, and change stockpile assertions to progress assertions. Add:

```ts
test('a rich hold cannot close an action order on the spot', () => {
  const s = initialState();
  s.resources.stone = 50_000;
  const drawn = refillOrders({ ...s, activeOrders: [] }, () => 0);
  for (const o of drawn) {
    const st = orderStatus(s, o)!;
    if (st.config.goal.kind !== 'state') expect(st.complete).toBe(false);
  }
});

test('state orders are drawn with a target ahead of the hold', () => {
  const s = { ...initialState(), depth: 286, resources: { ...initialState().resources, gold: 340 } };
  const push = refillOrders({ ...s, activeOrders: [] }, () => 0).find((o) => o.templateId === 'pushDeep');
  if (push) expect(push.target).toBeGreaterThan(286);
});
```

- [ ] **Step 5: Run the order tests**

Run: `npx vitest run src/game/orders.test.ts`
Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add src/game/orders.ts src/game/orders.test.ts
git commit -m "feat: orders draw a frozen target and report progress from it"
```

---

## Task 4: The missing metrics

**Files:**
- Modify: `src/game/systems/context.ts`, `src/game/systems/mining.ts`
- Modify: `src/game/types.ts` (`GameRecords`), `src/game/records.ts`, `src/game/awards.ts`
- Modify: `src/game/store.ts` (`mineChunkClick`)

**Interfaces:**
- Produces: `TickContext.gemsMined`; `GameRecords.totalStoneMined`, `.totalGemsMined`, `.chunksCompleted`.

- [ ] **Step 1: Route gems through the tick context**

In `src/game/systems/context.ts` add `gemsMined: number;` beside `goldMined` in the interface, and `gemsMined: 0,` in `createTickContext`.

In `src/game/systems/mining.ts`, beside the existing routing:

```ts
    if (rid === 'ore') ctx.oreMined += gained;
    if (rid === 'gold') ctx.goldMined += gained;
```

add:

```ts
    if (rid === 'gem') ctx.gemsMined += gained;
```

- [ ] **Step 2: Add the three record counters**

In `src/game/types.ts` add to `GameRecords`: `totalStoneMined: number;`, `totalGemsMined: number;`, `chunksCompleted: number;`.

In `src/game/records.ts` seed all three at `0` in `initialRecords()`. `mergeRecords` already spreads `initialRecords()` first, so old saves default cleanly with no migration.

In `src/game/awards.ts`, beside `totalOreMined`, accumulate:

```ts
    totalStoneMined: records.totalStoneMined + Math.max(0, ctx.stoneMined),
    totalGemsMined: records.totalGemsMined + Math.max(0, ctx.gemsMined),
```

`chunksCompleted` is not a tick delta — it is incremented in Step 3.

- [ ] **Step 3: Count a completed chunk**

Chunks are mined by clicking, outside the tick, so the counter is bumped in the store action rather than in `awards.ts`. In `src/game/store.ts`, inside `mineChunkClick`, on the branch that mines the chunk OUT (the last click — the same branch that already rolls a find), increment `records.chunksCompleted` by 1 and advance any active `chunksCompleted` order by 1 (using `advanceOrderProgress` from Task 5 with a synthetic one-off amount).

Read the existing `mineChunkClick` implementation before editing and follow its state-update style.

- [ ] **Step 4: Typecheck**

Run: `npx tsc --noEmit`
Expected: errors only where Task 5 and Task 7 still have work.

- [ ] **Step 5: Commit**

```bash
git add src/game/systems/context.ts src/game/systems/mining.ts src/game/types.ts src/game/records.ts src/game/awards.ts src/game/store.ts
git commit -m "feat: track stone mined, gems mined and chunks cleared"
```

---

## Task 5: Advancing order progress (TDD)

**Files:**
- Create: `src/game/orderProgress.ts`, `src/game/orderProgress.test.ts`
- Modify: `src/game/systems/progression.ts`

**Interfaces:**
- Produces: `export function advanceOrders(orders: ActiveOrder[], ctx: TickContext): ActiveOrder[]` — returns the same array reference when nothing changed, matching `tickOrders`' contract.
- Consumes: `ORDER_MAP`, `TickContext`.

- [ ] **Step 1: Write the failing tests**

Create `src/game/orderProgress.test.ts`:

```ts
import { expect, test } from 'vitest';
import { advanceOrders } from './orderProgress';
import { createTickContext } from './systems/context';
import { initialState } from './store';
import type { ActiveOrder } from './types';

function ctxWith(over: Record<string, number | boolean>) {
  return Object.assign(createTickContext(initialState(), 1, 0, () => 0.5), over);
}

function order(templateId: string, over: Partial<ActiveOrder> = {}): ActiveOrder {
  return { templateId, remainingSec: 300, tier: 0, target: 100, progress: 0, ...over };
}

test('a liveDelta order accumulates the tick delta for its metric only', () => {
  const orders = [order('wallStone'), order('feastAle')];
  const next = advanceOrders(orders, ctxWith({ stoneMined: 12, aleBrewed: 3 }));
  expect(next[0].progress).toBeCloseTo(12);
  expect(next[1].progress).toBeCloseTo(3);
});

test('ale progress is gross brewed, not net of what the dwarves drank', () => {
  // 30 brewed while 25 were drunk is 30 of work, not 5.
  const next = advanceOrders([order('feastAle')], ctxWith({ aleBrewed: 30, aleConsumed: 25 }));
  expect(next[0].progress).toBeCloseTo(30);
});

test('a continuous duration goal resets when the condition breaks', () => {
  const merry = ctxWith({ merry: true });
  const dry = ctxWith({ merry: false });
  let orders = [order('steadyShift', { target: 120 })];
  orders = advanceOrders(orders, merry);
  orders = advanceOrders(orders, merry);
  expect(orders[0].progress).toBeCloseTo(2);
  orders = advanceOrders(orders, dry);
  expect(orders[0].progress).toBe(0); // resetOnBreak
});

test('a cumulative duration goal keeps its total across a break', () => {
  const sel = { ...initialState(), miningMethod: 'selective' as const };
  const on = Object.assign(createTickContext(sel, 1, 0, () => 0.5), {});
  const off = createTickContext(initialState(), 1, 0, () => 0.5); // balanced
  let orders = [order('carefulSeam', { target: 90 })];
  orders = advanceOrders(orders, on);
  orders = advanceOrders(orders, off);
  orders = advanceOrders(orders, on);
  expect(orders[0].progress).toBeCloseTo(2); // the balanced tick added nothing, but nothing was lost
});

test('state orders are never advanced by the tick', () => {
  const orders = [order('pushDeep', { target: 375 })];
  const next = advanceOrders(orders, ctxWith({ stoneMined: 500 }));
  expect(next[0].progress).toBe(0);
});

test('an unchanged pass returns the same array reference', () => {
  const orders = [order('pushDeep')];
  expect(advanceOrders(orders, ctxWith({}))).toBe(orders);
});
```

- [ ] **Step 2: Run to verify it fails**

Run: `npx vitest run src/game/orderProgress.test.ts`
Expected: FAIL — cannot resolve `./orderProgress`.

- [ ] **Step 3: Implement**

Create `src/game/orderProgress.ts`:

```ts
import { ORDER_MAP, type OrderCondition, type OrderMetric } from '../config/orders';
import type { TickContext } from './systems/context';
import type { ActiveOrder } from './types';

// Advances every live order's progress from one tick. State goals are absent
// on purpose: they read live state in orderStatus, which is what lets them
// finish while the player is away.
//
// This runs only in the live tick pipeline. Offline never reaches it, because
// offline.ts restores activeOrders wholesale after the simulation — so an
// action order's progress and timer are both frozen for the away period
// without a single line of pause logic.
function metricAmount(metric: OrderMetric, ctx: TickContext): number {
  switch (metric) {
    case 'stoneMined': return ctx.stoneMined;
    case 'oreMined': return ctx.oreMined;
    case 'goldMined': return ctx.goldMined;
    case 'gemsMined': return ctx.gemsMined;
    // Gross brewed, never the change in stock: the dwarves drink in parallel,
    // so net movement would credit the brewers with a fraction of their work.
    case 'aleBrewed': return ctx.aleBrewed;
    case 'ingotsSmelted': return ctx.ingotsSmelted;
    default: return 0; // surveysCompleted and chunksCompleted are event-driven
  }
}

function conditionHolds(condition: OrderCondition, ctx: TickContext): boolean {
  if (condition === 'merry') return ctx.merry;
  return ctx.prev.miningMethod === condition;
}

export function advanceOrders(orders: ActiveOrder[], ctx: TickContext): ActiveOrder[] {
  if (orders.length === 0) return orders;
  let changed = false;
  const out = orders.map((o) => {
    const goal = ORDER_MAP[o.templateId]?.goal;
    if (!goal || goal.kind === 'state') return o;

    if (goal.kind === 'liveDuration') {
      const holds = conditionHolds(goal.condition, ctx);
      if (holds) {
        changed = true;
        return { ...o, progress: o.progress + ctx.dt };
      }
      if (goal.resetOnBreak && o.progress !== 0) {
        changed = true;
        return { ...o, progress: 0 };
      }
      return o;
    }

    const gained = metricAmount(goal.metric, ctx);
    if (gained <= 0) return o;
    changed = true;
    return { ...o, progress: o.progress + gained };
  });
  return changed ? out : orders;
}

// Event-driven metrics (a cleared chunk, a finished survey) are not tick
// deltas, so they are pushed in from where they happen.
export function bumpOrderMetric(orders: ActiveOrder[], metric: OrderMetric, amount = 1): ActiveOrder[] {
  let changed = false;
  const out = orders.map((o) => {
    const goal = ORDER_MAP[o.templateId]?.goal;
    if (goal?.kind !== 'liveDelta' || goal.metric !== metric) return o;
    changed = true;
    return { ...o, progress: o.progress + amount };
  });
  return changed ? out : orders;
}
```

- [ ] **Step 4: Run to verify it passes**

Run: `npx vitest run src/game/orderProgress.test.ts`
Expected: PASS.

- [ ] **Step 5: Wire it into the tick**

In `src/game/systems/progression.ts`, the orders block currently reads:

```ts
  const ticked = tickOrders(out, ctx.dt);
  if (ticked) out = { ...out, activeOrders: ticked };
```

Advance progress before the countdown, so an order that completes on the same tick it expires still counts:

```ts
  const advanced = advanceOrders(out.activeOrders, ctx);
  if (advanced !== out.activeOrders) out = { ...out, activeOrders: advanced };
  const ticked = tickOrders(out, ctx.dt);
  if (ticked) out = { ...out, activeOrders: ticked };
```

Also bump `surveysCompleted` where the survey completes in this same file, using `bumpOrderMetric(out.activeOrders, 'surveysCompleted')`.

- [ ] **Step 6: Typecheck and commit**

Run: `npx tsc --noEmit`

```bash
git add src/game/orderProgress.ts src/game/orderProgress.test.ts src/game/systems/progression.ts
git commit -m "feat: orders accumulate live progress from the tick"
```

---

## Task 6: Offline leaves action orders untouched (TDD)

**Files:**
- Modify: `src/game/offline.test.ts`

This task adds no production code. `offline.ts` already restores `activeOrders`; the point is to pin that behaviour with a test so a future edit cannot silently unfreeze action orders.

- [ ] **Step 1: Write the test**

Append to `src/game/offline.test.ts`:

```ts
test('an action order is frozen across an absence: same progress, same timer', () => {
  const s = { ...initialState(), workers: { miner: 5, smith: 0, brewer: 2, scout: 0 } };
  s.buildings = { ...s.buildings, brewery: 1 };
  s.activeOrders = [
    { templateId: 'feastAle', remainingSec: 222, tier: 0, target: 100, progress: 70 },
  ];

  const away = simulateOffline(s, 6 * 3600 * 1000); // six hours of brewing

  const order = away.state.activeOrders.find((o) => o.templateId === 'feastAle')!;
  expect(order.progress).toBe(70); // the work done offline does not count
  expect(order.remainingSec).toBe(222); // and the window did not burn down
});

test('a state order may finish while the player is away', () => {
  const s = { ...initialState(), depth: 100, workers: { miner: 8, smith: 0, brewer: 2, scout: 0 } };
  s.buildings = { ...s.buildings, brewery: 1, mineShaft: 3 };
  s.activeOrders = [{ templateId: 'pushDeep', remainingSec: 600, tier: 0, target: 105, progress: 0 }];

  const away = simulateOffline(s, 6 * 3600 * 1000);

  // Depth is read live, so the goal can be met by the away period — the one
  // pleasant "something finished while you slept" case.
  expect(away.state.depth).toBeGreaterThan(105);
});
```

Adjust the `simulateOffline` call signature and the `away.state` accessor to match the file's existing helpers.

- [ ] **Step 2: Run it**

Run: `npx vitest run src/game/offline.test.ts`
Expected: PASS with no production change. If the first test fails, `offline.ts` is not restoring `activeOrders` as assumed — stop and report, because the whole freezing design rests on it.

- [ ] **Step 3: Commit**

```bash
git add src/game/offline.test.ts
git commit -m "test: pin that offline freezes action orders and not state ones"
```

---

## Task 7: Two lines in the panel

**Files:**
- Modify: `src/ui/OrdersPanel.tsx`

- [ ] **Step 1: Show produced and ready-to-ship separately**

The order card currently renders one progress figure. Render the goal line always, and the delivery line only when the template has one:

```tsx
              <p className="desc">
                Produced: {formatNumber(Math.floor(st.current))} / {formatNumber(st.target)}
              </p>
              {st.deliver && (
                <p className="desc">
                  Ready to ship: <CostLabel cost={heldOf(s, st.deliver)} /> / <CostLabel cost={st.deliver} />
                </p>
              )}
```

Where `heldOf` reports what the player currently holds of each delivered resource. Add it next to the component:

```tsx
// The two lines answer different questions: "have I done the work yet?" and
// "can I pay for it right now?". Collapsing them was what made a full
// stockpile look like a finished order.
function heldOf(s: GameState, deliver: Cost): Cost {
  const out: Cost = {};
  for (const rid of Object.keys(deliver) as ResourceId[]) out[rid] = Math.floor(s.resources[rid]);
  return out;
}
```

For `liveDuration` goals, render seconds rather than a raw count — use the existing `formatDuration` helper and label the line `Sustained:` instead of `Produced:`.

- [ ] **Step 2: Typecheck**

Run: `npx tsc --noEmit`
Expected: no errors anywhere — this is the last consumer of the old `config.progress`.

- [ ] **Step 3: Look at it**

With the dev server running, seed a save at 300 m with a few orders active and confirm: an order drawn while the player holds a huge stockpile shows `Produced: 0 / 800`, the Claim button is disabled, and the delivery line shows the stockpile as already sufficient.

- [ ] **Step 4: Commit**

```bash
git add src/ui/OrdersPanel.tsx
git commit -m "feat(ui): order cards separate work done from what can be shipped"
```

---

## Task 8: Verification checkpoint

- [ ] **Step 1: Full suite**

Run: `npm run test`
Expected: all pass. Expect fallout in any test constructing an `ActiveOrder` literal or asserting stockpile completion — update those to the new model rather than weakening them.

- [ ] **Step 2: Build**

Run: `npm run build`
Expected: green.

- [ ] **Step 3: Play it**

Load a deep save with a large stockpile and confirm the whole point of the rework: a freshly drawn order reads `0 / target` and cannot be claimed on sight. Then confirm a short one (`looseRock`, 2 chunks) can be finished by playing, and that closing and reopening the tab preserves both its progress and its remaining time.

- [ ] **Step 4: Commit any fixes**

---

## Self-review notes

**Coverage against the approved decision.** Progress stored in `ActiveOrder`, not a baseline — Task 2. Offline freezes action orders — Task 5's placement plus Task 6's pin. Eleven action orders and two state orders — Task 1's table. Personal targets for `pushDeep`/`goldHoard` — Task 1 plus Task 3 Step 1. `deliver` kept separate and tuned below target — Task 1's table. Ale counted gross — Task 5's `metricAmount` and its dedicated test. Two UI lines — Task 7. Merry continuous with reset, Selective cumulative — Task 1's `resetOnBreak` flag and Task 5's duration branch.

**Type consistency.** `OrderGoal`, `OrderMetric`, `OrderCondition` and `orderGoalTarget` are defined in Task 1 and consumed by name in Tasks 2, 3 and 5. `ActiveOrder.target/progress` are defined in Task 2 and consumed in Tasks 3, 5, 6 and 7. `advanceOrders` and `bumpOrderMetric` are defined in Task 5 and consumed in Tasks 4 and 5.

**Two things a reviewer should watch.** The migration in Task 2 is the only save-format change in this plan; if any other task finds itself editing `SAVE_VERSION`, something has gone wrong. And Task 6 asserts a property of code it does not change — if its first test fails, the freezing design is invalid and the plan needs revisiting rather than the test relaxing.

**Deliberately out of scope.** Rebalancing reward values against the new, harder targets. Every order now takes real work where some were instantly claimable, so the rewards are almost certainly too small — but that is a balance pass over live numbers, best done after playing the new model rather than guessed here.
