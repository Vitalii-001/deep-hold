// The one angular cartoon boulder used everywhere rock is drawn in the shaft:
// heptagon body, light top facet, dark right facet, one crack. `v` picks the
// shape variant.
//
// Colour is NOT baked in. An ancestor sets --rock-tint and the facets derive
// from it in CSS (see .rubble-rock-svg in styles.css); with --rock-tint unset
// the defaults reproduce the original grey exactly. That is what lets the
// starting RubblePile stay grey while FaceRubble tints per mine layer.
const OUTLINE = '#3a342c';

export type BoulderVariant = 0 | 1 | 2;

export function Boulder({ v }: { v: BoulderVariant }) {
  const pts =
    v === 1
      ? '4,26 3,15 10,6 22,4 30,10 29,22 20,29 10,29'
      : v === 2
        ? '5,25 4,13 13,5 24,6 30,14 28,24 18,29 9,28'
        : '4,24 6,12 15,4 25,7 30,16 27,26 16,29 8,27';
  const lightPts = v === 1 ? '10,6 22,4 24,13 12,15' : v === 2 ? '13,5 24,6 25,15 14,15' : '15,4 25,7 25,15 13,14';
  const darkPts = v === 1 ? '29,22 20,29 22,15 24,13' : v === 2 ? '30,14 28,24 18,29 25,15' : '30,16 27,26 16,29 25,15';
  const crack = v === 1 ? 'M15 15 l3 6 -2 5' : v === 2 ? 'M16 15 l-2 6 3 5' : 'M14 15 l2 6 -2 6';
  return (
    <svg viewBox="0 0 34 32" className={`rubble-rock-svg v-${v}`} aria-hidden="true">
      <polygon points={pts} fill="var(--rock-base)" stroke={OUTLINE} strokeWidth="1.8" strokeLinejoin="round" />
      <polygon points={lightPts} fill="var(--rock-light)" />
      <polygon points={darkPts} fill="var(--rock-dark)" />
      <path d={crack} stroke={OUTLINE} strokeWidth="1.2" fill="none" strokeLinecap="round" />
    </svg>
  );
}