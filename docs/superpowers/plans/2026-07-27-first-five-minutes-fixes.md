# First Five Minutes — Fixes Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Close four playtested defects in the opening minutes — the dead gap after the first Mine Shaft, a phantom milestone, the event pile-up at 25 m, and a tutorial line that is wrong by a factor of three.

**Architecture:** Four independent fixes across config, store, UI and one derived-value helper. No new systems, no save-format change, no new files except one test. Each task is separately revertable.

**Tech Stack:** Vite + React + TypeScript + Zustand; vitest.

## Global Constraints

- Game copy is **English**. Communication with the user: Ukrainian.
- **No save-format change and no `SAVE_VERSION` bump.** All four fixes are safe on existing saves; Task 2 explains why no migration is needed.
- Balance numbers live in `src/config/`. Do not hardcode them in components or in the store.
- **No new runtime dependencies.**
- Do NOT run `npm run test` / `npm run build` automatically (CLAUDE.md). The single-file `npx vitest run` commands written into the steps below, and the Task 5 checkpoint, are the only sanctioned runs.

---

## Analysis

Everything below was read out of the code, not assumed. The numbers matter because three of the four fixes are one-line changes whose correctness rests entirely on them being right.

### 1. The gap after the first Mine Shaft — the owner's +18 Stone is exactly right

`scaledCost` (`src/game/economy.ts:17-23`) rounds up: miner #2 costs `ceil(15 × 1.18) = 18` Stone. Building the Shaft spends the player's last 50 Stone, and `MineButton` unmounts the moment `mineShaft >= 1` (`src/ui/MineButton.tsx:18`), so the player is left at 0 Stone with the manual action gone and the tutorial telling them to hire.

An 18-Stone goal reward funds miner #2 exactly. After that hire, two miners produce roughly `2 × 0.5 × 1.05 (m10) × 1.5 (merry) ≈ 1.6` Stone/s, so miner #3 (cost `ceil(15 × 1.18²) = 21`) is ~13 s away instead of the current ~24 s of nothing. The gap becomes a short wait between two actions rather than a void.

### 2. The 10 m milestone — derive the seed, do not hardcode it

The owner proposed `milestonesReached: ['m10']`. That works, and the important half of the question — does it cost the player the +5%? — is **no**: `getStatBreakdown` (`src/game/economy.ts:106-109`) derives the multiplier by checking membership in `milestonesReached`, so a seeded id keeps its bonus. Seeding suppresses only the toast. Zero balance change, which is what the owner asked for.

**The better version is to derive the seed rather than write the literal:**

```ts
milestonesReached: MILESTONES.filter((m) => m.depth <= BALANCE.dig.startDepthM).map((m) => m.id),
```

Three reasons to prefer it:

- `'m10'` is only correct while `startDepthM` is 20. Tuning the start depth to 30 silently reintroduces the bug for `m25`; tuning it to 5 silently grants a milestone the player has not reached.
- It states the actual rule — *milestones at or above the starting depth are already behind you* — instead of one instance of it.
- A new milestone added below the start depth is handled with no edit.

**No save migration is needed.** Every existing save already contains `m10`: it was awarded on the first tick, which is the bug. Loaded saves therefore behave identically before and after.

### 3. The 25 m pile-up

`src/ui/Watchers.tsx:52-61` pushes a "Charter Goal Complete" proclamation for every newly finished goal and then, if that goal closed its chapter, a second "Chapter complete!" proclamation. At 25 m the final Chapter I goal lands, so the player gets both banners for one event.

Fix: when a goal closes its chapter, push the chapter banner **only**. The chapter title already implies the goal.

Worth stating plainly, because this task does not fix it: even after the change, 25 m still fires a milestone toast, a chapter proclamation, the Cold Spring discovery modal and the Brewery unlock at once. This task removes one of five, which is the part that is unambiguously redundant. Genuinely staging the rest means sequencing the discovery modal against the banner queue — a larger change, and an owner-level call about what the 25 m beat should feel like. Flagged, not attempted.

### 4. The Brewer line is wrong by roughly 3x

`src/config/tutorial.ts:75` reads "one keeps ~30 dwarves merry". The real figure, from `applyAleSystem` (`src/game/systems/ale.ts:26-33`) against `aleDrinkRate` (`src/game/economy.ts:193-198`):

```
brewer output/s   = 0.4 (baseRate) × brewRateMult × statMult('brew') × brewerMoraleMult
consumption/s     = totalWorkers × 0.06 × method.aleMult / statMult('aleThrift')
```

At the moment this hint fires the player is at ≥25 m with Thin Ale and the Balanced method, so `m10` and `m25` are reached and `'brew'` is a production stat (`economy.ts:15`), giving `statMult('brew') = 1.05² = 1.1025`.

| Cellar state | `brewerMoraleMult` | Output/s | Total workers supported |
|---|---|---|---|
| Merry | 1.5 | 0.86 | ~14 |
| Thirsty (the margin that matters) | 1.0 (floored, `economy.ts:231-233`) | 0.57 | ~9 |

So **one brewer covers about nine to fourteen dwarves including itself** — the owner's observed 8–12 is right. Stout multiplies this by `0.7 / 1.3 ≈ 0.54`, roughly halving it; Bulk mining divides by another 1.35.

The number therefore moves with depth, recipe and method, which is exactly why it must not be a literal in a string. Task 4 derives it.

---

## File Structure

| File | Responsibility |
|---|---|
| `src/config/charter.ts` (modify) | `c1-buildMineShaft` reward gains the Stone that funds miner #2 |
| `src/game/charter.test.ts` (modify) | The cascade test's Stone assertion moves 90 → 108 |
| `src/game/store.ts` (modify) | `initialState` seeds milestones at or above the start depth |
| `src/config/config.test.ts` (modify) | Invariant test for the seed rule |
| `src/game/economy.ts` (modify) | New pure `brewerCoverage(s)` helper |
| `src/game/economy.test.ts` (modify) | Tests for the helper |
| `src/config/tutorial.ts` (modify) | Brewer hint text derived from the helper |
| `src/ui/Watchers.tsx` (modify) | Chapter banner replaces the goal banner when a chapter closes |

---

## Task 1: Fund miner #2 from the Mine Shaft goal

**Files:**
- Modify: `src/config/charter.ts` (the `c1-buildMineShaft` goal)
- Modify: `src/game/charter.test.ts:56`

**Interfaces:** none produced or consumed. Config-only change.

- [ ] **Step 1: Change the reward**

In `src/config/charter.ts`, the `c1-buildMineShaft` goal currently reads:

```ts
        reward: { ale: 10 },
```

Replace it with:

```ts
        // 18 Stone is exactly miner #2's cost (ceil(15 × 1.18)). Building the
        // Shaft spends the player's last 50 Stone AND unmounts the Mine button,
        // so without this the opening has ~24 s with no available action. The
        // reward is deliberately exact: it funds one hire, not a cushion.
        reward: { stone: 18, ale: 10 },
```

- [ ] **Step 2: Run the charter tests to see the expected failure**

Run: `npx vitest run src/game/charter.test.ts`
Expected: FAIL in "chapter I cascade grants goal and chapter rewards" — `resources.stone` is 108, the assertion says 90.

- [ ] **Step 3: Update the assertion**

In `src/game/charter.test.ts`, replace:

```ts
  expect(next.resources.stone).toBe(90); // 40 + 50 chapter reward
```

with:

```ts
  expect(next.resources.stone).toBe(108); // 40 + 18 mine-shaft goal reward + 50 chapter reward
```

- [ ] **Step 4: Run the charter tests again**

Run: `npx vitest run src/game/charter.test.ts`
Expected: PASS, all tests.

- [ ] **Step 5: Commit**

```bash
git add src/config/charter.ts src/game/charter.test.ts
git commit -m "fix(balance): the first Mine Shaft pays for the second miner"
```

---

## Task 2: Seed milestones that are behind the starting depth

**Files:**
- Modify: `src/game/store.ts` (`initialState`)
- Modify: `src/config/config.test.ts`

**Interfaces:**
- Consumes: `MILESTONES` from `../config/milestones`, `BALANCE` from `../config/balance` (both are already imported in `store.ts` — check before adding an import).

- [ ] **Step 1: Write the failing invariant test**

Append to `src/config/config.test.ts`:

```ts
test('a fresh game has already passed every milestone at or above the start depth', () => {
  const s = initialState();
  const behind = MILESTONES.filter((m) => m.depth <= BALANCE.dig.startDepthM);
  // The mine opens on an abandoned shaft already dug to startDepthM, so these
  // are history before the player touches anything. Leaving them unseeded makes
  // the first tick award them, which reads as a reward for doing nothing.
  expect(behind.length).toBeGreaterThan(0); // guards the test itself against a config change
  for (const m of behind) expect(s.milestonesReached).toContain(m.id);
});

test('a fresh game has not been given any milestone it has not reached', () => {
  const s = initialState();
  for (const id of s.milestonesReached) {
    const m = MILESTONES.find((x) => x.id === id);
    expect(m).toBeDefined();
    expect(m!.depth).toBeLessThanOrEqual(BALANCE.dig.startDepthM);
  }
});
```

Add whatever of these imports the file does not already have:

```ts
import { initialState } from '../game/store';
import { MILESTONES } from './milestones';
import { BALANCE } from './balance';
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `npx vitest run src/config/config.test.ts`
Expected: FAIL on the first new test — `milestonesReached` is `[]`, does not contain `'m10'`.

- [ ] **Step 3: Seed the array in `initialState`**

In `src/game/store.ts`, replace:

```ts
    milestonesReached: [],
```

with:

```ts
    // The mine opens on a shaft already dug to startDepthM, so every milestone
    // at or above that depth is behind the player before they act. Seeding them
    // costs nothing: getStatBreakdown derives each bonus from membership in
    // this array, so the multipliers are identical either way — only the
    // phantom "reward" toast on tick 1 disappears.
    // Derived, not written as a literal: with `['m10']` hardcoded, tuning
    // startDepthM would silently re-break this (or over-grant).
    milestonesReached: MILESTONES.filter((m) => m.depth <= BALANCE.dig.startDepthM).map((m) => m.id),
```

- [ ] **Step 4: Run the test to verify it passes**

Run: `npx vitest run src/config/config.test.ts`
Expected: PASS.

- [ ] **Step 5: Run the save and boot tests, which touch `initialState`**

Run: `npx vitest run src/game/save.test.ts src/game/boot.test.ts src/game/store.test.ts`
Expected: PASS. If a test asserts a full-literal initial state, update that literal to include the seeded array — do not weaken the assertion.

No save migration is needed and `SAVE_VERSION` must not be bumped: every existing save already contains `m10`, because the old code awarded it on the first tick.

- [ ] **Step 6: Commit**

```bash
git add src/game/store.ts src/config/config.test.ts
git commit -m "fix: a fresh game starts having already passed the 10 m milestone"
```

---

## Task 3: One banner per chapter close

**Files:**
- Modify: `src/ui/Watchers.tsx` (the charter effect, currently lines 47-63)

**Interfaces:** none produced. Presentation only.

- [ ] **Step 1: Push the chapter banner instead of the goal banner**

Replace the body of the `for (const id of charterDone)` loop:

```tsx
    for (const id of charterDone) {
      if (!seenCharter.current.includes(id)) {
        const found = findCharterGoal(id);
        if (!found) continue;
        pushProclamation({ title: 'Charter Goal Complete', detail: found.goal.text, emblem: 'decree', mood: 'royal', link: { tab: 'office' } });
        if (found.chapter.goals.every((g) => charterDone.includes(g.id))) {
          pushProclamation({ title: found.chapter.title, detail: 'Chapter complete!', emblem: 'decree', mood: 'gold', link: { tab: 'office' } });
        }
      }
    }
```

with:

```tsx
    for (const id of charterDone) {
      if (seenCharter.current.includes(id)) continue;
      const found = findCharterGoal(id);
      if (!found) continue;
      // A goal that closes its chapter gets ONE banner, not two: the chapter
      // title already says the goal is done, and 25 m is crowded enough
      // (milestone toast + Cold Spring modal + Brewery unlock land together).
      const closesChapter = found.chapter.goals.every((g) => charterDone.includes(g.id));
      pushProclamation(
        closesChapter
          ? { title: found.chapter.title, detail: 'Chapter complete!', emblem: 'decree', mood: 'gold', link: { tab: 'office' } }
          : { title: 'Charter Goal Complete', detail: found.goal.text, emblem: 'decree', mood: 'royal', link: { tab: 'office' } },
      );
    }
```

- [ ] **Step 2: Typecheck**

Run: `npx tsc --noEmit`
Expected: no errors.

- [ ] **Step 3: See it**

With the dev server running, seed a save that is one goal short of closing Chapter I and let it complete. In the page console:

```js
localStorage.setItem('deep-hold-save', JSON.stringify({
  version: 9, savedAt: Date.now(),
  state: {
    depth: 24.6, rubbleProgress: 99,
    workers: { miner: 3, smith: 0, brewer: 0, scout: 0 },
    buildings: { mineShaft: 1, smelter: 0, forge: 0, brewery: 0, greatHall: 0, temple: 0, tradingPost: 0 },
    resources: { stone: 60, ore: 0, ingot: 0, gold: 0, gem: 0, ale: 40 },
    onboarding: { introSeen: true },
    charterGoalsDone: ['c1-hireMiner', 'c1-gatherStone', 'c1-buildMineShaft'],
  },
})); location.reload();
```

Note: `loop.ts`'s `beforeunload` handler can save stale in-memory state over a console seed before the reload lands (found during the face-rubble work). If the seed does not take, drive it with Playwright's `addInitScript` instead.

Expected: crossing 25 m shows exactly one gold "Chapter I: Claim the Mountain / Chapter complete!" banner, and no "Charter Goal Complete" banner alongside it. Earlier goals in a chapter still show their own banner.

- [ ] **Step 4: Commit**

```bash
git add src/ui/Watchers.tsx
git commit -m "fix(ui): closing a chapter shows one banner, not two"
```

---

## Task 4: Derive the Brewer coverage figure (TDD)

**Files:**
- Modify: `src/game/economy.ts`
- Modify: `src/game/economy.test.ts`
- Modify: `src/config/tutorial.ts`

**Interfaces:**
- Produces: `export function brewerCoverage(s: GameState): number` — how many workers **in total** one brewer's output sustains at the state's current recipe, method and multipliers, with the brewer's own morale floored at 1 (the steady state that actually matters, since a comfortable cellar is not the case the player needs warning about).
- Consumes: `WORKERS`, `BREW_MODES`, `BALANCE`, `currentMethod`, `statMult` — all already imported in `economy.ts`.

- [ ] **Step 1: Write the failing test**

Append to `src/game/economy.test.ts`:

```ts
test('brewerCoverage matches the ale system, and never claims the old ~30', () => {
  const s = initialState();
  s.buildings = { ...s.buildings, brewery: 1 };
  s.workers = { ...s.workers, brewer: 1, miner: 3 };
  s.depth = 26; // m10 + m25 reached in a real game at this depth
  s.milestonesReached = ['m10', 'm25'];

  const n = brewerCoverage(s);

  // Derived by hand from ale.ts + economy.ts at this state:
  // 0.4 baseRate × 1.3 thin × 1.05² milestones = 0.573 ale/s, over 0.06/worker.
  expect(n).toBeCloseTo(0.4 * 1.3 * 1.05 * 1.05 / 0.06, 5);
  expect(Math.round(n)).toBe(10);
});

test('brewerCoverage falls with a stronger recipe and a thirstier method', () => {
  const base = initialState();
  base.buildings = { ...base.buildings, brewery: 1 };
  base.workers = { ...base.workers, brewer: 1 };

  const thin = brewerCoverage(base);
  const stout = brewerCoverage({ ...base, brewMode: 'stout' });
  const bulk = brewerCoverage({ ...base, miningMethod: 'bulk' });

  expect(stout).toBeLessThan(thin); // 0.7 vs 1.3 brew rate
  expect(bulk).toBeLessThan(thin); // crews on Bulk drink 1.35x
});

test('brewerCoverage does not depend on how many brewers are hired', () => {
  const one = initialState();
  one.workers = { ...one.workers, brewer: 1 };
  const five = { ...one, workers: { ...one.workers, brewer: 5 } };
  // It is a per-brewer figure: five brewers cover five times as many dwarves,
  // but each one still covers the same number.
  expect(brewerCoverage(five)).toBeCloseTo(brewerCoverage(one), 10);
});
```

Add `brewerCoverage` to the existing import from `./economy`, and `initialState` from `./store` if the file does not already import it.

- [ ] **Step 2: Run the test to verify it fails**

Run: `npx vitest run src/game/economy.test.ts`
Expected: FAIL — `brewerCoverage is not a function`.

- [ ] **Step 3: Implement the helper**

Add to `src/game/economy.ts`, next to `aleDrinkRate`:

```ts
// How many workers in total ONE brewer keeps supplied, at the state's current
// recipe, mining method and multipliers.
//
// The brewer's own morale is deliberately left out (it is floored at 1 by
// brewerMoraleMult anyway): a merry hold brews 1.5x faster, but the figure
// worth telling the player is the one that holds when the cellar is under
// pressure — that is the moment the number matters. Quoting the merry figure
// would promise ~14 and deliver ~9 exactly when it counts.
//
// Per-brewer, so it does not depend on how many are hired.
export function brewerCoverage(s: GameState, now = 0): number {
  const output =
    WORKERS.brewer.baseRate * BREW_MODES[s.brewMode].brewRateMult * statMult(s, 'brew', now);
  const perWorker =
    (BALANCE.ale.consumptionPerWorker * currentMethod(s).aleMult) / statMult(s, 'aleThrift', now);
  return output / perWorker;
}
```

If `BREW_MODES` is not yet imported in `economy.ts`, add `import { BREW_MODES } from '../config/brewModes';`.

- [ ] **Step 4: Run the test to verify it passes**

Run: `npx vitest run src/game/economy.test.ts`
Expected: PASS.

- [ ] **Step 5: Use it in the tutorial line**

In `src/config/tutorial.ts`, the `hireBrewer` step's text currently reads:

```ts
    text: 'Hire a brewer — one keeps ~30 dwarves merry.',
```

The claim was wrong by roughly 3x. Replace the static line with a derived one — add near the other config-derived constants at the top of the file:

```ts
// Derived, never written as a literal: the real figure moves with depth,
// recipe and mining method, and the old hardcoded "~30" was about three times
// the truth. Rounded down to the nearest five so the hint reads as a rule of
// thumb rather than a promise.
function brewerCoverageHint(s: GameState): number {
  return Math.max(5, Math.floor(brewerCoverage(s) / 5) * 5);
}
```

and change the step to:

```ts
    text: 'Hire a brewer — one keeps the cellar ahead of a small crew.',
    detail: (s) => {
      const cost = workerCost(s, 'brewer');
      if (!canAfford(s.resources, cost)) {
        const missingStone = Math.max(0, Math.ceil((cost.stone ?? 0) - s.resources.stone));
        return missingStone > 0
          ? `Need ${missingStone} more stone. Mine more stone, then hire the Brewer.`
          : 'Gather the missing resources, then hire the Brewer.';
      }
      return `One brewer keeps about ${brewerCoverageHint(s)} dwarves in ale.`;
    },
```

Add the imports `brewerCoverage` (from `../game/economy`, alongside the existing `canAfford`/`isStriking`/`workerCost`) and `GameState` if it is not already imported as a type.

The affordability message keeps priority: a player who cannot afford the brewer needs the cost, not the ratio.

- [ ] **Step 6: Typecheck and run the tutorial tests**

Run: `npx tsc --noEmit && npx vitest run src/config/tutorial.test.ts src/game/tutorial.test.ts`
Expected: no type errors, tests pass. If a tutorial test asserts the old copy, update it to the new wording.

- [ ] **Step 7: Commit**

```bash
git add src/game/economy.ts src/game/economy.test.ts src/config/tutorial.ts
git commit -m "fix(copy): brewer hint quotes the real coverage, derived from config"
```

---

## Task 5: Verification checkpoint

- [ ] **Step 1: Full suite**

This is the sanctioned run (see Global Constraints).

Run: `npm run test`
Expected: all pass.

- [ ] **Step 2: Build**

Run: `npm run build`
Expected: green, no TS errors.

- [ ] **Step 3: Play the opening for real**

Clear the save (`localStorage.removeItem('deep-hold-save'); location.reload();`) and play the first three minutes with a stopwatch, against the checklist in `docs/playtest/2026-07-26-playtest-scenarios.md` §"Сценарій 1".

Confirm all four:

1. Building the first Mine Shaft immediately affords miner #2 — no dead window with the Mine button gone and nothing to click.
2. No "Depth 10 m" toast on the first tick.
3. Crossing 25 m shows one chapter banner, not a goal banner plus a chapter banner.
4. The Brewer hint quotes a number near ten, not thirty.

- [ ] **Step 4: Commit any fixes the playtest turns up**

---

## Self-review notes

**Coverage.** All four reported defects have a task: gap after the Shaft (1), phantom milestone (2), duplicate banner (3), wrong copy (4). Task 5 verifies them together in the real opening.

**The owner's open question is answered in Analysis §2:** hardcoding `['m10']` is correct today and silently wrong the moment `startDepthM` is tuned; deriving the seed from `MILESTONES` and `BALANCE.dig.startDepthM` states the rule instead of one instance of it, and Task 2's second test locks it so nothing can be seeded that has not actually been passed. The +5% is preserved either way — verified against `getStatBreakdown`, which reads the bonus off the array rather than granting it once.

**Type consistency.** `brewerCoverage(s: GameState, now?: number): number` is defined in Task 4 Step 3 and consumed by name in Task 4 Steps 1 and 5. `initialState()` is consumed in Tasks 2 and 4's tests and is already exported from `src/game/store.ts`.

**Deliberately out of scope, and why.** The 25 m beat still fires four things at once after Task 3; sequencing the discovery modal against the banner queue is a design decision about how that moment should feel, not a defect fix. Raised in Analysis §3 so it is not lost.
