import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { BOULDER_ASPECT, Boulder, type BoulderVariant } from './Boulder';

// Broken stone on the dig-face floor (spec 2026-07-27). Mounted inside
// .mine-activity-layer, which is already anchored at the face depth — so this
// rides the descent with no positioning logic of its own.
//
// This is a STRATUM of spoil, not an ornament on a floor. Its job is to eat the
// hard horizontal seam where the tiled shaft background stops and the flat
// geological layer band begins: the band straddles that line, so the cut reads
// as a slope of broken rock instead of a ruled edge. The crew stands ankle-deep
// in it — front-band pieces deliberately overlap their boots.
//
// Two bands: `back` sits behind the crew, `front` in front of their boots.
// Positions are authored, never rolled at render time.

type Band = 'top' | 'back' | 'front';

interface Slot {
  x: number; // % across the band
  b: number; // bottom offset in px within the band (lower = deeper in the spoil)
  s: number; // WIDTH in px — height comes from the shape's own aspect
  v: BoulderVariant;
  band: Band;
}

// 42 slots, 31 shown at once (18 back + 13 front). The spares are what the
// shuffle rotates in, so the field changes without ever moving a stone.
//
// The two bands carry DIFFERENT shapes, and that split is what makes the seam
// disappear. The back band gets the tall pieces — cobbles (0-2), upright shards
// (4), wedges (7), flakes (5) — sized so they rise ABOVE the dig-face line and
// stand against the dark shaft background, breaking the ruled edge. The front
// band gets the flat ones — slabs (3), splinters (6) — lying below the line
// across the boots. Tall behind, flat in front reads as a bank of spoil; one
// uniform row at one height reads as a border.
export const SLOTS: Slot[] = [
  // back band — tall pieces crossing the seam
  { x: 2, b: 3, s: 14, v: 7, band: 'back' },
  { x: 6, b: 1, s: 17, v: 0, band: 'back' },
  { x: 10, b: 6, s: 11, v: 5, band: 'back' },
  { x: 14, b: 2, s: 13, v: 4, band: 'back' },
  { x: 18, b: 4, s: 16, v: 1, band: 'back' },
  { x: 22, b: 0, s: 19, v: 7, band: 'back' },
  { x: 26, b: 6, s: 12, v: 5, band: 'back' },
  { x: 30, b: 2, s: 15, v: 4, band: 'back' },
  { x: 34, b: 4, s: 18, v: 2, band: 'back' },
  { x: 38, b: 0, s: 14, v: 0, band: 'back' },
  { x: 42, b: 6, s: 11, v: 5, band: 'back' },
  { x: 46, b: 2, s: 16, v: 4, band: 'back' },
  { x: 50, b: 4, s: 19, v: 7, band: 'back' },
  { x: 54, b: 0, s: 13, v: 1, band: 'back' },
  { x: 58, b: 6, s: 12, v: 5, band: 'back' },
  { x: 62, b: 2, s: 17, v: 4, band: 'back' },
  { x: 66, b: 4, s: 15, v: 2, band: 'back' },
  { x: 70, b: 0, s: 18, v: 7, band: 'back' },
  { x: 74, b: 5, s: 11, v: 5, band: 'back' },
  { x: 78, b: 2, s: 16, v: 0, band: 'back' },
  { x: 82, b: 4, s: 13, v: 4, band: 'back' },
  { x: 86, b: 0, s: 17, v: 1, band: 'back' },
  { x: 91, b: 5, s: 12, v: 5, band: 'back' },
  { x: 96, b: 2, s: 14, v: 7, band: 'back' },
  // front band — flat pieces lying across the boots, below the line
  { x: 4, b: -4, s: 16, v: 3, band: 'front' },
  { x: 9, b: -2, s: 12, v: 6, band: 'front' },
  { x: 14, b: -5, s: 18, v: 3, band: 'front' },
  { x: 19, b: -1, s: 11, v: 5, band: 'front' },
  { x: 24, b: -4, s: 20, v: 6, band: 'front' },
  { x: 29, b: -2, s: 14, v: 3, band: 'front' },
  { x: 34, b: -5, s: 16, v: 6, band: 'front' },
  { x: 39, b: -1, s: 12, v: 5, band: 'front' },
  { x: 44, b: -4, s: 19, v: 3, band: 'front' },
  { x: 49, b: -2, s: 15, v: 6, band: 'front' },
  { x: 54, b: -5, s: 17, v: 3, band: 'front' },
  { x: 59, b: -1, s: 11, v: 5, band: 'front' },
  { x: 64, b: -4, s: 20, v: 6, band: 'front' },
  { x: 69, b: -2, s: 14, v: 3, band: 'front' },
  { x: 74, b: -5, s: 16, v: 6, band: 'front' },
  { x: 79, b: -1, s: 12, v: 5, band: 'front' },
  { x: 85, b: -4, s: 18, v: 3, band: 'front' },
  { x: 92, b: -2, s: 13, v: 6, band: 'front' },
  // top row — a second course of stone settled INTO the bank, not perched over
  // it. Its b values sit only ~2px above the back band's (which run 0-6): high
  // enough to break the top edge, low enough that every piece still rests on
  // the mass below instead of floating on the wall. Sizes range wide (8-19px)
  // and the heights stagger, so the spoil thins out upward rather than ending
  // on a second straight edge. Appended after the other bands so the earlier
  // slot indices keep their meaning.
  { x: 5, b: 4, s: 11, v: 5, band: 'top' },
  { x: 12, b: 7, s: 8, v: 5, band: 'top' },
  { x: 19, b: 3, s: 17, v: 7, band: 'top' },
  { x: 26, b: 8, s: 10, v: 4, band: 'top' },
  { x: 33, b: 3, s: 14, v: 0, band: 'top' },
  { x: 40, b: 6, s: 9, v: 5, band: 'top' },
  { x: 47, b: 2, s: 19, v: 1, band: 'top' },
  { x: 54, b: 7, s: 11, v: 4, band: 'top' },
  { x: 61, b: 4, s: 15, v: 7, band: 'top' },
  { x: 68, b: 3, s: 8, v: 5, band: 'top' },
  { x: 75, b: 7, s: 13, v: 2, band: 'top' },
  { x: 82, b: 3, s: 18, v: 0, band: 'top' },
  { x: 89, b: 8, s: 10, v: 5, band: 'top' },
  { x: 95, b: 5, s: 12, v: 4, band: 'top' },
];

export const INITIAL_VISIBLE = [
  0, 1, 2, 4, 5, 6, 8, 9, 10, 12, 13, 14, 16, 17, 18, 20, 21, 23, // back
  24, 25, 27, 28, 30, 31, 33, 34, 36, 37, 39, 41, // front
  42, 43, 45, 46, 48, 49, 51, 52, 54, 55, // top
];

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

const SHUFFLE_BASE_MS = 8000;
const SHUFFLE_JITTER_MS = 2000; // +/- this, so the swaps never land on a beat
const SWAP_OUT_MS = 500; // must match the faceRockOut animation duration

// Rotating pickers rather than random ones: the field looks equally unplanned,
// and a deterministic walk cannot pick the same slot twice in a row or starve a
// corner of the band.
function pickOutgoing(visible: number[], n: number): number {
  return visible[n % visible.length];
}

function pickIncoming(visible: number[], band: Band, n: number): number | null {
  const hidden = SLOTS.map((_, i) => i).filter((i) => !visible.includes(i) && SLOTS[i].band === band);
  if (hidden.length === 0) return null;
  return hidden[n % hidden.length];
}

function prefersReducedMotion(): boolean {
  return typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export function FaceRubble({ tint, sparking }: { tint: string; sparking: boolean }) {
  const [visible, setVisible] = useState<number[]>(INITIAL_VISIBLE);
  const [leaving, setLeaving] = useState<number | null>(null);
  // The timer reads the current field through refs, never through the state
  // closure: the effect runs once and must not be torn down on every swap.
  const visibleRef = useRef(INITIAL_VISIBLE);
  const rotation = useRef(0);

  useEffect(() => {
    // CSS can silence the fade but not the swap, and an instant pop is worse
    // than a still field — so under reduced motion we simply never start.
    if (prefersReducedMotion()) return;
    let nextTimer: ReturnType<typeof setTimeout> | undefined;
    let outTimer: ReturnType<typeof setTimeout> | undefined;

    const schedule = () => {
      const delay = SHUFFLE_BASE_MS + (Math.random() * 2 - 1) * SHUFFLE_JITTER_MS;
      nextTimer = setTimeout(run, delay);
    };

    const run = () => {
      const cur = visibleRef.current;
      const out = pickOutgoing(cur, rotation.current);
      const incoming = pickIncoming(cur, SLOTS[out].band, rotation.current);
      rotation.current += 1;
      if (incoming === null) {
        schedule(); // band is full — nothing to swap in, try again next tick
        return;
      }
      setLeaving(out);
      outTimer = setTimeout(() => {
        const next = cur.map((i) => (i === out ? incoming : i));
        visibleRef.current = next;
        setVisible(next);
        setLeaving(null);
      }, SWAP_OUT_MS);
      schedule();
    };

    schedule();
    return () => {
      if (nextTimer) clearTimeout(nextTimer);
      if (outTimer) clearTimeout(outTimer);
    };
  }, []);

  const band = (which: Band) => (
    <div className={`face-rubble-${which}`}>
      {visible
        .filter((i) => SLOTS[i].band === which)
        .map((i) => {
          const slot = SLOTS[i];
          return (
            <span
              key={i}
              className={`face-rock ${leaving === i ? 'leaving' : ''}`}
              style={{
                left: `${slot.x}%`,
                bottom: slot.b,
                width: slot.s,
                // height follows the shape, not the box: a slab sized square
                // would render as a cobble and defeat the point of the variant
                height: Math.round(slot.s * BOULDER_ASPECT[slot.v]),
              }}
            >
              <Boulder v={slot.v} />
            </span>
          );
        })}
    </div>
  );

  return (
    <div className="face-rubble" style={{ '--rock-tint': tint } as CSSProperties} aria-hidden="true">
      {/* painted back to front: the top row shares the back band's z-index, so
          DOM order is what tucks it behind the nearer stones */}
      {band('top')}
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
