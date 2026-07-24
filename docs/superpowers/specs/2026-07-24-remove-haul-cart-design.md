# Remove the haul cart — mining credits in parallel

**Date:** 2026-07-24
**Status:** approved
**Supersedes:** `docs/superpowers/specs/2026-07-19-cart-courier-design.md`

## Problem

Mining output does not reach the player directly. `systems/mining.ts` writes into
`cartBuffer`, and a four-phase state machine (`game/cart.ts`: loading → up →
unloading → down) credits `resources` only at the end of an unload. Income
therefore arrives in bursts, one per haul cycle, and every consumer of mined
resources sits behind a queue.

The owner's decision: drop the cart, both as a mechanic and as a sprite. Mining
credits resources continuously, in parallel with everything else.

## Goal

Mined stone and layer secondaries land in `resources` in the same tick they are
produced. No intermediate buffer, no transport state, no cart visual.

## Non-goals

- Rebalancing production rates. The cart delayed income; it never reduced it.
  Steady-state income is unchanged, so no config values move.
- Compensating the Mine Shaft building. It loses `shaftSpeedPerLevel` (a
  cart-only knob) but keeps its real role: `+3` miner slots.
- Touching the `haulage` bottleneck itself, the `oreCarts` upgrade, or the
  `cleanHaulage` trophy. None of them is wired to the cart mechanic.

## Simulation

`systems/mining.ts` writes to `ctx.resources` instead of `ctx.cartBuffer`, for
stone and for each of the layer's secondary yields. The mining math (method
multipliers, Rich Vein survey bonus, `ctx.stoneMined` / `ctx.oreMined` /
`ctx.goldMined` accounting for progression and awards) is unchanged.

`applyCartSystem` leaves the pipeline in `tick.ts`, which becomes:

    ale → mining → processing → dig → progression

**Known behavioural change:** ore mined in a tick is currently invisible to the
smelter, because it sits in the buffer until delivery. Afterwards the smelter
sees it in the same tick. At `dt ≈ 0.1 s` the difference is negligible, and it
is the more honest reading of "parallel". Accepted deliberately.

### Files

| File | Change |
| --- | --- |
| `src/game/systems/mining.ts` | write into `ctx.resources` |
| `src/game/tick.ts` | drop the `applyCartSystem` step |
| `src/game/systems/context.ts` | drop `cartBuffer` / `cart` from `TickContext` and from finalization |
| `src/game/types.ts` | delete `CartPhase`, `CartState`; drop `cartBuffer` / `cart` from `GameState` |
| `src/game/store.ts` | drop the `idleCart` import and both initial fields |
| `src/config/balance.ts` | delete the `cart` block |
| `src/game/cart.ts` | delete |
| `src/game/systems/cart.ts` | delete |
| `src/game/cart.test.ts` | delete |

## Save

`SAVE_VERSION` 7 → 8, with a migration that pays out anything caught mid-haul
rather than dropping it on the floor:

1. Sum `cartBuffer` and `cart.load` into `resources`, per resource id, treating a
   missing entry as 0.
2. Delete `cart` and `cartBuffer` from the raw state.

Persistence needs no other change: `pickPersisted` derives its key list from
`initialState()`, so the fields stop being written the moment they leave the
store. The migration exists to credit the in-flight load, not to clean up keys —
without it a returning player silently loses whatever the cart was carrying.

## UI

Delete `src/ui/mine/MineCartLayer.tsx` (including `CartSprite`), remove its
render site from `src/ui/MineWorld.tsx`, and remove from `src/styles.css`:
`.mine-cart-layer`, `.mine-cart-rig`, `.cart-svg`, `.cart-pile*`, `.cart-float`,
the `cartPileGrow` / `cartPileDump` keyframes, and the matching lines in the
`prefers-reduced-motion` block.

The painted pipe on the shaft wall stays — it is part of the `shaft-interior`
tile art, not a cart asset.

Delivery feedback is not lost. `MineActivityLayer` already spawns floating
`+N 🪨` texts from `resources` deltas on a 900 ms interval. Today they pulse once
per haul; afterwards they flow evenly, which is exactly the feel this change is
after.

Two small fixes in `MineActivityLayer.tsx`:

- The `haulage` bottleneck tag reads `🛒 Cart queue`, but the bottleneck is
  "miners at capacity — build a Mine Shaft". Reword to `⛏ Crew capped`. The
  bottleneck id, label and hint in `forecast.ts` are unchanged.
- The file header comment lists "cart" among what the layer renders. Drop it.

## Tests

- `src/game/cart.test.ts` — deleted with the module.
- `src/game/tick.test.ts` — the `totalOf` helper collapses to `s.resources[rid]`.
  The test `cart credits mined stone only after the haul completes` is rewritten
  to assert the opposite: stone mined in a tick is in `resources` at the end of
  that same tick.
- `src/game/offline.test.ts` — conservation check no longer needs to account for
  stone in the buffer or on the cart.
- `src/game/economy.test.ts` — fixtures drop `cart` / `cartBuffer`.
- `src/game/save.test.ts` — new case: a v7 save with a non-empty `cartBuffer` and
  a loaded cart credits both to `resources` after `loadGame`, and comes back with
  no `cart` / `cartBuffer` fields.

## Docs

Mark `2026-07-19-cart-courier-design.md` superseded, pointing here. `CLAUDE.md`
and `AGENTS.md` never described the cart mechanic, so they need no edit.
