import { type CSSProperties } from 'react';

// Rubble blocking the abandoned starting shaft (spec 2026-07-21). A low mound
// of angular cartoon boulders across the dig face — each is its own SVG at
// natural aspect (percentage-positioned, NOT a stretched viewBox), so it reads
// as rock rather than flat plates. `stage` (0..2) thins the mound as the miner
// breaks it; `sparking` adds pick-strike sparks (synced to --dig-speed).
const OUTLINE = '#3a342c';

// One angular boulder in the RockChunkIcon house style: heptagon with a light
// top facet, a dark right facet and a crack. `v` picks a shape/tone variant.
function Boulder({ v }: { v: 0 | 1 | 2 }) {
  const tone = v === 0 ? ['#9c968c', '#b5afa4', '#837d74'] : v === 1 ? ['#928b81', '#aca69b', '#7a746b'] : ['#a49d92', '#bdb6ab', '#8b857b'];
  const [base, light, dark] = tone;
  const pts =
    v === 1
      ? '4,26 3,15 10,6 22,4 30,10 29,22 20,29 10,29'
      : v === 2
        ? '5,25 4,13 13,5 24,6 30,14 28,24 18,29 9,28'
        : '4,24 6,12 15,4 25,7 30,16 27,26 16,29 8,27';
  const lightPts = v === 1 ? '10,6 22,4 24,13 12,15' : v === 2 ? '13,5 24,6 25,15 14,15' : '15,4 25,7 25,15 13,14';
  const darkPts = v === 1 ? '29,22 20,29 22,15 24,13' : v === 2 ? '30,14 28,24 18,29 25,15' : '30,16 27,26 16,29 25,15';
  return (
    <svg viewBox="0 0 34 32" className="rubble-rock-svg" aria-hidden="true">
      <polygon points={pts} fill={base} stroke={OUTLINE} strokeWidth="1.8" strokeLinejoin="round" />
      <polygon points={lightPts} fill={light} />
      <polygon points={darkPts} fill={dark} />
      <path d={v === 1 ? 'M15 15 l3 6 -2 5' : v === 2 ? 'M16 15 l-2 6 3 5' : 'M14 15 l2 6 -2 6'} stroke={OUTLINE} strokeWidth="1.2" fill="none" strokeLinecap="round" />
    </svg>
  );
}

// left% / bottom(px) / size(px) / variant, and the stage at which it vanishes.
// The top-row cobbles go first (stage 1), then half the base (stage 2).
// A dense central mound stacked in three layers. Positions are % across a
// bounded, centred band (see .mine-rubble CSS) so the fixed-px boulders always
// overlap into a solid heap, and stack upward toward the middle. Higher layers
// clear first: top (hideAt 1) → mid (hideAt 2) → base stays until fully cleared.
const ROCKS: { x: number; b: number; s: number; v: 0 | 1 | 2; hideAt: number }[] = [
  // base row — tight, slightly bigger toward the centre
  { x: 5, b: 0, s: 40, v: 0, hideAt: 3 },
  { x: 13, b: 0, s: 46, v: 1, hideAt: 3 },
  { x: 21, b: 0, s: 44, v: 2, hideAt: 3 },
  { x: 29, b: 0, s: 50, v: 0, hideAt: 3 },
  { x: 38, b: 0, s: 48, v: 1, hideAt: 3 },
  { x: 47, b: 0, s: 52, v: 2, hideAt: 3 },
  { x: 56, b: 0, s: 50, v: 0, hideAt: 3 },
  { x: 65, b: 0, s: 48, v: 1, hideAt: 3 },
  { x: 73, b: 0, s: 46, v: 2, hideAt: 3 },
  { x: 81, b: 0, s: 44, v: 0, hideAt: 3 },
  { x: 90, b: 0, s: 42, v: 1, hideAt: 3 },
  { x: 96, b: 0, s: 38, v: 2, hideAt: 3 },
  // mid layer — nestled in the gaps, raised
  { x: 16, b: 20, s: 38, v: 2, hideAt: 2 },
  { x: 26, b: 24, s: 40, v: 0, hideAt: 2 },
  { x: 36, b: 26, s: 42, v: 1, hideAt: 2 },
  { x: 47, b: 28, s: 44, v: 2, hideAt: 2 },
  { x: 58, b: 26, s: 42, v: 0, hideAt: 2 },
  { x: 68, b: 24, s: 40, v: 1, hideAt: 2 },
  { x: 78, b: 20, s: 38, v: 2, hideAt: 2 },
  // top — a small crown at the centre
  { x: 34, b: 46, s: 32, v: 0, hideAt: 1 },
  { x: 47, b: 50, s: 34, v: 1, hideAt: 1 },
  { x: 60, b: 46, s: 32, v: 2, hideAt: 1 },
];

// Sparks fly off the top of the heap where picks bite. Phases spread the bursts
// so the crew reads as hammering out of unison. Each sits at a % across.
const SPARKS: { x: number; dx: number; ph: number }[] = [
  { x: 32, dx: -10, ph: 0.05 },
  { x: 46, dx: 9, ph: 0.42 },
  { x: 60, dx: -8, ph: 0.7 },
  { x: 74, dx: 11, ph: 0.24 },
  { x: 52, dx: 4, ph: 0.9 },
];

export function RubblePile({ stage, sparking }: { stage: number; sparking: boolean }) {
  return (
    <div className="rubble-heap" aria-hidden="true">
      {ROCKS.filter((r) => stage < r.hideAt).map((r, i) => (
        <span
          key={i}
          className="rubble-rock"
          style={{ left: `${r.x}%`, bottom: r.b, width: r.s, height: r.s } as CSSProperties}
        >
          <Boulder v={r.v} />
        </span>
      ))}
      {sparking &&
        SPARKS.map((sp, i) => (
          <i
            key={`s${i}`}
            className="rubble-spark"
            style={{ left: `${sp.x}%`, '--dx': `${sp.dx}px`, '--sp': sp.ph } as CSSProperties}
          />
        ))}
    </div>
  );
}
