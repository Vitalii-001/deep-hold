# Repeatable Royal Orders Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Delivery orders repeat forever with targets and rewards growing ×1.35 per completion, so they stay both a goal and a resource sink at every stage.

**Architecture:** `GameState` gains `orderTiers` (completions per template) and `ActiveOrder` gains a `tier` frozen at draw time. One scaling helper in `src/game/orders.ts` produces the scaled target, deliver cost and reward, and `orderStatus` becomes the single source every consumer reads — claim logic and UI alike. Four new delivery templates give every resource a permanent sink.

**Tech Stack:** Vite + React 18 + TypeScript (strict, `noUnusedLocals`) + Zustand; Vitest.

**Spec:** `docs/superpowers/specs/2026-07-24-repeatable-royal-orders-design.md`

## Global Constraints

- Run tests with `npx vitest run <path>` for one file, `npx vitest run` for the suite. Typecheck with `npx tsc --noEmit`. The `CLAUDE.md` rule forbids running tests/build unprompted — the runs written into this plan are the exception, authorised by approving the plan.
- `noUnusedLocals` / `noUnusedParameters` are on: an import left behind after a deletion is a build failure. `vitest` does **not** typecheck — a green suite with a broken build is possible, so never skip `npx tsc --noEmit`.
- **Tier is 0-based in state and code — it equals the number of completions. The UI adds one**, so a player's first contract reads "Tier 1".
- `ORDER_TIER_GROWTH = 1.35`. Targets and deliver costs round with `Math.ceil`; reward resources round with `Math.round`.
- Scaling applies when an order has a `deliver` cost **and** its reward is not a modifier. This rule is named once as `isScaling(config)` — never re-derived inline, never a config flag.
- Untouched: `MAX_ACTIVE_ORDERS` (3), `ORDER_HISTORY_CAP` (50), reroll (free and ad), the six modifier-reward orders, `pushDeep`, `surveyPact`.
- Commit after every task.

## Spec gap closed by this plan

Order titles embed their base number — `'Deliver 500 Stone for the walls'`. At tier 3 the card would print 500 while demanding 912. The spec missed this. **Scaling orders get number-free titles** (`'Stone for the walls'`); the amount is already on the card twice, in the `current / target` line and in the `Deliver <CostLabel>` chip. Non-scaling titles keep their numbers, because those never change.

## File Structure

| File | Responsibility |
| --- | --- |
| `src/config/orders.ts` | Templates and `ORDER_TIER_GROWTH`. Data only. Gains four delivery templates. |
| `src/game/orders.ts` | `isScaling`, the scaling maths, and `orderStatus` as the one computed view of an active order. Already owns claim/refill/tick. |
| `src/game/types.ts` | `ActiveOrder.tier`, `GameState.orderTiers`. |
| `src/game/save.ts` | v9 migration: default `orderTiers`, stamp `tier` into persisted `activeOrders`. |
| `src/ui/OrdersPanel.tsx` | Renders the tier and the scaled reward from the status object. |

---

### Task 1: Tiered scaling in state and claim logic

The core. State, maths, claim, refill and the save migration land together: the migration is not separable, because without it a loaded save's board carries `tier: undefined` straight into `Math.ceil(500 * 1.35 ** undefined)` — `NaN` in the target.

**Files:**
- Modify: `src/game/types.ts:37-40,73-74`, `src/config/orders.ts:7-15,98-99`, `src/game/orders.ts:1-24,47-58,87-116`, `src/game/store.ts:63-64`, `src/game/save.ts:10,52-65`
- Test: `src/game/orders.test.ts`, `src/game/save.test.ts`, `src/game/offline.test.ts:69,71`, `src/game/economy.test.ts:39`

**Interfaces:**
- Consumes: `OrderConfig` (`config/orders.ts:7-15`), `canAfford` / `payCost` / `aleStorage` from `game/economy.ts`, `MODIFIERS` from `config/modifiers.ts`.
- Produces:
  - `ActiveOrder = { templateId: string; remainingSec: number; tier: number }`
  - `GameState.orderTiers: Record<string, number>`
  - `ORDER_TIER_GROWTH = 1.35` exported from `config/orders.ts`
  - `isScaling(config: OrderConfig): boolean` exported from `game/orders.ts`
  - `OrderStatus` gains `deliver?: Cost` and `reward: OrderConfig['reward']`, both already scaled. Tasks 3 and 4 read these instead of `config.deliver` / `config.reward`.

- [ ] **Step 1: Write the failing tests**

In `src/game/orders.test.ts`, first add `tier: 0` to every existing `ActiveOrder` literal — lines 28, 36, 49, 56, 59, 64 each contain `{ templateId: '…', remainingSec: N }`. Then append:

```ts
test('target and reward scale with the tier', () => {
  const s = richState({ activeOrders: [{ templateId: 'wallStone', remainingSec: 100, tier: 2 }] });
  const status = orderStatus(s, s.activeOrders[0])!;
  expect(status.target).toBe(912); // ceil(500 * 1.35^2)
  expect(status.deliver).toEqual({ stone: 912 });
  expect(status.reward.resources).toEqual({ ale: 73 }); // round(40 * 1.35^2)
});

test('claiming a scaling order pays the scaled cost and bumps only its own tier', () => {
  const s = richState({ activeOrders: [{ templateId: 'wallStone', remainingSec: 100, tier: 1 }] });
  s.buildings.brewery = 5; // 300 ale storage, so the scaled 54-ale reward is not capped
  s.resources.ale = 5;
  const beforeStone = s.resources.stone;
  const next = applyOrderClaim(s, 'wallStone');
  expect(next.resources.stone).toBe(beforeStone - 675); // ceil(500 * 1.35)
  expect(next.resources.ale).toBe(5 + 54); // round(40 * 1.35)
  expect(next.orderTiers).toEqual({ wallStone: 2 });
});

test('a drawn order takes the current tier and then keeps it', () => {
  // Not richState: until Task 2 lands, drawable still withholds an order whose
  // goal is already met, and a stocked hold would never be offered wallStone.
  const s = initialState();
  s.resources.stone = 0;
  s.orderTiers = { wallStone: 3 };
  const drawn = refillOrders(s, () => 0).find((o) => o.templateId === 'wallStone')!;
  expect(drawn.tier).toBe(3);

  // an order already on the board does not move when another completes
  const board = richState({
    orderTiers: { wallStone: 0 },
    activeOrders: [
      { templateId: 'wallStone', remainingSec: 100, tier: 0 },
      { templateId: 'ingotQuota', remainingSec: 100, tier: 0 },
    ],
  });
  const after = applyOrderClaim(board, 'wallStone');
  expect(after.activeOrders.find((o) => o.templateId === 'ingotQuota')!.tier).toBe(0);
});

test('modifier orders never scale and never record a tier', () => {
  const s = richState({
    depth: 120,
    orderTiers: { smithsOre: 5 }, // even if something wrote one, it must be ignored
    activeOrders: [{ templateId: 'smithsOre', remainingSec: 100, tier: 5 }],
  });
  const status = orderStatus(s, s.activeOrders[0])!;
  expect(status.target).toBe(100); // unscaled
  expect(status.deliver).toEqual({ ore: 100 });

  const next = applyOrderClaim(s, 'smithsOre');
  expect(next.orderTiers.smithsOre).toBe(5); // untouched, not incremented
});
```

In `src/game/save.test.ts`, append:

```ts
test('v9 migration stamps tier onto the board and defaults orderTiers', () => {
  const v8 = {
    version: 8,
    savedAt: 3,
    state: { depth: 150, activeOrders: [{ templateId: 'wallStone', remainingSec: 42 }] },
  };
  mem.set(SAVE_KEY, JSON.stringify(v8));
  const loaded = loadGame()!.state;
  expect(loaded.activeOrders).toEqual([{ templateId: 'wallStone', remainingSec: 42, tier: 0 }]);
  expect(loaded.orderTiers).toEqual({});
});
```

- [ ] **Step 2: Run both files and watch them fail**

Run: `npx vitest run src/game/orders.test.ts src/game/save.test.ts`

Expected: FAIL — `status.target` is 500 rather than 912, `next.orderTiers` is `undefined`, and the migrated save's order has no `tier`.

- [ ] **Step 3: Widen the types**

In `src/game/types.ts`, `ActiveOrder` (lines 37-40):

```ts
export interface ActiveOrder {
  templateId: string;
  remainingSec: number; // game-time
  tier: number; // completions of this template when drawn; frozen for this instance
}
```

And in `GameState`, directly after `ordersCompleted`:

```ts
  orderTiers: Record<string, number>; // completions per order template id — drives target/reward scaling
```

In `src/game/store.ts`, add to `initialState()` next to `ordersCompleted: []`:

```ts
    orderTiers: {},
```

In `src/game/economy.test.ts`, add `orderTiers: {},` to the `baseState` fixture next to `activeOrders: []` (line 39).

In `src/game/offline.test.ts`, lines 69 and 71 both hold `{ templateId: 'wallStone', remainingSec: 120 }` — add `, tier: 0` to each.

- [ ] **Step 4: Add the growth constant**

In `src/config/orders.ts`, next to `MAX_ACTIVE_ORDERS` at the bottom:

```ts
// Per completion, applied identically to the target/deliver amount and to the
// reward. Equal growth on both sides is deliberate: the player hands over one
// resource and is paid in another, so a constant ratio keeps the deal fair
// while the numbers track the hold's income.
export const ORDER_TIER_GROWTH = 1.35;
```

- [ ] **Step 5: Add the scaling maths and rewrite `orderStatus`**

In `src/game/orders.ts`, add `ORDER_TIER_GROWTH` to the config import on line 2 (the type import on line 1 already brings in `Cost` and `ResourceId`, leave it alone):

```ts
import { MAX_ACTIVE_ORDERS, ORDER_MAP, ORDERS, ORDER_TIER_GROWTH, type OrderConfig } from '../config/orders';
```

Replace the `OrderStatus` interface and `orderStatus` function (lines 8-24) with:

```ts
export interface OrderStatus {
  order: ActiveOrder;
  config: OrderConfig;
  current: number;
  target: number; // scaled for this instance's tier
  deliver?: Cost; // scaled
  reward: OrderConfig['reward']; // resources scaled; modifier passed through
  complete: boolean;
  claimable: boolean; // complete AND (for deliver orders) affordable to hand over
}

// A template scales when it is a delivery sink paid in resources. A permanent
// modifier granted repeatedly is not a tier, it is a bug — so those never scale.
// Named once here so a new template cannot forget to opt in.
export function isScaling(config: OrderConfig): boolean {
  return !!config.deliver && !config.reward.modifier;
}

function scaleCost(cost: Cost, factor: number, round: (n: number) => number): Cost {
  const out: Cost = {};
  for (const [rid, v] of Object.entries(cost)) out[rid as ResourceId] = round((v as number) * factor);
  return out;
}

export function orderStatus(s: GameState, order: ActiveOrder): OrderStatus | null {
  const config = ORDER_MAP[order.templateId];
  if (!config) return null;
  const base = config.progress(s);
  const factor = isScaling(config) ? ORDER_TIER_GROWTH ** order.tier : 1;
  const target = Math.ceil(base.target * factor);
  const deliver = config.deliver ? scaleCost(config.deliver, factor, Math.ceil) : undefined;
  const reward = {
    resources: config.reward.resources ? scaleCost(config.reward.resources, factor, Math.round) : undefined,
    modifier: config.reward.modifier,
  };
  const complete = base.current >= target;
  const claimable = complete && (!deliver || canAfford(s.resources, deliver));
  return { order, config, current: base.current, target, deliver, reward, complete, claimable };
}
```

- [ ] **Step 6: Claim the scaled amounts and bump the tier**

In `src/game/orders.ts`, replace the body of `applyOrderClaim` (lines 87-116) — the ale-storage rule is preserved verbatim, it just operates on the scaled reward now:

```ts
export function applyOrderClaim(s: GameState, templateId: string): GameState {
  const active = s.activeOrders.find((o) => o.templateId === templateId);
  if (!active) return s;
  const status = orderStatus(s, active);
  if (!status || !status.claimable) return s;

  let resources = status.deliver ? payCost(s.resources, status.deliver) : { ...s.resources };
  if (status.reward.resources) {
    const before = resources.ale;
    resources = grant(resources, status.reward.resources);
    if (status.reward.resources.ale) {
      // ale rewards respect storage (same rule as charter/discoveries) but never take ale away
      resources.ale = Math.max(before, Math.min(aleStorage(s), resources.ale));
    }
  }

  let permanentBonuses = s.permanentBonuses;
  const mod = status.reward.modifier;
  if (mod && MODIFIERS[mod] && !permanentBonuses.includes(mod)) {
    permanentBonuses = [...permanentBonuses, mod];
  }

  const orderTiers = isScaling(status.config)
    ? { ...s.orderTiers, [templateId]: (s.orderTiers[templateId] ?? 0) + 1 }
    : s.orderTiers;

  return {
    ...s,
    resources,
    permanentBonuses,
    orderTiers,
    activeOrders: s.activeOrders.filter((o) => o.templateId !== templateId),
    ordersCompleted: [...(s.ordersCompleted ?? []), templateId].slice(-ORDER_HISTORY_CAP),
  };
}
```

- [ ] **Step 7: Stamp the tier when drawing**

In `src/game/orders.ts`, inside `refillOrders`, replace the push (line 54):

```ts
    active.push({ templateId: pick.id, remainingSec: pick.durationSec, tier: s.orderTiers[pick.id] ?? 0 });
```

- [ ] **Step 8: Add the save migration**

In `src/game/save.ts`, line 10:

```ts
export const SAVE_VERSION = 9;
```

Append to the `MIGRATIONS` table after the `8:` entry:

```ts
  // v9 (repeatable orders): per-template completion counters, and every order
  // already on the board starts at tier 0. The stamping is the reason this
  // migration exists at all — loadGame's merge is flat, so it never reaches
  // inside the array, and an unstamped order would carry tier: undefined into
  // the scaling maths and produce NaN targets.
  9: (s) => ({
    ...s,
    orderTiers: {},
    activeOrders: Array.isArray(s.activeOrders)
      ? (s.activeOrders as Record<string, unknown>[]).map((o) => ({ ...o, tier: 0 }))
      : [],
  }),
```

- [ ] **Step 9: Run the two files, then the suite and typecheck**

Run: `npx vitest run src/game/orders.test.ts src/game/save.test.ts`

Expected: PASS.

Run: `npx vitest run` then `npx tsc --noEmit`

Expected: suite PASS; typecheck clean. A "Property 'tier' is missing" error points at an `ActiveOrder` literal that still needs `tier: 0`.

- [ ] **Step 10: Commit**

```bash
git commit -m "feat: Royal Orders scale with a per-template tier" -- \
  src/game/types.ts src/config/orders.ts src/game/orders.ts src/game/store.ts \
  src/game/save.ts src/game/orders.test.ts src/game/save.test.ts \
  src/game/offline.test.ts src/game/economy.test.ts
```

---

### Task 2: Offer delivery orders even when the player can already pay

The bug that empties the board exactly when sinks are needed most.

**Files:**
- Modify: `src/game/orders.ts:33-42`
- Test: `src/game/orders.test.ts`

**Interfaces:**
- Consumes: `isScaling` is *not* used here — the distinction is `o.deliver`, because the filter is about pre-completed goals, not about scaling.
- Produces: `drawable(s: GameState, active: ActiveOrder[]): OrderConfig[]` becomes exported. It is a pure function, and testing it directly is the only way to assert what is *excluded*: going through `refillOrders` only shows three drawn ids, so "pushDeep is absent" would pass even if the filter were deleted and pushDeep merely lost the draw.

- [ ] **Step 1: Write the failing test**

Append to `src/game/orders.test.ts`, and add `drawable` to the import block at the top of the file:

```ts
test('drawable keeps delivery sinks and drops satisfied non-delivery goals', () => {
  // 10 000 of everything: every delivery target is already met, and at 900 m the
  // "reach 300 m" goal is long past.
  const s = richState({ depth: 900 });
  const ids = drawable(s, []).map((o) => o.id);
  expect(ids).toContain('wallStone'); // a sink you can pay right now is the point
  expect(ids).toContain('ingotQuota');
  expect(ids).not.toContain('pushDeep'); // would spawn pre-completed
});
```

- [ ] **Step 2: Run and watch it fail**

Run: `npx vitest run src/game/orders.test.ts`

Expected: FAIL — `drawable` is not exported (collection error). After exporting it in the next step but before changing the filter, it would fail on `toContain('wallStone')`, because 10 000 ≥ 500 withholds it.

- [ ] **Step 3: Export `drawable` and narrow the satisfied-filter to non-delivery orders**

In `src/game/orders.ts`, add `export` to the `drawable` declaration (line 33), then replace the tail of its filter body (the last two lines):

```ts
    // "Reach 300 m" must never spawn pre-completed. A delivery order is the
    // opposite: being able to pay right now is the whole point of a sink, and
    // withholding it is what empties the board as stockpiles grow.
    if (o.deliver) return true;
    const { current, target } = o.progress(s);
    return current < target;
```

While here, update the block comment above `drawable` (lines 26-32): the sentence "isn't already satisfied (so 'reach 300 m' never spawns already-complete once you're deeper)" now applies only to non-delivery orders.

- [ ] **Step 4: Run the file**

Run: `npx vitest run src/game/orders.test.ts`

Expected: PASS, all tests.

- [ ] **Step 5: Run the suite and typecheck**

Run: `npx vitest run` then `npx tsc --noEmit`

Expected: PASS and clean. Watch `refillOrders draws up to the active order cap…` (line 18): it asserts `active[0].templateId === 'wallStone'` with `rng = () => 0`, which still holds — `wallStone` is the first entry of `ORDERS` and the only one unlocked at the starting depth.

- [ ] **Step 6: Commit**

```bash
git commit -m "fix: delivery orders stay on the board once stockpiles grow" -- \
  src/game/orders.ts src/game/orders.test.ts
```

---

### Task 3: Four new delivery templates, one sink per resource

Without these the repeatable pool is two while the board holds three — permanently under-filled, worse than today.

**Files:**
- Modify: `src/config/orders.ts:17-96`
- Test: `src/config/config.test.ts`

**Interfaces:**
- Consumes: `isScaling` from `src/game/orders.ts` (Task 1) for the config invariants.
- Produces: template ids `oreTithe`, `cellarTithe`, `goldTribute`, `gemTribute`. No new types.

- [ ] **Step 1: Write the failing config invariants**

In `src/config/config.test.ts`, add to the imports:

```ts
import { ORDERS, ORDER_MAP } from './orders';
import { isScaling } from '../game/orders';
```

and append:

```ts
test('order ids are unique and ORDER_MAP round-trips', () => {
  const ids = ORDERS.map((o) => o.id);
  expect(new Set(ids).size).toBe(ids.length);
  for (const o of ORDERS) expect(ORDER_MAP[o.id]).toBe(o);
});

test('a delivery order asks for exactly what its progress goal measures', () => {
  const s = initialState();
  for (const o of ORDERS) {
    if (!o.deliver) continue;
    const entries = Object.entries(o.deliver);
    // One resource only: target and deliver are the same number expressed twice,
    // and they scale together — a second resource would have no target to track.
    expect(entries).toHaveLength(1);
    const [rid, amount] = entries[0];
    expect(RESOURCE_IDS).toContain(rid);
    expect(o.progress(s).target).toBe(amount);
  }
});

test('scaling and modifier rewards are disjoint, one sink per resource', () => {
  const scaling = ORDERS.filter(isScaling);
  for (const o of scaling) {
    expect(o.reward.modifier).toBeUndefined();
    expect(o.reward.resources).toBeDefined();
  }
  const sunk = scaling.map((o) => Object.keys(o.deliver!)[0]).sort();
  expect(sunk).toEqual(['ale', 'gem', 'gold', 'ingot', 'ore', 'stone']);
});
```

- [ ] **Step 2: Run and watch it fail**

Run: `npx vitest run src/config/config.test.ts`

Expected: FAIL on the last test — only `stone` and `ingot` have repeatable sinks today.

- [ ] **Step 3: Add the four templates**

In `src/config/orders.ts`, append these to the `ORDERS` array (order within the array only affects `rng = () => 0` draws in tests, so put them at the end):

```ts
  {
    id: 'oreTithe',
    title: 'Ore for the foundry',
    minDepth: 100,
    durationSec: 360,
    progress: (s) => ({ current: s.resources.ore, target: 150 }),
    deliver: { ore: 150 },
    reward: { resources: { gold: 50 } },
  },
  {
    id: 'cellarTithe',
    title: 'Ale for the garrison',
    minDepth: 60,
    durationSec: 420,
    progress: (s) => ({ current: s.resources.ale, target: 200 }),
    deliver: { ale: 200 },
    reward: { resources: { gold: 40 } },
  },
  {
    id: 'goldTribute',
    title: 'Gold for the treasury',
    minDepth: 300,
    durationSec: 540,
    progress: (s) => ({ current: s.resources.gold, target: 150 }),
    deliver: { gold: 150 },
    reward: { resources: { gem: 8 } },
  },
  {
    id: 'gemTribute',
    title: 'Gems for the crown jewels',
    minDepth: 500,
    durationSec: 600,
    progress: (s) => ({ current: s.resources.gem, target: 20 }),
    deliver: { gem: 20 },
    reward: { resources: { gold: 400 } },
  },
```

- [ ] **Step 4: Drop the base numbers from the two scaling titles**

A scaling order's title must not name an amount — at tier 3 `'Deliver 500 Stone for the walls'` would print 500 while the card demands 912. Replace the titles at lines 20 and 56:

```ts
    title: 'Stone for the walls',
```

```ts
    title: 'Ingots for the quota',
```

Leave every other title alone: the six modifier orders and `pushDeep` never scale, so their numbers stay true.

- [ ] **Step 5: Run the config tests, the suite and typecheck**

Run: `npx vitest run src/config/config.test.ts`

Expected: PASS.

Run: `npx vitest run` then `npx tsc --noEmit`

Expected: PASS and clean.

- [ ] **Step 6: Commit**

```bash
git commit -m "feat: a repeatable delivery order for every resource" -- \
  src/config/orders.ts src/config/config.test.ts
```

---

### Task 4: Show the tier and the scaled reward

The card currently reads its reward straight from the template, so it would advertise 40 ale while paying 73.

**Files:**
- Modify: `src/ui/OrdersPanel.tsx:17-28,59-96`

**Interfaces:**
- Consumes: `OrderStatus.deliver`, `OrderStatus.reward`, `ActiveOrder.tier` and `isScaling` — all from Task 1.
- Produces: no exports. `RewardLabel` changes signature from `{ orderId: string }` to `{ reward: OrderStatus['reward'] }`.

- [ ] **Step 1: Take the reward from the status object**

In `src/ui/OrdersPanel.tsx`, replace `RewardLabel` (lines 17-28):

```tsx
function RewardLabel({ reward }: { reward: OrderStatus['reward'] }) {
  if (!reward.resources && !reward.modifier) return <span className="desc">Unknown reward</span>;
  return (
    <span className="desc">
      Reward:{' '}
      {reward.resources && <CostLabel cost={reward.resources} />}
      {reward.resources && reward.modifier && ' + '}
      {reward.modifier && (MODIFIERS[reward.modifier]?.name ?? reward.modifier)}
    </span>
  );
}
```

Update the imports: `ORDER_MAP` is no longer used in this file — remove it from the `../config/orders` import (delete the line if nothing else is imported from there), and pull the type in from the game module:

```tsx
import { isScaling, orderStatus, type OrderStatus } from '../game/orders';
```

- [ ] **Step 2: Render the tier and the scaled deliver cost**

Still in `src/ui/OrdersPanel.tsx`, inside the `s.activeOrders.map` body, replace the eyebrow (line 65), the deliver chip (lines 69-73) and the `RewardLabel` call (line 75):

```tsx
            <p className="eyebrow">
              Royal Order
              {isScaling(status.config) && ` · Tier ${order.tier + 1}`}
              {' · '}
              {formatDuration(order.remainingSec)} left
            </p>
```

```tsx
              {status.deliver && (
                <>
                  {' '}· Deliver <CostLabel cost={status.deliver} />
                </>
              )}
```

```tsx
            <RewardLabel reward={status.reward} />
```

- [ ] **Step 3: Typecheck and run the suite**

Run: `npx tsc --noEmit` then `npx vitest run`

Expected: clean and PASS. `vitest` does not cover this component, so the typecheck is the real gate here — run it first.

- [ ] **Step 4: Commit**

```bash
git commit -m "feat: order cards show their tier and scaled reward" -- \
  src/ui/OrdersPanel.tsx
```

- [ ] **Step 5: Owner check**

Ask the owner to confirm in `npm run dev`: a fresh game shows "Royal Order · Tier 1" on the stone contract; claiming it and waiting for the redraw shows "Tier 2" with 675 stone and 54 ale. The suite has no component tests, so this is the only check of the rendered card.
