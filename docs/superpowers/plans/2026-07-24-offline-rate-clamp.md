# Offline Rate Clamp Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Offline yield never exceeds the live rate — the four offline bonuses become additive percentage points on a 0.5 base, hard-capped at 1.0.

**Architecture:** A new `offlineRate(s)` in `src/game/offline.ts` becomes the single source of truth for offline pace, reading additive point values from a new `src/config/offlineBonuses.ts`. `offline` then leaves `StatId` entirely, so the multiplicative `getStatBreakdown` machinery keeps serving only the stats where multiplication is wanted. No save migration — the state shape does not change.

**Tech Stack:** Vite + React 18 + TypeScript (strict, `noUnusedLocals`) + Zustand; Vitest.

**Spec:** `docs/superpowers/specs/2026-07-24-offline-rate-clamp-design.md`

## Global Constraints

- Run tests with `npx vitest run <path>` for one file, `npx vitest run` for the suite. Typecheck with `npx tsc --noEmit`. The `CLAUDE.md` rule forbids running tests/build unprompted — the runs written into this plan are the exception, authorised by approving the plan.
- `noUnusedLocals` / `noUnusedParameters` are on: an import left behind after a deletion is a build failure.
- The agreed point values are fixed: `nightShift` +0.15, `ancestralOverseers` +0.20, `mastersLedger` +0.10, `nightShiftPact` +0.05. They sum to exactly the 0.50 headroom between `baseRate` and `maxRate`.
- **Do not sum `s.marketPerks` when computing the rate.** A market perk id is identical to its modifier id (`config/market.ts:18` — "id doubles as the config/modifiers.ts id"), and `buyMarketPerk` writes into *both* `marketPerks` and `permanentBonuses`. Iterating both arrays double-counts every perk. Only `s.upgrades` and `s.permanentBonuses` are summed.
- `BALANCE.offline.capHours` stays at 12. Out of scope.
- Commit after every task.

## File Structure

| File | Responsibility |
| --- | --- |
| `src/config/offlineBonuses.ts` (new) | The additive point value of each offline bonus, keyed by upgrade/modifier id. Data only. |
| `src/game/offline.ts` | Gains `offlineRate(s)` — the only place offline pace is computed. Already owns `simulateOffline`, its sole consumer. |
| `src/config/balance.ts` | `offline.rate` → `offline.baseRate`; adds `offline.maxRate`. |
| `src/game/types.ts`, `src/config/upgrades.ts`, `src/config/modifiers.ts`, `src/config/market.ts` | `offline` leaves `StatId`; the four entries drop their multiplier fields and get honest descriptions. |
| `src/ui/OfflineModal.tsx` | Renders the pace the summary reports. |

---

### Task 1: `offlineRate` — additive, clamped, wired in

The behavioural fix. After this task offline yield is already correct; Tasks 2 and 3 are hygiene and transparency.

**Files:**
- Create: `src/config/offlineBonuses.ts`
- Modify: `src/config/balance.ts:87`, `src/game/offline.ts:1-4,26`
- Test: `src/game/offline.test.ts`, `src/config/config.test.ts`

**Interfaces:**
- Consumes: `GameState.upgrades: string[]`, `GameState.permanentBonuses: string[]`, `BALANCE.offline`.
- Produces: `OFFLINE_BONUSES: Record<string, number>` (additive fractions, not multipliers) and `offlineRate(s: GameState): number`. Task 2 imports both; Task 3 imports `offlineRate` indirectly through the summary.

- [ ] **Step 1: Write the failing tests**

Add to `src/game/offline.test.ts`. The imports at the top need `offlineRate` from `./offline` and `BALANCE` from `../config/balance`:

```ts
test('offlineRate: base alone, additive per bonus, exactly at the ceiling when full', () => {
  const bare = initialState();
  expect(offlineRate(bare)).toBe(BALANCE.offline.baseRate);

  expect(offlineRate({ ...bare, upgrades: ['nightShift'] })).toBeCloseTo(0.65);
  expect(
    offlineRate({ ...bare, upgrades: ['nightShift'], permanentBonuses: ['nightShiftPact'] }),
  ).toBeCloseTo(0.7);

  const full = {
    ...bare,
    upgrades: ['nightShift', 'ancestralOverseers'],
    permanentBonuses: ['nightShiftPact', 'mastersLedger'],
  };
  expect(offlineRate(full)).toBeCloseTo(BALANCE.offline.maxRate);
});

test('offlineRate ignores ids that carry no offline bonus', () => {
  const s = { ...initialState(), upgrades: ['sharpPicks'], permanentBonuses: ['royalFavor'] };
  expect(offlineRate(s)).toBe(BALANCE.offline.baseRate);
});

test('a full set of offline bonuses at most doubles the bare yield', () => {
  // Same fixture shape as the 50%-rate test: past every milestone and deep in
  // the last layer, so the faster run cannot cross a new milestone or a layer
  // boundary and skew the comparison.
  const fixture = () => {
    const s = miners(2);
    s.depth = 2000;
    s.milestonesReached = MILESTONES.map((m) => m.id);
    return s;
  };
  const bare = simulateOffline(fixture(), 3600, NOW).summary.gained.stone;
  const full = simulateOffline(
    {
      ...fixture(),
      upgrades: ['nightShift', 'ancestralOverseers'],
      permanentBonuses: ['nightShiftPact', 'mastersLedger'],
    },
    3600,
    NOW,
  ).summary.gained.stone;
  expect(full).toBeGreaterThan(bare);
  expect(full).toBeLessThanOrEqual(bare * 2 + 1e-6);
});
```

Add to `src/config/config.test.ts` (import `OFFLINE_BONUSES` from `./offlineBonuses` and `BALANCE` from `./balance`):

```ts
test('offline bonuses are additive points that land exactly on the ceiling', () => {
  const sum = Object.values(OFFLINE_BONUSES).reduce((a, b) => a + b, 0);
  // Equality is the strong form of the "never above the live rate" invariant:
  // it also pins "a full set wastes nothing", which the balance split relies on.
  expect(BALANCE.offline.baseRate + sum).toBeCloseTo(BALANCE.offline.maxRate);
  for (const v of Object.values(OFFLINE_BONUSES)) expect(v).toBeGreaterThan(0);
});
```

- [ ] **Step 2: Run both test files and watch them fail**

Run: `npx vitest run src/game/offline.test.ts src/config/config.test.ts`

Expected: FAIL to even collect — `offlineRate` is not exported from `./offline` and `./offlineBonuses` does not exist.

- [ ] **Step 3: Create the bonus table**

Create `src/config/offlineBonuses.ts`:

```ts
// Offline yield bonuses (spec 2026-07-24-offline-rate-clamp-design.md). Keys are
// upgrade ids (state: `upgrades`) and modifier ids (state: `permanentBonuses`).
// Values are ADDITIVE fractions on top of BALANCE.offline.baseRate — never
// multipliers. They sum to exactly the headroom between baseRate and maxRate, so
// a full set lands on the ceiling with no purchase wasted; config.test.ts guards
// that property.
export const OFFLINE_BONUSES: Record<string, number> = {
  nightShift: 0.15,
  ancestralOverseers: 0.2,
  mastersLedger: 0.1,
  nightShiftPact: 0.05,
};
```

- [ ] **Step 4: Rename the base rate and add the ceiling**

In `src/config/balance.ts`, replace line 87:

```ts
  offline: { capHours: 12, baseRate: 0.5, maxRate: 1, chunkSec: 5, minModalSec: 60 },
```

The rename from `rate` is deliberate: it no longer describes the final rate, and leaving the old name invites someone to use it as one again.

- [ ] **Step 5: Add `offlineRate` and wire it in**

In `src/game/offline.ts`, add the import and the function above `simulateOffline`:

```ts
import { OFFLINE_BONUSES } from '../config/offlineBonuses';

// Offline pace as a fraction of the live rate. Bonuses from upgrades and market
// perks are ADDITIVE points on the base, hard-capped so time away can never beat
// time played (spec 2026-07-24-offline-rate-clamp-design.md).
// Market perk ids are also written into permanentBonuses, so only these two
// arrays are summed — adding s.marketPerks would double-count every perk.
export function offlineRate(s: GameState): number {
  let rate = BALANCE.offline.baseRate;
  for (const id of [...s.upgrades, ...s.permanentBonuses]) rate += OFFLINE_BONUSES[id] ?? 0;
  return Math.min(BALANCE.offline.maxRate, rate);
}
```

Replace line 26 inside `simulateOffline`:

```ts
  const rate = offlineRate(s);
```

`statMult` is now unused in this file — remove it from the `./economy` import (the line currently reads `import { statMult } from './economy';`; delete the whole line).

- [ ] **Step 6: Run both test files**

Run: `npx vitest run src/game/offline.test.ts src/config/config.test.ts`

Expected: PASS, including the pre-existing `offline gains at 50% of live rate` — its fixture owns no offline bonuses, so it is the regression guard that the base did not move.

- [ ] **Step 7: Run the full suite and typecheck**

Run: `npx vitest run` then `npx tsc --noEmit`

Expected: suite PASS; typecheck clean. `market.test.ts` still calls `statMult(s, 'offline', 0)` and still passes — `offline` is a valid `StatId` until Task 2, it simply no longer feeds the simulation.

- [ ] **Step 8: Commit**

```bash
git add src/config/offlineBonuses.ts
git commit -m "feat: offline rate is additive and capped at the live rate" -- \
  src/config/offlineBonuses.ts src/config/balance.ts src/game/offline.ts \
  src/game/offline.test.ts src/config/config.test.ts
```

---

### Task 2: `offline` leaves `StatId`

The multiplier fields on the four entries are now decorative — `statMult(s, 'offline')` has no caller in the simulation. Leaving them is worse than deleting them: the next reader sees `mult: 2` next to a bonus that adds 0.20.

**Files:**
- Modify: `src/game/types.ts:8`, `src/config/upgrades.ts:1-12,42-43`, `src/config/modifiers.ts:29-30`, `src/config/market.ts:30-31`, `src/game/economy.ts:88-91`
- Test: `src/config/config.test.ts:52-62`, `src/game/market.test.ts:47-56`

**Interfaces:**
- Consumes: `OFFLINE_BONUSES` and `offlineRate` from Task 1.
- Produces: `StatId = 'mining' | 'smelt' | 'brew' | 'aleThrift' | 'dig'`; `UpgradeConfig.stat` and `.mult` optional. `ModifierConfig.stat` / `.statMult` were already optional and their types do not change.

- [ ] **Step 1: Narrow `StatId`**

In `src/game/types.ts`, line 8:

```ts
export type StatId = 'mining' | 'smelt' | 'brew' | 'aleThrift' | 'dig';
```

- [ ] **Step 2: Loosen `UpgradeConfig` and clean the two offline upgrades**

In `src/config/upgrades.ts`, the interface (lines 3-12):

```ts
export interface UpgradeConfig {
  id: string;
  name: string;
  description: string;
  cost: Cost;
  // Stat-multiplier upgrades carry both fields. Offline upgrades carry neither:
  // their effect is an additive point value in config/offlineBonuses.ts.
  stat?: StatId;
  mult?: number; // for 'aleThrift': divides ale consumption
  unlockDepth: number;
  requiresBuilding?: BuildingId;
}
```

Replace the two entries at lines 42-43:

```ts
  { id: 'nightShift', name: 'Night Shift', description: 'The hold never sleeps. +15% offline yield.', cost: { ingot: 15 }, unlockDepth: 120, requiresBuilding: 'greatHall' },
  { id: 'ancestralOverseers', name: 'Ancestral Overseers', description: 'The dead keep excellent books. +20% offline yield.', cost: { gem: 25 }, unlockDepth: 450, requiresBuilding: 'temple' },
```

- [ ] **Step 3: Keep `getStatBreakdown` type-safe against the optional fields**

`src/game/economy.ts:90` currently pushes `mult: u.mult`, which is now `number | undefined` while `StatModifier.mult` is `number` — a typecheck failure. Replace lines 88-91:

```ts
  for (const id of s.upgrades) {
    const u = UPGRADES[id];
    if (u && u.stat === stat && u.mult !== undefined) out.push({ source: `upgrade:${id}`, mult: u.mult });
  }
```

- [ ] **Step 4: Clean the two perks**

In `src/config/modifiers.ts`, replace lines 29-30:

```ts
  nightShiftPact: { id: 'nightShiftPact', name: 'Night Shift Pact', description: '+5% offline yield.' },
  mastersLedger: { id: 'mastersLedger', name: "Master's Ledger", description: '+10% offline yield.' },
```

`ModifierConfig` keeps its `stat?: StatId` field for other modifiers, so the `StatId` import in this file stays.

In `src/config/market.ts`, the same two perks carry their own duplicate description strings, which the Market UI renders. They must match `modifiers.ts` exactly — replace lines 30-31:

```ts
  { id: 'nightShiftPact', name: 'Night Shift Pact', costCrowns: 80, description: '+5% offline yield.', modifier: 'nightShiftPact' },
  { id: 'mastersLedger', name: "Master's Ledger", costCrowns: 220, description: '+10% offline yield.', modifier: 'mastersLedger' },
```

- [ ] **Step 5: Fix the upgrade config invariant**

`src/config/config.test.ts:58` asserts `u.mult > 1` for every upgrade, which now fails for the two offline upgrades (`undefined > 1`). Replace the loop body (lines 57-61) so the invariant becomes "every upgrade does *something*":

```ts
  for (const u of UPGRADE_LIST) {
    // Every upgrade must actually do something: a stat multiplier, or an
    // additive offline bonus. Neither means a purchase that changes nothing.
    if (u.stat === undefined) {
      expect(u.mult).toBeUndefined();
      expect(OFFLINE_BONUSES[u.id]).toBeGreaterThan(0);
    } else {
      expect(u.mult).toBeGreaterThan(1);
    }
    for (const key of Object.keys(u.cost)) expect(RESOURCE_IDS).toContain(key);
    expect(UPGRADES[u.id]).toBe(u);
  }
```

`OFFLINE_BONUSES` is already imported by the test added in Task 1.

- [ ] **Step 6: Move the market perk test off `statMult`**

In `src/game/market.test.ts`, replace lines 50 and 55 of the `buying a perk...` test:

```ts
  const before = offlineRate(s);
```

```ts
  expect(offlineRate(after)).toBeCloseTo(before + 0.05);
```

Update the imports: add `import { offlineRate } from './offline';` and remove `statMult` from the `./economy` import (it has no other use in this file — grep to confirm before deleting).

- [ ] **Step 7: Run the full suite and typecheck**

Run: `npx vitest run` then `npx tsc --noEmit`

Expected: suite PASS; typecheck clean. A `Type '"offline"' is not assignable to type 'StatId'` error means an entry still carries the old tag — remove it there too.

- [ ] **Step 8: Commit**

```bash
git commit -m "refactor: take offline out of StatId" -- \
  src/game/types.ts src/config/upgrades.ts src/config/modifiers.ts \
  src/config/market.ts src/game/economy.ts src/config/config.test.ts \
  src/game/market.test.ts
```

---

### Task 3: Show the pace on the offline report

Four purchasable bonuses currently feed a number the player never sees. The modal is where it belongs.

**Files:**
- Modify: `src/game/offline.ts` (`OfflineSummary` + the returned object), `src/ui/OfflineModal.tsx:28-31`
- Test: `src/game/offline.test.ts`

**Interfaces:**
- Consumes: `offlineRate` from Task 1.
- Produces: `OfflineSummary.rate: number` — the pace the completed run actually used. The modal reads this field and must never recompute the rate, because the summary describes a run that already happened.

- [ ] **Step 1: Write the failing test**

Add to `src/game/offline.test.ts`:

```ts
test('the summary reports the rate the run actually used', () => {
  const bare = simulateOffline(miners(2), 3600, NOW).summary;
  expect(bare.rate).toBe(BALANCE.offline.baseRate);

  const kitted = simulateOffline(
    { ...miners(2), upgrades: ['nightShift'], permanentBonuses: ['mastersLedger'] },
    3600,
    NOW,
  ).summary;
  expect(kitted.rate).toBeCloseTo(0.75);
});
```

- [ ] **Step 2: Run it and watch it fail**

Run: `npx vitest run src/game/offline.test.ts`

Expected: FAIL — `expected undefined to be 0.5`; `rate` is not on the summary yet.

- [ ] **Step 3: Carry the rate on the summary**

In `src/game/offline.ts`, add the field to the `OfflineSummary` interface, right after `elapsedSec`:

```ts
  rate: number; // fraction of the live rate this run used (offlineRate at start)
```

and add it to the returned summary object, next to `elapsedSec: capped`:

```ts
      rate,
```

`rate` is the local already computed at the top of `simulateOffline`, so no second call.

- [ ] **Step 4: Run the test**

Run: `npx vitest run src/game/offline.test.ts`

Expected: PASS.

- [ ] **Step 5: Render the pace in the modal**

In `src/ui/OfflineModal.tsx`, add a paragraph directly after the existing elapsed-time `<p className="desc">…</p>` (lines 28-31), inside the same `<div>`:

```tsx
            <p className="desc">
              {summary.rate >= 1
                ? 'The hold worked at full pace (100%).'
                : `The hold worked at ${Math.round(summary.rate * 100)}% pace while you were away.`}
            </p>
```

At the ceiling it reads as an achievement rather than a truncated number. No new CSS — `.desc` is the existing style for this text.

- [ ] **Step 6: Run the full suite and typecheck**

Run: `npx vitest run` then `npx tsc --noEmit`

Expected: suite PASS; typecheck clean. If another construction site of `OfflineSummary` exists it will fail here as a missing-property error — add `rate` there too.

- [ ] **Step 7: Commit**

```bash
git commit -m "feat: offline report shows the pace the hold worked at" -- \
  src/game/offline.ts src/ui/OfflineModal.tsx src/game/offline.test.ts
```

- [ ] **Step 8: Owner check**

Ask the owner to confirm in `npm run dev`: leave the tab for over a minute, return, and the offline modal names a pace. On a fresh save it should read 50%. This is the only check the suite cannot make — the project has no component tests.
