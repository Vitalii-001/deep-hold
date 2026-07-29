# Trading Post: Caravans and Trade Contracts — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the flat per-unit exchange with a logistics loop — mine, reserve, accept a trade contract, send the one caravan, come back and collect — so Crowns are earned by a round trip rather than by dumping a stockpile into a vending machine.

**Architecture:** A new `caravan` slot and `tradeOffers` board on `GameState`, both pure-function driven like Royal Orders. Contract sizes are generated from the hold's *current production rate*, not from depth, so a contract is always about five to fifteen minutes of work whatever the era. The caravan timer is wall-clock and runs while away, in contrast with Royal Orders whose progress freezes. The Market moves out of the King's Hall into its own Trading Post modal opened from the surface sprite.

**Tech Stack:** Vite + React + TypeScript + Zustand; vitest.

## Global Constraints

- Game copy is **English**. Communication with the user: Ukrainian.
- Balance numbers live in `src/config/`. No target, price or duration is hardcoded in game logic or UI.
- **Crowns are always whole numbers.** Every payout rounds before it lands in `s.crowns`; no 0.37 Crown ever exists.
- **No permanent production multipliers are purchasable.** Crowns buy convenience, capacity and rerolls — never `+20% mining`. This is the rule that keeps the Market from eating the game's own progression.
- The save format changes once (Task 2). One `SAVE_VERSION` bump, one migration, in that task only.
- **No new runtime dependencies.**
- Do NOT run `npm run test` / `npm run build` automatically (CLAUDE.md). The single-file `npx vitest run` commands in the steps, and the Task 10 checkpoint, are the only sanctioned runs.

---

## Owner decisions (2026-07-29)

Recorded so no task re-litigates them.

**Scope is MVP.** Contracts, one caravan, Ship Surplus with a protected reserve, the new Trading Post modal, Market out of King's Hall, `Shop` renamed to `Boosts`. The three existing perks stay exactly as they are. The larger merchant catalogue — Sturdy Wagons, Merchant Seal, Royal Ledger, Covered Wagon, the repeatable goods — is a **separate plan**, written after this loop has been played.

**Offers do not expire.** The three offers sit until taken, so a player can bank toward the one that suits them. When a caravan returns and its reward is collected, only the slot it came from is redrawn. The other two are untouched.

**One caravan for everything.** Ship Surplus is a caravan run too — faster and at a worse rate, but it occupies the same slot. While the caravan is out there is no contract and no surplus run. One vehicle, one mental model, and a real choice about what it should be carrying.

**Anything depending on unbuilt systems is out.** Survey Note and the Jeweler's cave supply reference Side Caverns, which does not exist. They are not stubbed and not faked; they arrive with the system they belong to.

---

## Design notes that the tasks depend on

**Why production-relative sizing.** `price = base * (1 + depth * mult)` is what makes the current Market break: at 75 m, 800 Stone is ~86 Crowns and nearly buys a perk outright, while by 700 m the same perk is pocket change. Sizing a contract as `rate × seconds` instead means a Bulk Contract is *always* about five minutes of mining — at 75 m and at 1000 m alike. The reward can then stay in a fixed, hand-tuned band, because it is paid for a fixed amount of the player's time.

**The rate is read once, at generation.** `productionRates(s)` gives `mining` (stone/s) and `secondary` (ore/gold/gem per second) — the same selector the forecast panel uses, morale and method included. The resulting quantity is frozen onto the offer. If the player then buys an upgrade the contract gets easier; that is correct and deliberate, not a leak to patch.

**Why the caravan runs offline but Royal Orders do not.** They are different promises. A Royal Order asks the player to *do* something and must not complete itself while they are away. A caravan is a thing already sent, whose only remaining ingredient is time. `offline.ts` restores `activeOrders` after the simulation precisely to freeze the first; the caravan is deliberately left out of that restore.

**Auto-reserve sources.** Two, both already in the codebase: `getCurrentGoal(s)` for the Charter's next goal, and the `deliver` cost of every active Royal Order. The reserve is the union of what those need. It guards **Ship Surplus only** — accepting a named contract is a deliberate choice, and the card warns rather than blocks.

---

## File Structure

| File | Responsibility |
|---|---|
| `src/config/trade.ts` (new) | Contract templates, caravan speeds, surplus rate, cargo capacity, reward bands |
| `src/game/types.ts` (modify) | `Caravan`, `TradeOffer`; `GameState` gains `caravan` and `tradeOffers` |
| `src/game/trade.ts` (new) | Offer generation, accept, tick, collect, surplus shipment |
| `src/game/trade.test.ts` (new) | Its tests |
| `src/game/reserve.ts` (new) | `protectedReserve(s)` and `surplusOf(s, resource)` |
| `src/game/reserve.test.ts` (new) | Its tests |
| `src/game/store.ts` (modify) | Actions; drop `sellResource` |
| `src/game/market.ts` (modify) | Drop `sellPrice`/`sellResource`; keep `buyMarketPerk` |
| `src/config/market.ts` (modify) | Drop `SELLABLES`; keep the three perks |
| `src/game/systems/progression.ts` (modify) | Tick the caravan; top the offer board up |
| `src/game/offline.ts` (modify) | Let the caravan mature while away |
| `src/game/save.ts` (modify) | `SAVE_VERSION` bump + migration |
| `src/ui/modals/TradingPostModal.tsx` (new) | Three tabs: Contracts, Caravan, Merchant |
| `src/ui/uiStore.ts` (modify) | `tradingPostOpen` + tab state |
| `src/ui/layout/MineStage.tsx` (modify) | Trading Post sprite becomes a button |
| `src/ui/modals/KingsHallModal.tsx` (modify) | Remove the Market section |
| `src/ui/layout/TopBar.tsx` (modify) | `Shop` → `Boosts` |
| `src/ui/layout/ModalLayer.tsx` (modify) | Mount the new modal |
| `src/styles.css` (modify) | Trading Post modal, contract cards, caravan progress |

---

## Task 1: Trade config

**Files:**
- Create: `src/config/trade.ts`

**Interfaces:**
- Produces: `TradeKind`, `TradeTemplate`, `TRADE_TEMPLATES`, `TRADE_TEMPLATE_MAP`, `TRADE`, `SURPLUS`

- [ ] **Step 1: Create the file**

```ts
import type { ResourceId } from '../game/types';

// Trading Post (2026-07-29). A contract is a round trip, not an exchange rate:
// the player hands goods over, the caravan is away for a while, and Crowns come
// back. Sizes are generated from the hold's CURRENT production rate, never from
// depth — see the plan's design notes for why the old depth-scaled price broke.

export type TradeKind = 'bulk' | 'guild' | 'special';

export interface TradeTemplate {
  id: string;
  kind: TradeKind;
  title: string;
  minDepth: number; // not offered until the hold reaches this depth
  // Resources asked for, each as SECONDS OF PRODUCTION at the current rate.
  // { stone: 300 } means "five minutes of the stone you are currently mining".
  demandSec: Partial<Record<ResourceId, number>>;
  travelSec: number;
  rewardCrowns: [number, number]; // inclusive band, rolled once at generation
}

export const TRADE_TEMPLATES: TradeTemplate[] = [
  {
    id: 'masonsGuild',
    kind: 'bulk',
    title: "Masons' Guild",
    minDepth: 75,
    demandSec: { stone: 300 },
    travelSec: 270,
    rewardCrowns: [8, 10],
  },
  {
    id: 'ironmongers',
    kind: 'guild',
    title: "Ironmongers' Contract",
    minDepth: 75,
    demandSec: { ore: 480 },
    travelSec: 420,
    rewardCrowns: [12, 16],
  },
  {
    id: 'roadWorks',
    kind: 'bulk',
    title: 'Road Works',
    minDepth: 75,
    demandSec: { stone: 360 },
    travelSec: 300,
    rewardCrowns: [9, 11],
  },
  {
    id: 'forgeContract',
    kind: 'special',
    title: 'Forge Contract',
    minDepth: 90,
    demandSec: { ingot: 600 },
    travelSec: 600,
    rewardCrowns: [18, 25],
  },
  {
    id: 'brewersExchange',
    kind: 'special',
    title: "Brewers' Exchange",
    minDepth: 100,
    demandSec: { ale: 540, stone: 240 },
    travelSec: 660,
    rewardCrowns: [20, 26],
  },
  {
    id: 'royalMint',
    kind: 'guild',
    title: 'Royal Mint',
    minDepth: 200,
    demandSec: { gold: 480 },
    travelSec: 480,
    rewardCrowns: [16, 22],
  },
  {
    id: 'jewellersCommission',
    kind: 'special',
    title: "Jeweller's Commission",
    minDepth: 450,
    demandSec: { gem: 600 },
    travelSec: 720,
    rewardCrowns: [24, 30],
  },
];

export const TRADE_TEMPLATE_MAP: Record<string, TradeTemplate> = Object.fromEntries(
  TRADE_TEMPLATES.map((t) => [t.id, t]),
);

export const TRADE = {
  offerSlots: 3,
  // A contract may never ask for less than this, however slow the hold is —
  // otherwise an early or striking hold gets "deliver 3 Stone" offers.
  minDemand: 25,
  // Ale and ingots are produced far slower than stone, so their raw
  // seconds-of-production would still be a trickle. Floors are per resource.
  minDemandByResource: { ale: 40, ingot: 8, gold: 15, gem: 4 } as Partial<Record<ResourceId, number>>,
} as const;

// Ship Surplus: the same caravan, a shorter trip, a worse rate. Deliberately
// unattractive next to a named contract — it is the pressure valve for a
// stockpile that has outgrown its uses, not the main way to earn.
export const SURPLUS = {
  travelSec: 120,
  cargoCapacity: 1000, // units per shipment, before any future wagon upgrade
  // Crowns per unit. Only stone and ore ship in bulk; gold and gems never do.
  ratePerUnit: { stone: 0.007, ore: 0.05 } as Partial<Record<ResourceId, number>>,
} as const;
```

- [ ] **Step 2: Typecheck**

Run: `npx tsc --noEmit`
Expected: no errors from this file.

- [ ] **Step 3: Commit**

```bash
git add src/config/trade.ts
git commit -m "feat(config): trade contract templates sized in seconds of production"
```

---

## Task 2: State, types and the save migration

**Files:**
- Modify: `src/game/types.ts`, `src/game/store.ts` (`initialState`), `src/game/save.ts`
- Modify: `src/game/save.test.ts`

**Interfaces:**
- Produces:
  - `interface TradeOffer { id: string; templateId: string; demand: Cost; rewardCrowns: number; travelSec: number }`
  - `interface Caravan { kind: 'contract' | 'surplus'; offerId?: string; templateId?: string; label: string; cargo: Cost; rewardCrowns: number; remainingSec: number }`
  - `GameState.tradeOffers: TradeOffer[]`, `GameState.caravan: Caravan | null`

- [ ] **Step 1: Add the types**

In `src/game/types.ts`, beside `ActiveOrder`:

```ts
// A trade offer on the board. `demand` and `rewardCrowns` are resolved once,
// when the offer is generated, and never move afterwards — a later upgrade
// makes the contract easier, which is intended.
export interface TradeOffer {
  id: string; // unique per generated offer, so a redraw cannot collide
  templateId: string;
  demand: Cost;
  rewardCrowns: number;
  travelSec: number;
}

// The single caravan. Null when it is at the post. Unlike a Royal Order this
// keeps counting down while the player is away: the goods are already gone and
// only time is left to spend.
export interface Caravan {
  kind: 'contract' | 'surplus';
  templateId?: string; // set for contract runs, so the collect can redraw its slot
  offerId?: string;
  label: string; // frozen at send time so the card reads right after collection
  cargo: Cost;
  rewardCrowns: number;
  remainingSec: number;
}
```

Add to `GameState`:

```ts
  tradeOffers: TradeOffer[]; // Trading Post board; offers do not expire
  caravan: Caravan | null; // the one caravan — contract runs and surplus runs share it
```

- [ ] **Step 2: Seed them in `initialState`**

```ts
    tradeOffers: [],
    caravan: null,
```

- [ ] **Step 3: Write the failing migration test**

Append to `src/game/save.test.ts`:

```ts
test('v10 saves gain an empty trade board and no caravan', () => {
  mem.set(
    SAVE_KEY,
    JSON.stringify({ version: 10, savedAt: 1, state: { depth: 200, crowns: 40 } }),
  );
  const loaded = loadGame()!.state;
  expect(loaded.tradeOffers).toEqual([]);
  expect(loaded.caravan).toBeNull();
  expect(loaded.crowns).toBe(40); // Crowns already banked are not taken away
});
```

- [ ] **Step 4: Run it**

Run: `npx vitest run src/game/save.test.ts -t "v10 saves"`
Expected: PASS already — both fields are additive with safe defaults, and `loadGame`'s `{ ...init, ...saved }` merge covers them. If it fails, stop: something else is wrong.

Because the merge covers this, **no `SAVE_VERSION` bump is needed after all**. Leave `SAVE_VERSION` at 10 and add no migration. The plan's Global Constraints said one bump; this step is where that turned out to be unnecessary, which is the better outcome. Delete the constraint line rather than inventing a migration to satisfy it.

- [ ] **Step 5: Commit**

```bash
git add src/game/types.ts src/game/store.ts src/game/save.test.ts
git commit -m "feat: trade offer board and caravan slot on game state"
```

---

## Task 3: The protected reserve (TDD)

**Files:**
- Create: `src/game/reserve.ts`, `src/game/reserve.test.ts`

**Interfaces:**
- Produces:
  - `export function protectedReserve(s: GameState): Cost` — what Ship Surplus must not touch
  - `export function surplusOf(s: GameState, resource: ResourceId): number`
- Consumes: `getCurrentGoal` from `./charter`; `orderStatus` from `./orders`.

- [ ] **Step 1: Write the failing test**

```ts
import { expect, test } from 'vitest';
import { protectedReserve, surplusOf } from './reserve';
import { initialState } from './store';

test('the next charter goal is protected from bulk shipping', () => {
  const s = { ...initialState(), depth: 200 };
  s.resources = { ...s.resources, stone: 2000 };
  s.charterGoalsDone = ['c1-hireMiner'];
  // c1-gatherStone wants 40 Stone: that much is off limits.
  expect(protectedReserve(s).stone ?? 0).toBeGreaterThan(0);
  expect(surplusOf(s, 'stone')).toBe(2000 - (protectedReserve(s).stone ?? 0));
});

test('an active order delivery is protected too, and the two stack', () => {
  const s = { ...initialState(), depth: 200 };
  s.resources = { ...s.resources, ore: 900 };
  s.activeOrders = [
    { templateId: 'oreTithe', remainingSec: 300, tier: 0, target: 240, progress: 0 },
  ];
  expect(protectedReserve(s).ore).toBe(150); // oreTithe delivers 150 Ore
  expect(surplusOf(s, 'ore')).toBe(750);
});

test('surplus never goes negative when the reserve exceeds the stockpile', () => {
  const s = { ...initialState(), depth: 200 };
  s.resources = { ...s.resources, ore: 10 };
  s.activeOrders = [
    { templateId: 'oreTithe', remainingSec: 300, tier: 0, target: 240, progress: 0 },
  ];
  expect(surplusOf(s, 'ore')).toBe(0);
});
```

- [ ] **Step 2: Run to verify it fails**

Run: `npx vitest run src/game/reserve.test.ts`
Expected: FAIL — cannot resolve `./reserve`.

- [ ] **Step 3: Implement**

```ts
import type { Cost, GameState, ResourceId } from './types';
import { getCurrentGoal } from './charter';
import { orderStatus } from './orders';

// What Ship Surplus must leave alone. Two sources, both already in the game:
// the Charter's next goal and the delivery cost of every active Royal Order.
//
// This guards the BULK button only. Accepting a named contract that eats into
// the reserve stays allowed — that is a deliberate choice the player is making
// with their eyes open, and the card warns them. A one-click "ship everything"
// is the thing that quietly sells the stone earmarked for the next building.
export function protectedReserve(s: GameState): Cost {
  const out: Cost = {};
  const add = (rid: ResourceId, amount: number) => {
    if (amount > 0) out[rid] = Math.max(out[rid] ?? 0, amount);
  };

  const goal = getCurrentGoal(s);
  if (goal) {
    // Charter goals express their need as progress toward a target; only
    // resource goals are meaningful here.
    const { current, target } = goal.goal.progress(s);
    const rid = charterGoalResource(goal.goal.id);
    if (rid && target > current) add(rid, target);
  }

  for (const order of s.activeOrders) {
    const status = orderStatus(s, order);
    if (!status?.deliver) continue;
    for (const [rid, amount] of Object.entries(status.deliver)) {
      add(rid as ResourceId, amount as number);
    }
  }

  return out;
}

export function surplusOf(s: GameState, resource: ResourceId): number {
  return Math.max(0, Math.floor(s.resources[resource] - (protectedReserve(s)[resource] ?? 0)));
}
```

`charterGoalResource(id)` maps a goal id to the resource it needs; implement it as a small lookup in this file covering the resource-gathering goals in `CHARTER` (`c1-gatherStone` → stone, `c3-ingots10` → ingot, `c4-gold50` → gold, `c5-gems20` → gem, `c6-gold300` → gold, `c6-gems40` → gem, `c7-gems100` → gem). Depth and building goals return `null`.

- [ ] **Step 4: Run to verify it passes**

Run: `npx vitest run src/game/reserve.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/game/reserve.ts src/game/reserve.test.ts
git commit -m "feat: protected reserve guards the next goal and order deliveries"
```

---

## Task 4: Offer generation (TDD)

**Files:**
- Create: `src/game/trade.ts`, `src/game/trade.test.ts`

**Interfaces:**
- Produces: `generateOffer(s, template, rng): TradeOffer`, `refillOffers(s, rng): TradeOffer[]`, `drawableTemplates(s, offers): TradeTemplate[]`
- Consumes: `productionRates` from `./economy`; `TRADE`, `TRADE_TEMPLATES` from `../config/trade`.

- [ ] **Step 1: Write the failing test**

```ts
import { expect, test } from 'vitest';
import { generateOffer, refillOffers } from './trade';
import { TRADE_TEMPLATE_MAP } from '../config/trade';
import { initialState } from './store';
import type { GameState } from './types';

function hold(over: Partial<GameState> = {}): GameState {
  const s = { ...initialState(), depth: 200, ...over };
  s.workers = { miner: 10, smith: 2, brewer: 2, scout: 0 };
  s.buildings = { ...s.buildings, mineShaft: 4, smelter: 2, brewery: 2, tradingPost: 1 };
  s.resources = { ...s.resources, ale: 300 };
  return s;
}

test('a contract asks for roughly its stated minutes of production', () => {
  const s = hold();
  const offer = generateOffer(s, TRADE_TEMPLATE_MAP.masonsGuild, () => 0.5);
  // demandSec.stone is 300, so the ask is ~5 minutes of the CURRENT stone rate.
  const rate = 
    s.workers.miner > 0 ? offer.demand.stone! / 300 : 0;
  expect(rate).toBeGreaterThan(0);
  expect(offer.demand.stone).toBeGreaterThanOrEqual(25); // TRADE.minDemand floor
  expect(Number.isInteger(offer.demand.stone)).toBe(true);
});

test('a faster hold is asked for more, so a contract stays five minutes of work', () => {
  const slow = generateOffer(hold(), TRADE_TEMPLATE_MAP.masonsGuild, () => 0.5);
  const fastState = hold();
  fastState.workers = { ...fastState.workers, miner: 40 };
  const fast = generateOffer(fastState, TRADE_TEMPLATE_MAP.masonsGuild, () => 0.5);
  expect(fast.demand.stone!).toBeGreaterThan(slow.demand.stone!);
});

test('rewards land inside the template band and are whole Crowns', () => {
  const s = hold();
  for (const r of [0, 0.5, 0.999]) {
    const offer = generateOffer(s, TRADE_TEMPLATE_MAP.masonsGuild, () => r);
    expect(offer.rewardCrowns).toBeGreaterThanOrEqual(8);
    expect(offer.rewardCrowns).toBeLessThanOrEqual(10);
    expect(Number.isInteger(offer.rewardCrowns)).toBe(true);
  }
});

test('the board fills to three and never repeats a template', () => {
  const offers = refillOffers(hold(), () => 0.5);
  expect(offers).toHaveLength(3);
  expect(new Set(offers.map((o) => o.templateId)).size).toBe(3);
});

test('templates above the hold depth are not offered', () => {
  const shallow = hold({ depth: 80 });
  for (const o of refillOffers(shallow, () => 0.5)) {
    expect(TRADE_TEMPLATE_MAP[o.templateId].minDepth).toBeLessThanOrEqual(80);
  }
});

test('a stalled hold still gets a takeable contract, not "deliver 2 stone"', () => {
  const idle = hold();
  idle.workers = { miner: 0, smith: 0, brewer: 0, scout: 0 };
  const offer = generateOffer(idle, TRADE_TEMPLATE_MAP.masonsGuild, () => 0.5);
  expect(offer.demand.stone).toBeGreaterThanOrEqual(25);
});
```

- [ ] **Step 2: Run to verify it fails**

Run: `npx vitest run src/game/trade.test.ts`
Expected: FAIL — cannot resolve `./trade`.

- [ ] **Step 3: Implement generation**

In `src/game/trade.ts`, implement:

- `demandFor(s, template)`: for each `[rid, seconds]` in `template.demandSec`, take the matching rate from `productionRates(s)` — `mining` for stone, `secondary[rid]` for ore/gold/gem, brewer output for ale, `ingotsSmelted`-equivalent for ingot (use `productionRates(s).smelt` if present, else derive from smith rate) — multiply by `seconds`, then `Math.max` against `TRADE.minDemandByResource[rid] ?? TRADE.minDemand`, then `Math.ceil`.
- `generateOffer(s, template, rng)`: builds the demand, rolls `rewardCrowns` inside the band with `Math.round`, and mints an id from `templateId` plus a counter.
- `drawableTemplates(s, offers)`: `minDepth <= s.depth` and not already on the board.
- `refillOffers(s, rng)`: tops up to `TRADE.offerSlots`, same same-reference-when-unchanged contract as `refillOrders`.

Every number that reaches `demand` or `rewardCrowns` must be an integer.

- [ ] **Step 4: Run to verify it passes**

Run: `npx vitest run src/game/trade.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/game/trade.ts src/game/trade.test.ts
git commit -m "feat: trade offers sized from the hold's current production rate"
```

---

## Task 5: Sending, travelling and collecting (TDD)

**Files:**
- Modify: `src/game/trade.ts`, `src/game/trade.test.ts`

**Interfaces:**
- Produces: `acceptOffer(s, offerId, rng)`, `tickCaravan(s, dt)`, `collectCaravan(s, rng)`, `shipSurplus(s, resource)`, `caravanReady(s)`

- [ ] **Step 1: Write the failing tests**

```ts
test('accepting a contract takes the goods now and sends the caravan', () => {
  const s = hold();
  s.resources = { ...s.resources, stone: 5000 };
  const offer = refillOffers(s, () => 0)[0];
  const sent = acceptOffer({ ...s, tradeOffers: [offer] }, offer.id, () => 0.5);
  expect(sent.resources.stone).toBe(5000 - (offer.demand.stone ?? 0));
  expect(sent.caravan?.remainingSec).toBe(offer.travelSec);
  expect(sent.caravan?.rewardCrowns).toBe(offer.rewardCrowns);
});

test('a contract that cannot be paid for is refused', () => {
  const s = hold();
  s.resources = { ...s.resources, stone: 0 };
  const offer = refillOffers(s, () => 0)[0];
  const attempted = acceptOffer({ ...s, tradeOffers: [offer] }, offer.id, () => 0.5);
  expect(attempted.caravan).toBeNull();
});

test('the caravan slot is exclusive: no second run while one is out', () => {
  const s = hold();
  s.resources = { ...s.resources, stone: 9000 };
  const offers = refillOffers(s, () => 0.5);
  const first = acceptOffer({ ...s, tradeOffers: offers }, offers[0].id, () => 0.5);
  const second = acceptOffer(first, offers[1].id, () => 0.5);
  expect(second.caravan?.offerId).toBe(first.caravan?.offerId);
  expect(second.resources.stone).toBe(first.resources.stone); // nothing taken twice
});

test('collecting pays whole Crowns and redraws only the slot it came from', () => {
  const s = hold();
  s.resources = { ...s.resources, stone: 9000 };
  const offers = refillOffers(s, () => 0.5);
  const sent = acceptOffer({ ...s, tradeOffers: offers }, offers[0].id, () => 0.5);
  const arrived = tickCaravan(sent, sent.caravan!.remainingSec);
  expect(caravanReady(arrived)).toBe(true);

  const collected = collectCaravan(arrived, () => 0.5);
  expect(collected.crowns).toBe(s.crowns + sent.caravan!.rewardCrowns);
  expect(Number.isInteger(collected.crowns)).toBe(true);
  expect(collected.caravan).toBeNull();
  expect(collected.tradeOffers).toHaveLength(3);
  // the two untouched offers survive verbatim — offers do not expire
  expect(collected.tradeOffers.map((o) => o.id)).toEqual(
    expect.arrayContaining([offers[1].id, offers[2].id]),
  );
});

test('collecting early pays nothing and keeps the caravan out', () => {
  const s = hold();
  s.resources = { ...s.resources, stone: 9000 };
  const offers = refillOffers(s, () => 0.5);
  const sent = acceptOffer({ ...s, tradeOffers: offers }, offers[0].id, () => 0.5);
  const halfway = tickCaravan(sent, 10);
  expect(collectCaravan(halfway, () => 0.5)).toBe(halfway);
});

test('ship surplus respects the reserve, the cargo cap, and pays whole Crowns', () => {
  const s = hold();
  s.resources = { ...s.resources, stone: 2300 };
  s.activeOrders = [
    { templateId: 'wallStone', remainingSec: 300, tier: 0, target: 800, progress: 0 },
  ];
  const shipped = shipSurplus(s, 'stone');
  // reserve is wallStone's 500 deliver; surplus 1800, capped at 1000
  expect(s.resources.stone - shipped.resources.stone).toBe(1000);
  expect(shipped.caravan?.kind).toBe('surplus');
  expect(Number.isInteger(shipped.caravan!.rewardCrowns)).toBe(true);
});

test('gold and gems never ship in bulk', () => {
  const s = hold();
  s.resources = { ...s.resources, gold: 900, gem: 90 };
  expect(shipSurplus(s, 'gold')).toBe(s);
  expect(shipSurplus(s, 'gem')).toBe(s);
});
```

- [ ] **Step 2: Run to verify they fail**

Run: `npx vitest run src/game/trade.test.ts`
Expected: FAIL — the new functions do not exist.

- [ ] **Step 3: Implement**

- `acceptOffer`: refuses when `s.caravan` is set, when the offer id is unknown, or when `canAfford` fails. Otherwise pays the demand, sets `caravan` from the offer, leaves `tradeOffers` untouched (the slot is redrawn on collect, not on send, so the board still shows what is out).
- `tickCaravan(s, dt)`: decrements `remainingSec` to a floor of 0; same-reference when nothing changed.
- `caravanReady(s)`: `s.caravan !== null && s.caravan.remainingSec <= 0`.
- `collectCaravan(s, rng)`: no-op unless ready. Adds `rewardCrowns`, clears the caravan, and for a `contract` run removes that offer and refills — `refillOffers` will draw a replacement for the freed slot and leave the others alone.
- `shipSurplus(s, resource)`: refuses when the caravan is out or the resource has no `SURPLUS.ratePerUnit` entry. Ships `min(surplusOf(s, resource), SURPLUS.cargoCapacity)`, refuses if that is 0, pays `Math.max(1, Math.round(units * rate))`.

- [ ] **Step 4: Run to verify they pass**

Run: `npx vitest run src/game/trade.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/game/trade.ts src/game/trade.test.ts
git commit -m "feat: send, travel and collect the caravan; ship surplus"
```

---

## Task 6: Wire into the tick and offline

**Files:**
- Modify: `src/game/systems/progression.ts`, `src/game/offline.ts`
- Modify: `src/game/offline.test.ts`

- [ ] **Step 1: Tick the caravan and top the board up**

In `applyProgressionSystem`, after the Royal Orders block:

```ts
  // Trading Post: the caravan counts down, and the board is topped up. Both are
  // no-ops until the Trading Post is built, which is what gates the feature.
  if (out.buildings.tradingPost >= 1) {
    out = tickCaravan(out, ctx.dt);
    const offers = refillOffers(out, ctx.rng);
    if (offers !== out.tradeOffers) out = { ...out, tradeOffers: offers };
  }
```

- [ ] **Step 2: Let the caravan mature offline**

`simulateOffline` restores `activeOrders` after the loop to freeze Royal Orders. The caravan must NOT be restored: add an explicit comment there and let its countdown stand, exactly as return timers already do.

Verify by reading `offline.ts` around the restore line before editing — if the caravan is not in the restore list, no code change is needed and this step is a comment only.

- [ ] **Step 3: Write the offline test**

```ts
test('the caravan comes home while the player is away; orders do not move', () => {
  const s = miners(2);
  s.buildings = { ...s.buildings, tradingPost: 1 };
  s.caravan = {
    kind: 'contract', templateId: 'masonsGuild', offerId: 'x', label: "Masons' Guild",
    cargo: { stone: 600 }, rewardCrowns: 9, remainingSec: 270,
  };
  s.activeOrders = [
    { templateId: 'wallStone', remainingSec: 120, tier: 0, target: 800, progress: 40 },
  ];
  const { state } = simulateOffline(s, 3600, NOW);
  expect(state.caravan?.remainingSec).toBe(0); // arrived
  expect(state.activeOrders[0].progress).toBe(40); // frozen, as before
  expect(state.activeOrders[0].remainingSec).toBe(120);
});
```

The contrast is the point: the same absence advances one and not the other, because the caravan is time already bought and the order is work still owed.

- [ ] **Step 4: Run**

Run: `npx vitest run src/game/offline.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/game/systems/progression.ts src/game/offline.ts src/game/offline.test.ts
git commit -m "feat: the caravan travels on the tick and while away"
```

---

## Task 7: Store actions, and the old exchange goes

**Files:**
- Modify: `src/game/store.ts`, `src/game/market.ts`, `src/config/market.ts`
- Modify: any test referencing `sellResource` or `SELLABLES`

- [ ] **Step 1: Add the actions**

`acceptTradeOffer(offerId)`, `collectCaravan()`, `shipSurplus(resource)` — each `set((s) => pureFn(s, ...))`, following `claimOrder`'s shape.

- [ ] **Step 2: Remove the flat exchange**

Delete `sellPrice` and `sellResource` from `src/game/market.ts`, `SELLABLES`/`SellableConfig`/`SELLABLE_MAP` from `src/config/market.ts`, and the `sellResource` action from the store. Keep `buyMarketPerk`, `MARKET_PERKS` and the three perks untouched.

The per-unit exchange is what this whole plan replaces: at 75 m a single 800-Stone pile bought most of a perk, and no amount of price tuning fixes a model where income scales with production and prices do not.

- [ ] **Step 3: Typecheck and fix fallout**

Run: `npx tsc --noEmit`
Expected: errors only where the removed exports were used. Update `market.test.ts` to drop the sell tests and keep the perk tests.

- [ ] **Step 4: Commit**

```bash
git add src/game/store.ts src/game/market.ts src/config/market.ts src/game/market.test.ts
git commit -m "feat: trade actions replace the flat per-unit exchange"
```

---

## Task 8: The Trading Post modal

**Files:**
- Create: `src/ui/modals/TradingPostModal.tsx`
- Modify: `src/ui/uiStore.ts`, `src/ui/layout/ModalLayer.tsx`, `src/ui/layout/MineStage.tsx`, `src/styles.css`

- [ ] **Step 1: uiStore**

Add `tradingPostOpen: boolean`, `tradingPostTab: 'contracts' | 'caravan' | 'merchant'`, `openTradingPost(tab?)`, `closeTradingPost()`. Follow `openKingsHall`'s shape.

- [ ] **Step 2: The modal**

Three tabs.

**Contracts** — one card per offer: title, `Deliver` as a `CostLabel`, `Reward: N Crowns`, `Travel: Xm`, and a `Send Caravan` button disabled when the caravan is out or the goods are short. When accepting would dip below the protected reserve, show a warning line rather than disabling — the reserve guards the bulk button, not a deliberate choice.

**Caravan** — when out: label, cargo, a progress bar, remaining time, reward. When home: a `Collect` button. When idle: the Ship Surplus panel, showing per resource `Protected Reserve`, `Available Surplus`, what will be shipped after the cargo cap, and what remains after. Only stone and ore appear.

**Merchant** — the three existing perks, unchanged.

- [ ] **Step 3: Open it from the sprite**

In `MineStage.tsx`, the Trading Post becomes a `<button className="surface-building trading-post-building">` calling `openTradingPost()`, matching how the mine entrance is already a button. Keep the `:active` transform override the entrance uses, or the sprite will jump on press.

- [ ] **Step 4: Typecheck and look at it**

Run: `npx tsc --noEmit`, then open the modal in the dev server with a seeded save at 200 m with `tradingPost: 1`.

- [ ] **Step 5: Commit**

```bash
git add src/ui/modals/TradingPostModal.tsx src/ui/uiStore.ts src/ui/layout/ModalLayer.tsx src/ui/layout/MineStage.tsx src/styles.css
git commit -m "feat(ui): the Trading Post gets its own modal, opened from the surface"
```

---

## Task 9: Market leaves the King's Hall; Shop becomes Boosts

**Files:**
- Modify: `src/ui/modals/KingsHallModal.tsx`, `src/ui/layout/TopBar.tsx`

- [ ] **Step 1: Remove the Market section**

Delete the Market tab/section from `KingsHallModal.tsx` (around line 368) and its now-unused imports. The Hall keeps records, trophies, artifacts, the Office and the Daily grant.

- [ ] **Step 2: Rename the Shop button**

In `TopBar.tsx` the `Shop` button sets the `adBoosts` panel — it opens Ad Boosts, not a shop. With a real Trading Post now on the surface, two things called "shop" is a trap. Rename the label to `Boosts` and update its title text.

- [ ] **Step 3: Typecheck and commit**

```bash
git add src/ui/modals/KingsHallModal.tsx src/ui/layout/TopBar.tsx
git commit -m "refactor(ui): Market moves to the Trading Post; Shop becomes Boosts"
```

---

## Task 10: Verification checkpoint

- [ ] **Step 1: Full suite** — `npm run test`
- [ ] **Step 2: Build** — `npm run build`
- [ ] **Step 3: Play the loop.** Seed a save at 200 m with a Trading Post and a large stockpile, then confirm end to end:
  1. Three offers on the board, sized to minutes of work rather than to depth.
  2. Accepting takes the goods immediately and starts the timer.
  3. No second run can start while the caravan is out — contract or surplus.
  4. Closing the tab for a few minutes and returning finds the caravan home, while an active Royal Order's progress and timer are untouched.
  5. Collect pays whole Crowns and redraws only that slot.
  6. Ship Surplus refuses to touch stone the next Charter goal needs.
- [ ] **Step 4: Commit any fixes.**

---

## Self-review notes

**Owner decisions honoured.** MVP scope — Tasks 1-9, with the wider merchant catalogue deliberately absent. Offers never expire and only the collected slot redraws — Task 5's collect test asserts the other two survive by id. One caravan for everything — Task 5's exclusivity test covers contract-vs-contract, and `shipSurplus` refuses while the caravan is out. Nothing depending on Side Caverns appears anywhere.

**Type consistency.** `TradeOffer` and `Caravan` are defined in Task 2 and consumed by name in Tasks 4, 5, 6 and 8. `protectedReserve`/`surplusOf` are defined in Task 3 and consumed in Task 5's `shipSurplus` and Task 8's surplus panel. `TRADE`/`SURPLUS`/`TRADE_TEMPLATES` are defined in Task 1 and consumed in Tasks 4 and 5.

**One correction to my own constraint.** The Global Constraints promised a `SAVE_VERSION` bump. Working through Task 2 it turned out both new fields are additive with safe defaults, which `loadGame`'s merge already covers — so the correct action is no bump and no migration, and Task 2 Step 4 says to delete the constraint line rather than manufacture a migration to satisfy it.

**Deliberately out of scope.** Caravan artwork and any animation of it crossing the surface — the owner is doing that separately. Rebalancing the three existing perk prices against the new, much slower Crown income: they were priced against an exchange that could mint ~86 Crowns from one stone pile, so they are now almost certainly too expensive. That is a live-numbers pass, best done after playing the loop rather than guessed here.
