# Offline rate: additive bonuses with a hard 1.0 ceiling

**Date:** 2026-07-24
**Status:** approved

## Problem

Offline yield is currently *better* than playing. `src/game/offline.ts:26` computes

```ts
const rate = BALANCE.offline.rate * statMult(s, 'offline', now);
```

and `statMult` (`src/game/economy.ts:150`) multiplies every contributing modifier.
Four sources feed the `offline` stat:

| Source | Kind | Current value |
| --- | --- | --- |
| `BALANCE.offline.rate` | base | 0.5 |
| `nightShift` | upgrade (ingot 15, 120 m, Great Hall) | ×1.5 |
| `ancestralOverseers` | upgrade (gem 25, 450 m, Temple) | ×2 |
| `nightShiftPact` | market perk (80 Crowns) | ×1.25 |
| `mastersLedger` | market perk (220 Crowns) | ×1.4 |

Product: **2.625**. A fully-equipped player earns 262% of the live rate while
away, and with `capHours: 12` a single night is worth ~31 hours of active play.
Nothing clamps it. This is the root of the resource-accumulation problem.

## Goal

Offline yield never exceeds the live rate. Bonuses are additive percentage
points on top of a 0.5 base, and the full set lands exactly on the 1.0 ceiling.

| Owned | Rate |
| --- | --- |
| nothing | 0.50 |
| + Night Shift (+0.15) | 0.65 |
| + Ancestral Overseers (+0.20) | 0.85 |
| + Master's Ledger (+0.10) | 0.95 |
| + Night Shift Pact (+0.05) | 1.00 |

The split preserves the current strength ordering (2.0 > 1.5 > 1.4 > 1.25) and
sums to exactly +0.50, so no purchase is silently eaten by the clamp. Order of
acquisition does not matter — addition commutes.

## Non-goals

- **Absence duration does not change the rate.** Owner decision: a rate that
  climbs the longer you stay away rewards not playing, which is the wrong
  incentive for a portal game built on return visits.
- **No separate "Claim" gating screen.** `src/ui/OfflineModal.tsx` already shows
  elapsed time and per-resource totals, and `src/game/boot.ts:19-21` applies the
  simulated state before the modal opens. Turning that into a claim gate means
  holding unclaimed yield in `GameState` — a state-shape change that buys
  nothing the modal does not already communicate. Out of scope.
- **`capHours: 12` is unchanged.** The ceiling fixes the rate; the cap is a
  separate lever, to be revisited after playtesting.
- No changes to `mining`, `smelt`, `brew`, `aleThrift` or `dig`. Their
  multiplicative stacking is intentional and stays.

## Architecture

`offline` leaves `StatId`, which becomes
`'mining' | 'smelt' | 'brew' | 'aleThrift' | 'dig'` — the stats where
multiplication is genuinely wanted. Keeping both semantics inside
`getStatBreakdown` would mean an `additive` flag and branching in code five
healthy stats depend on, for the sake of the sixth.

### New: `src/config/offlineBonuses.ts`

One explicit map from source id to percentage points. The ids are the upgrade
ids and the modifier ids, which is what `s.upgrades` and `s.permanentBonuses`
already store.

```ts
export const OFFLINE_BONUSES: Record<string, number> = {
  nightShift: 0.15,
  ancestralOverseers: 0.20,
  mastersLedger: 0.10,
  nightShiftPact: 0.05,
};
```

### New: `offlineRate(s: GameState): number` in `src/game/offline.ts`

A pure function, exported for tests, and the only place offline math lives:

```
min(BALANCE.offline.maxRate, BALANCE.offline.baseRate + Σ OFFLINE_BONUSES[id]
    for every id in s.upgrades ∪ s.permanentBonuses)
```

Ids absent from the map contribute nothing. `simulateOffline` calls it instead
of `BALANCE.offline.rate * statMult(...)`; nothing else in the codebase reads
the offline rate.

### Balance config

`BALANCE.offline` renames `rate` → `baseRate` and gains `maxRate: 1.0`. The
rename is deliberate: `rate` no longer describes what the field is, and leaving
the old name invites someone to use it as the final rate again.

### Config entries

`UpgradeConfig.stat` and `.mult` become optional — "an upgrade that is not a
stat multiplier" is now a real category. This is safe: `getStatBreakdown`
guards with `u.stat === stat` (undefined never matches), `buyUpgrade`
(`src/game/store.ts:140-147`) reads only `cost` / `unlockDepth` /
`requiresBuilding`, and no UI renders upgrade multipliers. `ModifierConfig.stat`
and `.statMult` are already optional.

Four entries drop `stat` / `mult` / `statMult` and get honest descriptions:

| Entry | File | New description |
| --- | --- | --- |
| `nightShift` | `config/upgrades.ts:42` | `The hold never sleeps. +15% offline yield.` |
| `ancestralOverseers` | `config/upgrades.ts:43` | `The dead keep excellent books. +20% offline yield.` |
| `nightShiftPact` | `config/modifiers.ts:29` | `+5% offline yield.` |
| `mastersLedger` | `config/modifiers.ts:30` | `+10% offline yield.` |

`MARKET_PERKS` (`config/market.ts:29-31`) carries its own duplicate description
strings for the two perks; those need the same rewording.

### Save

No migration. The state shape does not change — the bonuses continue to live in
the existing `upgrades` and `permanentBonuses` arrays, and only their
interpretation moves.

**Existing saves are nerfed on purpose.** A player who owns all four goes from
2.625 to 1.00. That is the point of the change, and there is no grandfathering.

## UI

`src/ui/OfflineModal.tsx` gains one line under the elapsed-time greeting,
stating the pace the hold worked at:

> The hold worked at 85% pace while you were away.

At the ceiling it reads `at full pace (100%)` instead of a bare number, so the
cap is legible as an achievement rather than a truncation. The value comes from
`offlineRate(state)` carried on `OfflineSummary` as a new `rate: number` field —
the modal must not recompute it, because the summary describes a run that
already happened.

This is the transparency the current build lacks: four purchasable bonuses feed
a number the player never sees.

## Tests

`src/game/offline.test.ts`:

- `offlineRate` with nothing owned is `BALANCE.offline.baseRate`.
- Each bonus adds its own points: owning `nightShift` alone gives 0.65.
- The full set gives exactly 1.0 — asserted as an exact sum, so a future config
  edit that breaks the "lands on the ceiling" property fails loudly.
- Unknown ids in `upgrades` / `permanentBonuses` contribute 0.
- The existing `offline gains at 50% of live rate` test keeps passing unchanged
  (its fixture owns no offline bonuses) — it is the regression guard that the
  base rate did not move.
- End-to-end: a state owning all four bonuses gains more than the bare state
  over the same window, but no more than double it. Not an exact 2×: the two
  runs dig to different depths, so layer yields diverge slightly over a 12-hour
  window. The upper bound is the property worth asserting.

The clamp itself cannot be exercised through the shipped config, because the
bonuses sum to exactly the ceiling. Guard it where it can actually break —
a config invariant in `src/config/config.test.ts`:

- `BALANCE.offline.baseRate + Σ OFFLINE_BONUSES ≤ BALANCE.offline.maxRate`,
  so a future balance edit that would push offline past the live rate fails in
  CI instead of shipping.
- The same sum equals `maxRate` exactly, pinning the "full set lands on the
  ceiling, nothing is wasted" property this design is built on.

`src/game/market.test.ts:50-55` currently asserts a perk raises
`statMult(s, 'offline', 0)`. It moves to `offlineRate` and asserts the additive
step (`0.5` → `0.55` for `nightShiftPact`).

`src/game/economy.test.ts` needs no change — no existing test covers the
`offline` stat through `getStatBreakdown`.
