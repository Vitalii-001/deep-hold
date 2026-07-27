import { type CSSProperties } from 'react';
import { Boulder, type BoulderVariant } from './Boulder';

// Broken stone on the dig-face floor (spec 2026-07-27). Mounted inside
// .mine-activity-layer, which is already anchored at the face depth — so this
// rides the descent with no positioning logic of its own.
//
// Two bands: `back` sits behind the crew (they read as standing ON the debris),
// `front` is a couple of pebbles over the boots so they are not pasted on top
// of a flat floor. Positions are authored, never rolled at render time.

type Band = 'back' | 'front';

interface Slot {
  x: number; // % across the band
  b: number; // bottom offset in px (negative = nearer the viewer, in front)
  s: number; // size in px
  v: BoulderVariant;
  band: Band;
}

// 16 slots, 10 shown at once (8 back + 2 front). The spare 6 are what Task 4's
// shuffle rotates in, so the field changes without ever moving a stone.
export const SLOTS: Slot[] = [
  // back band — the debris spread, biggest pieces off-centre
  { x: 8, b: 2, s: 26, v: 0, band: 'back' },
  { x: 16, b: 0, s: 20, v: 2, band: 'back' },
  { x: 24, b: 4, s: 30, v: 1, band: 'back' },
  { x: 32, b: 0, s: 22, v: 0, band: 'back' },
  { x: 40, b: 3, s: 34, v: 2, band: 'back' },
  { x: 48, b: 0, s: 18, v: 1, band: 'back' },
  { x: 56, b: 5, s: 28, v: 0, band: 'back' },
  { x: 63, b: 0, s: 24, v: 2, band: 'back' },
  { x: 71, b: 2, s: 32, v: 1, band: 'back' },
  { x: 79, b: 0, s: 20, v: 0, band: 'back' },
  { x: 87, b: 3, s: 26, v: 2, band: 'back' },
  { x: 94, b: 0, s: 16, v: 1, band: 'back' },
  // front band — small pebbles only, over the boots
  { x: 30, b: -4, s: 16, v: 1, band: 'front' },
  { x: 52, b: -6, s: 14, v: 0, band: 'front' },
  { x: 68, b: -4, s: 18, v: 2, band: 'front' },
  { x: 44, b: -5, s: 15, v: 1, band: 'front' },
];

export const INITIAL_VISIBLE = [0, 2, 3, 4, 6, 7, 8, 10, 12, 14];

// Chips off the stone, on the pick strike. --dx spreads them left / up / right;
// --sp is the phase so the field never flashes in unison. Both are consumed by
// the existing rubbleSpark keyframes.
const SPARKS: { x: number; dx: number; ph: number }[] = [
  { x: 16, dx: -6, ph: 0.61 },
  { x: 24, dx: -11, ph: 0.08 },
  { x: 40, dx: 7, ph: 0.45 },
  { x: 56, dx: -8, ph: 0.72 },
  { x: 71, dx: 12, ph: 0.26 },
  { x: 87, dx: 9, ph: 0.9 },
];

export function FaceRubble({ tint, sparking }: { tint: string; sparking: boolean }) {
  const visible = INITIAL_VISIBLE;

  const band = (which: Band) => (
    <div className={`face-rubble-${which}`}>
      {visible
        .filter((i) => SLOTS[i].band === which)
        .map((i) => {
          const slot = SLOTS[i];
          return (
            <span
              key={i}
              className="face-rock"
              style={{ left: `${slot.x}%`, bottom: slot.b, width: slot.s, height: slot.s }}
            >
              <Boulder v={slot.v} />
            </span>
          );
        })}
    </div>
  );

  return (
    <div className="face-rubble" style={{ '--rock-tint': tint } as CSSProperties} aria-hidden="true">
      {band('back')}
      {band('front')}
      {sparking &&
        SPARKS.map((sp, i) => (
          <i
            key={`s${i}`}
            className="face-spark"
            style={{ left: `${sp.x}%`, '--dx': `${sp.dx}px`, '--sp': sp.ph } as CSSProperties}
          />
        ))}
    </div>
  );
}
