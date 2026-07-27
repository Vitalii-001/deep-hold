# Face-floor rubble — layer-tinted debris under the dig crew — design

Date: 2026-07-27. Status: approved by owner (chat, 2026-07-27).

Follows on from `2026-07-21-mine-workers-and-rubble-design.md`, which introduced
the blocking `RubblePile`. That pile answers "the shaft is abandoned". This spec
answers the next beat: "the shaft is being worked".

## Goal

Once the first miner breaks the starting rubble, the floor under the face crew
is never bare again. Broken stone of mixed sizes lies where they dig, tinted to
the layer they are cutting, throwing chips left-up-right in time with the picks.

## A. Placement and lifecycle

New component `src/ui/mine/FaceRubble.tsx`, mounted by `MineActivityLayer`
inside `.mine-activity-layer`. That element is already anchored at the face
depth, so the debris rides the dig face down with no new positioning logic.

- **Shown when** `!rubbleBlocked` — the boolean `MineActivityLayer` already
  derives from `rubbleProgress` (`MineActivityLayer.tsx`, `rubbleBlocked`).
  `RubblePile` and `FaceRubble` are mutually exclusive: exactly one of them is
  on screen at any time, and the handover is the moment the pile breaks.
- **Persists** regardless of miner count, morale or strike. Stone on the floor
  does not go away because the dwarves stopped.
- **Sparks** are gated on `miners > 0 && particlesEnabled` — the same condition
  that already gates `RubblePile`'s `sparking` prop.

### Z-order

Two sub-bands inside one wrapper:

| Band | z-index | Contents |
|---|---|---|
| `.face-rubble-back` | 2 (behind `.mine-dwarfs`) | 8 main stones |
| `.face-rubble-front` | 5 (in front of the boots) | 2 small pebbles |

The back band makes the crew read as standing *on* the debris; the front pebbles
stop them looking pasted on top of a flat floor.

## B. Geometry

The angular boulder in `RubblePile.tsx` (heptagon, light top facet, dark right
facet, one crack) is the house shape. Extract it to `src/ui/mine/Boulder.tsx`
and make its fills read CSS custom properties.

One property is the input — `--rock-tint`, set by the consumer. Everything else
derives from it, on the boulder element:

```css
.rubble-rock-svg          { --rock-base:  var(--rock-tint, #9c968c); }
.rubble-rock-svg.v-0      { --rock-base:  color-mix(in srgb, var(--rock-tint, #9c968c) 94%, #000); }
.rubble-rock-svg.v-2      { --rock-base:  color-mix(in srgb, var(--rock-tint, #9c968c) 92%, #fff); }
.rubble-rock-svg          { --rock-light: color-mix(in srgb, var(--rock-base) 74%, #fff);
                            --rock-dark:  color-mix(in srgb, var(--rock-base) 84%, #000); }
```

`--rock-tint` is deliberately a **different name** from `--rock-base`: a custom
property cannot reference itself, so the per-variant jitter needs an input name
and an output name. The fallback `#9c968c` in every `var()` is the current grey,
so a consumer that sets nothing gets today's look.

`RubblePile` sets no `--rock-tint`, so the starting pile renders exactly as it
does today — this refactor is visually a no-op there. `FaceRubble` sets it and
gets the tint.

The three tone variants (`v: 0 | 1 | 2`) keep owning **shape** (`pts` /
`lightPts` / `darkPts` / crack path) and now also carry the small tonal jitter
above, so a heap still reads as many stones rather than one repeated stamp.
Jitter is applied to the fills only, never with `filter: brightness()` on the
`<svg>` — that would drag the shared outline off `#3a342c` and break the drawn
family look.

The 74% / 84% mix ratios are not arbitrary: fed the current base grey `#9c968c`
they reproduce today's facet greys almost exactly (`#b6b1aa` vs the authored
`#b5afa4`; `#837e76` vs `#837d74`). The extraction is meant to be invisible.

Scatter parameters:

- ~10 stones visible, spread across a centred band `width: min(74%, 440px)`
  (matching `.mine-rubble`), `bottom` 0–10px.
- Sizes **14–34px** — deliberately smaller than the 38–52px blocking heap. This
  is debris, not a wall.
- Positions, sizes and variants are authored in a fixed array, exactly like
  `ROCKS` in `RubblePile.tsx`. No `Math.random()` at render time.

## C. The "breathing" shuffle

The debris field is permanent but not frozen: the dwarves keep kicking pieces
aside and knocking new ones loose.

- A pool of **16 authored slots**; **10** are visible at any moment.
- Every **8 s ± 2 s jitter**, two slots swap: one visible slot fades and shrinks
  out, one hidden slot fades in.
- Driven by a single `setInterval` in `FaceRubble` over a `visible: number[]`
  state — the same single-housekeeping-ticker discipline as `MineChunks`.
- Under `prefers-reduced-motion: reduce` the interval is **not started at all**
  (checked via `matchMedia`). CSS alone would disable the fade but leave the
  swap popping instantly, which is worse than not shuffling.

## D. Colour

`MineActivityLayer` already tracks `depthQ`. It resolves the tint and sets
`--rock-tint` on the `FaceRubble` wrapper; the light/dark facets derive in CSS
per §B. `color-mix` is supported in the Chrome/Edge targets CrazyGames requires.
The shared outline stays `#3a342c` — it is what makes every rock in the game
read as the same drawn family.

### Tint resolution

Pure function in `src/ui/mine/faceRockTint.ts`:

```ts
export function faceRockTint(depth: number): string
```

Returns `FACE_ROCK_TINT[layer.id]` when an override exists, otherwise
`layerAtDepth(depth).color`.

The override table lives in **UI, not `src/config/`** — emblem/mood/tint are art
direction, following the precedent set by `src/ui/events/eventPresentation.ts`.
`src/config/layers.ts` is not touched.

Starting overrides, and why each one is needed:

| Layer | `layer.color` | Override | Reason |
|---|---|---|---|
| `coal` | `#4a443e` | `#6b635a` | disappears against the dark shaft interior |
| `obsidian` | `#241a2e` | `#4a3d5c` | same, worse — near-black on near-black |
| `gold` | `#c9a227` | `#a8933f` | raw seam gold reads as treasure, not as spoil |

The other seven layers fall through to `layer.color`, and a layer added later
works with no edit here. These three hexes are the starting values; the
screenshot pass (§F) may nudge them, and that nudging is the only expected
change to this table.

## E. Sparks

Reuse the existing `rubbleSpark` keyframes verbatim. They are already synced to
`--dig-speed` (so morale and mining method pace them for free) and already take
`--sp` for per-spark phase and `--dx` for horizontal drift.

- 5–6 sparks, each anchored above a specific stone.
- `--dx` spread negative / near-zero / positive so chips fly left, up and right.
- Phases spread across the cycle so the field does not flash in unison.
- The existing `@media (prefers-reduced-motion: reduce) { .rubble-spark {...} }`
  rule gains `.face-spark` in its selector.

## Code

| File | Change |
|---|---|
| `src/ui/mine/Boulder.tsx` | new — the shared boulder SVG, extracted from `RubblePile`, fills read `--rock-*` with grey defaults |
| `src/ui/mine/RubblePile.tsx` | drop the local `Boulder`, import the shared one; no visual change |
| `src/ui/mine/faceRockTint.ts` | new — `FACE_ROCK_TINT` overrides + `faceRockTint(depth)` |
| `src/ui/mine/faceRockTint.test.ts` | new — override wins, fallthrough to `layer.color` |
| `src/ui/mine/FaceRubble.tsx` | new — slot pool, shuffle interval, back/front bands, sparks |
| `src/ui/mine/MineActivityLayer.tsx` | mount `<FaceRubble/>` when `!rubbleBlocked`; pass tint + sparking |
| `src/styles.css` | `.face-rubble*`, `.face-spark`, `--rock-*` derivation, reduced-motion selector |

No changes to `src/config/`, `src/game/`, save format or types. Nothing here
touches simulation.

## F. Verification

Logic surface is one pure function, so the automated side is one small test
file: `faceRockTint` returns the override where one exists and `layer.color`
otherwise.

Everything else is visual, verified through the screenshot loop
(`scripts/shot.mjs` + a seeded save, as used for the shaft-worker alignment fix):

- One capture per representative layer — Topsoil 20 m, Stone 30 m, Iron 80 m,
  Coal 130 m, Gold 210 m, Obsidian 720 m — confirming each tint reads as rock
  against its own layer band. This pass also fixes the override hexes in §D.
- The handover moment: rubble blocking → first miner clears → debris appears.
- 800×450 and mobile 390px: band stays centred, stones do not collide with the
  face HUD or the depth chip.
- `prefers-reduced-motion`: no sparks, no shuffle, stones still present.

## Budget

~12 static inline SVGs plus 6 CSS-animated dots and one 8 s interval. No new
filters beyond the `drop-shadow` already on `.rubble-heap`. Comfortably inside
the Chromebook target.

## Out of scope

Rubble as a clickable or collectible resource; debris reacting to the mining
method beyond the shared `--dig-speed`; tinting the starting `RubblePile`;
per-layer stone *shapes* (only tint varies by layer); carrying debris onto the
shaft-floor levels above the face.