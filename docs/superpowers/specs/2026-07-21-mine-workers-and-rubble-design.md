# Real miner count in scene + abandoned-mine rubble start — design

Date: 2026-07-21. Status: approved by owner (chat, 2026-07-21).

## A. Real miner count on screen
Currently the scene buckets miners (`visualMinerCount`: 1-2→1, 3-5→2, …). Show
the real count instead:
- **At the dig face:** `min(miners, 3)` dwarves (`MineActivityLayer`, unchanged
  swing/morale/debris/mug/dry-slump).
- **Above:** the remaining `miners − 3` stand on the nearest **shaft-floors**
  (painted timber beams), filling upward, and swing their picks too.

New component `src/ui/mine/ShaftWorkers.tsx`, rendered inside `.shaft-interior`
in `MineWorld` (which already computes `floorsPx` — the beam y-anchors and the
face depth). ~2 dwarves per beam (the shaft column is narrower than the face),
spread across the shaft width, each a `MinerSprite` standing feet-on-beam with a
per-dwarf swing phase; slightly smaller than face dwarves. Naturally capped by
available beams (deep shaft = many beams; early game few, but miner counts are
low then too).

## B. Mine starts at 20 m, blocked by rubble (abandoned)
- Fresh start `depth = BALANCE.dig.startDepthM` (**20**). Remove the old
  "first miner → 7 m" jump (`firstMinerShaftM`).
- New saved field `rubbleProgress` (seconds cleared, 0..`rubbleClearSec`).
  Fresh = 0 (blocked). Loaded saves deeper than 20 m default to cleared (no
  re-block) — handled in `loadGame` like `onboarding.introSeen`.
- **Dig system:** while `rubbleProgress < rubbleClearSec` the shaft does NOT
  descend; with ≥1 miner, `rubbleProgress += dt × workMult` (thirsty clears
  slower). Once cleared, normal descent resumes.
- **Visual:** drawn `src/ui/mine/RubblePile.tsx` (SVG rock heap spanning the
  face) shown while not cleared, in 3 damage stages driven by progress; the
  first miner swings and it breaks apart over ~5-6 swings (`rubbleClearSec` 6 s),
  then vanishes. A faint darkening at the face for the "abandoned" look.
- Config: `BALANCE.dig.startDepthM: 20`, `rubbleClearSec: 6`.

## Code
| File | Change |
|---|---|
| `src/config/balance.ts` | `dig` += `startDepthM: 20`, `rubbleClearSec: 6`; drop `firstMinerShaftM` |
| `src/game/types.ts` | GameState += `rubbleProgress: number` |
| `src/game/store.ts` | initialState `depth: 20`, `rubbleProgress: 0`; remove the first-miner depth jump |
| `src/game/save.ts` | default `rubbleProgress` to cleared for saves deeper than start |
| `src/game/systems/context.ts` | ctx += `rubbleProgress`; finalize carries it |
| `src/game/systems/dig.ts` | gate descent on rubble; accumulate clearing |
| `src/ui/mine/RubblePile.tsx` | new — SVG rubble, damage stages |
| `src/ui/mine/ShaftWorkers.tsx` | new — overflow dwarves on beams |
| `src/ui/mine/MineActivityLayer.tsx` | face dwarves = `min(miners,3)`; mount RubblePile while uncleared |
| `src/ui/MineWorld.tsx` | mount `<ShaftWorkers/>` in `.shaft-interior` |
| `src/styles.css` | `.rubble-pile`, `.shaft-worker`, floor-sprite sizing, abandoned darkening |
| tests | dig rubble gating; save default; update depth/first-miner + full-literal tests |

## Testing
- Dig: at depth 20 with `rubbleProgress 0` and a miner, depth stays until
  progress ≥ `rubbleClearSec`, then descends; no miner → no clearing.
- Save: a save deeper than start with no `rubbleProgress` loads cleared.
- Update `economy.test` literal (+`rubbleProgress`), the first-miner store test,
  and any depth-0-start assumptions.

## Out of scope
Rubble as a resource; per-worker pathing; changing the mine_bg art; workers on
floors reacting to morale individually beyond the shared swing speed.
