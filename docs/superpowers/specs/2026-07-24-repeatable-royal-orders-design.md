# Repeatable Royal Orders with scaling tiers

**Date:** 2026-07-24
**Status:** approved

## Problem

Royal Orders were built as the "one more contract" retention hook, but they stop
being one. Two failures compound:

**Fixed targets go stale.** `wallStone` asks for 500 stone and pays 40 ale
forever. By the time the hold produces thousands of stone a minute, the order is
neither a goal nor a meaningful sink.

**The board empties exactly when it matters.** `drawable`
(`src/game/orders.ts:39-40`) refuses to offer any order whose goal is already
satisfied. The filter exists so "reach 300 m" never spawns pre-completed, but it
also means "Deliver 500 Stone" stops being offered the moment the player holds
500 stone — that is, as soon as stockpiles start growing.

The wider context: Deep Hold's resource accumulation problem is a shortage of
sinks. Every current sink is one-time — buildings, upgrades, hiring. Royal
Orders are the cheapest place to add a permanent, scaling one.

## Goal

Delivery orders repeat forever, and their targets and rewards climb with the
number of times the player has completed them, so they stay both a goal and a
sink at any stage of the game.

Growth is ×1.35 per tier, applied identically to the target and the reward.

**Tier is 0-based in state and code — it is the number of completions.** The UI
adds one, so a player's first contract reads "Tier 1". Every number below is
exact under the rounding rules in Architecture:

| Completions | Shown as | `wallStone` target | reward |
| --- | --- | --- | --- |
| 0 | Tier 1 | 500 stone | 40 ale |
| 2 | Tier 3 | 912 | 73 |
| 4 | Tier 5 | 1 661 | 133 |
| 7 | Tier 8 | 4 087 | 327 |
| 11 | Tier 12 | 13 572 | 1 086 |

The deal never gets worse, because the player hands over one resource and is
paid in another — the ratio staying constant is the point.

## Scope

**Scaling applies to an order when it has a `deliver` cost and its reward is not
a permanent modifier.** That rule is named once in code as `isScaling(config)`
rather than added as a config flag someone can forget to set on a new template.

Six templates therefore become repeatable and tiered — one delivery sink per
resource. Two exist today; four are new:

| Template | Deliver | Reward | minDepth | durationSec |
| --- | --- | --- | --- | --- |
| `wallStone` (existing) | 500 Stone | 40 Ale | 0 | 300 |
| `ingotQuota` (existing) | 40 Ingot | 60 Gold | 120 | 480 |
| `oreTithe` (new) | 150 Ore | 50 Gold | 100 | 360 |
| `cellarTithe` (new) | 200 Ale | 40 Gold | 60 | 420 |
| `goldTribute` (new) | 150 Gold | 8 Gem | 300 | 540 |
| `gemTribute` (new) | 20 Gem | 400 Gold | 500 | 600 |

Gold and gems are the reward currencies because late upgrades are priced in
them (`config/upgrades.ts:22-45`). All numbers above are a starting point for
owner tuning in `src/config/orders.ts`; no logic depends on their values.

Without the new templates the repeatable pool would be two while
`MAX_ACTIVE_ORDERS` is three — a permanently under-filled board, worse than
today.

**Not in scope:**

- The six modifier-reward orders (`smithsOre`, `feastAle`, `armoryIngots`,
  `goldHoard`, `surveyPact`, `gemCut`) stay one-time. A permanent bonus granted
  repeatedly is not a tier, it is a bug.
- `pushDeep` and `surveyPact` have no `deliver`, so they burn nothing and do not
  tier. Turning "reach 300 m" into an endless ladder would convert a one-off
  milestone into a treadmill.
- `MAX_ACTIVE_ORDERS` stays 3, `ORDER_HISTORY_CAP` stays 50, reroll (free and
  ad) is untouched.

## Architecture

### State

`GameState` gains `orderTiers: Record<string, number>` — completions per
template id. The existing `ordersCompleted` cannot serve this purpose: it is
capped at 50 entries (`orders.ts:6,114`), so past fifty orders the early entries
fall off and derived tiers would silently walk backwards.

`ActiveOrder` gains `tier: number`, frozen when the order is drawn. Without it,
claiming one order would raise the target of another already sitting on the
board — the player watches a card and its number moves.

### Scaling

One exported helper in `src/game/orders.ts`:

```
scaleFactor(tier) = ORDER_TIER_GROWTH ** tier        // 1.35 ** tier
scaledTarget = Math.ceil(base * scaleFactor(tier))   // target and deliver
scaledReward = Math.round(base * scaleFactor(tier))  // reward resources
```

`ORDER_TIER_GROWTH` lives in `src/config/orders.ts` next to the templates it
governs.

For a delivery order the progress target and the `deliver` amount are the same
number expressed twice (`progress: s.resources.stone vs 500`, `deliver:
{ stone: 500 }`). They scale by the same factor, and `config.test.ts` gets an
invariant asserting they match at tier 0 — otherwise a future edit to one of
them drifts the order into asking for an amount it does not consume.

`orderStatus` returns the scaled `target`, `deliver` and `reward` so every
consumer — claim logic and UI alike — reads one computed source.

### Claiming

`applyOrderClaim` pays the scaled deliver cost, grants the scaled reward, and
increments `orderTiers[templateId]`. The ale-storage rule already in place
(`orders.ts:97-100`: an ale reward is capped by storage but never removes ale)
is unchanged and now applies to the scaled amount.

### Drawing

`drawable` keeps the "already satisfied" filter for orders without `deliver`,
and drops it for orders with one. Being able to pay a delivery immediately is
the point of a sink, not a reason to withhold it. `refillOrders` stamps
`tier: s.orderTiers[id] ?? 0` on each drawn order.

### Save

`SAVE_VERSION` 8 → 9. The migration defaults `orderTiers` to `{}` and stamps
`tier: 0` onto every entry of a persisted `activeOrders` array. The stamping is
the part that needs a migration at all: `loadGame`'s merge is flat, so it never
reaches inside the array, and unmigrated orders would carry `tier: undefined`
into `Math.ceil(base * 1.35 ** undefined)` — `NaN`.

Existing players restart every template at tier 0 (shown as "Tier 1"). No
retro-grant from `ordersCompleted`, matching the precedent set by the v7 awards
migration.

## UI

`src/ui/OrdersPanel.tsx`:

- The eyebrow line shows the tier for scaling orders:
  `Royal Order · Tier 3 · 4:12 left`. Displayed as `tier + 1`, so a player's
  first contract reads "Tier 1". Non-scaling orders keep today's eyebrow.
- `RewardLabel` currently reads `ORDER_MAP[orderId].reward` directly, which
  would print the base reward while the claim pays the scaled one. It takes the
  scaled reward from the status object instead.

## Tests

`src/game/orders.test.ts`:

- Target and reward scale with tier: a `wallStone` at tier 2 asks 912 stone and
  pays 73 ale (`ceil(500·1.35²)`, `round(40·1.35²)`).
- Claiming increments `orderTiers` for that template and leaves others at zero.
- The tier is frozen at draw time: claiming a `wallStone` while a second order
  is on the board does not move the second order's target.
- A delivery order is offered even when the player already holds the goods —
  the regression guard for the drawable fix.
- Modifier orders do not scale: `smithsOre` asks 100 ore at any `orderTiers`
  value, and claiming it does not write an `orderTiers` entry.
- Every existing test in the file constructs `ActiveOrder` literals and needs
  `tier: 0` added.

`src/config/config.test.ts`:

- For every order with `deliver`: exactly one resource entry, and its amount
  equals the tier-0 progress target.
- Every scaling order's reward is resources only, and every modifier-reward
  order is non-scaling — the two categories stay disjoint.
- Template ids are unique and `ORDER_MAP` round-trips (extend the existing
  config invariants to cover the four new entries).

`src/game/save.test.ts`:

- A v8 save with a persisted `activeOrders` entry loads with `tier: 0` on it and
  `orderTiers` equal to `{}`.
