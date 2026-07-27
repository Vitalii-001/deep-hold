// The drawn rock shapes used everywhere stone appears in the shaft. `v` picks
// the shape; every shape is the same drawn family — flat outline #3a342c, a
// light top facet, a dark right facet, one hairline crack.
//
// Colour is NOT baked in. An ancestor sets --rock-tint and the facets derive
// from it in CSS (see .rubble-rock-svg in styles.css); with --rock-tint unset
// the defaults reproduce the original grey exactly. That is what lets the
// starting RubblePile stay grey while FaceRubble tints per mine layer.
//
// Variants 0-2 are the original chunky heptagons and are load-bearing: the
// blocking RubblePile is built from them and must not change. Variants 3-7 were
// added for the dig-face debris, which needs shapes that read as SPLIT rock
// rather than cobbles — slabs, shards, flakes and splinters. They are not
// square, so a consumer sizing them must use BOULDER_ASPECT.
const OUTLINE = '#3a342c';

export type BoulderVariant = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7;

interface Shape {
  vb: string; // viewBox
  w: number; // viewBox width, for deriving stroke weight
  body: string;
  light: string;
  dark: string;
  crack: string;
}

const SHAPES: Record<BoulderVariant, Shape> = {
  // --- 0-2: the original cobbles (RubblePile) -----------------------------
  0: {
    vb: '0 0 34 32',
    w: 34,
    body: '4,24 6,12 15,4 25,7 30,16 27,26 16,29 8,27',
    light: '15,4 25,7 25,15 13,14',
    dark: '30,16 27,26 16,29 25,15',
    crack: 'M14 15 l2 6 -2 6',
  },
  1: {
    vb: '0 0 34 32',
    w: 34,
    body: '4,26 3,15 10,6 22,4 30,10 29,22 20,29 10,29',
    light: '10,6 22,4 24,13 12,15',
    dark: '29,22 20,29 22,15 24,13',
    crack: 'M15 15 l3 6 -2 5',
  },
  2: {
    vb: '0 0 34 32',
    w: 34,
    body: '5,25 4,13 13,5 24,6 30,14 28,24 18,29 9,28',
    light: '13,5 24,6 25,15 14,15',
    dark: '30,14 28,24 18,29 25,15',
    crack: 'M16 15 l-2 6 3 5',
  },
  // --- 3-7: split rock for the dig-face debris ----------------------------
  // A broad flat slab, the piece that shears off a wall in one plate.
  3: {
    vb: '0 0 40 20',
    w: 40,
    body: '3,17 2,9 9,4 24,3 35,6 38,13 33,18 14,18',
    light: '9,4 24,3 26,9 11,10',
    dark: '35,6 38,13 33,18 26,9',
    crack: 'M20 10 l3 4 -2 3',
  },
  // An upright shard standing on its narrow end.
  4: {
    vb: '0 0 20 30',
    w: 20,
    body: '6,28 3,17 5,7 11,2 16,9 17,20 13,28',
    light: '5,7 11,2 13,10 7,12',
    dark: '16,9 17,20 13,28 13,10',
    crack: 'M9 13 l2 6 -1 5',
  },
  // A small flake — the chip a pick knocks loose.
  5: {
    vb: '0 0 24 19',
    w: 24,
    body: '3,16 4,7 11,3 20,6 21,14 14,17',
    light: '4,7 11,3 13,8 6,10',
    dark: '20,6 21,14 14,17 13,8',
    crack: 'M10 9 l2 4',
  },
  // A long low splinter, the piece that lies flattest in the spoil.
  6: {
    vb: '0 0 40 18',
    w: 40,
    body: '2,14 6,7 16,3 30,4 38,10 34,16 16,16',
    light: '6,7 16,3 30,4 31,8 12,10',
    dark: '38,10 34,16 16,16 31,8',
    crack: 'M22 9 l4 4',
  },
  // A blunt wedge, thicker at one end.
  7: {
    vb: '0 0 28 22',
    w: 28,
    body: '3,19 2,10 10,3 22,5 26,13 20,20',
    light: '10,3 22,5 23,11 12,11',
    dark: '22,5 26,13 20,20 23,11',
    crack: 'M14 12 l2 4 -1 3',
  },
};

// height / width of each shape's viewBox. A consumer that sizes a boulder by
// width must derive its height from this, or the flat pieces render stretched
// into cobbles and the whole point of adding them is lost.
export const BOULDER_ASPECT: Record<BoulderVariant, number> = {
  0: 32 / 34,
  1: 32 / 34,
  2: 32 / 34,
  3: 20 / 40,
  4: 30 / 20,
  5: 19 / 24,
  6: 18 / 40,
  7: 22 / 28,
};

export function Boulder({ v }: { v: BoulderVariant }) {
  const s = SHAPES[v];
  // Stroke is derived from the viewBox width so every shape carries the same
  // visual outline weight once scaled down, whatever its aspect.
  const bodyStroke = s.w * 0.053;
  const crackStroke = s.w * 0.035;
  return (
    <svg viewBox={s.vb} className={`rubble-rock-svg v-${v}`} aria-hidden="true">
      <polygon points={s.body} fill="var(--rock-base)" stroke={OUTLINE} strokeWidth={bodyStroke} strokeLinejoin="round" />
      <polygon points={s.light} fill="var(--rock-light)" />
      <polygon points={s.dark} fill="var(--rock-dark)" />
      <path d={s.crack} stroke={OUTLINE} strokeWidth={crackStroke} fill="none" strokeLinecap="round" />
    </svg>
  );
}
