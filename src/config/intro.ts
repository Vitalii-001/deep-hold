// First-run introduction copy. The prologue is a 3-beat narrative overlay
// (ui/modals/IntroOverlay.tsx) shown automatically on first load. The player IS
// the Dwarven King; the Royal Steward addresses them as "My King" and reveals
// the three pillars: dig deep, keep the dwarves merry, grow the hold.

export interface IntroBeat {
  id: string;
  icon: string; // emoji placeholder (final: atlas/vignette art)
  title: string;
  body: string;
}

export const INTRO_SPEAKER = 'Royal Steward';

export const INTRO_BEATS: IntroBeat[] = [
  {
    id: 'dig',
    icon: '\u{26CF}\u{FE0F}',
    title: 'Dig Deep',
    body: 'My King, we found an abandoned mine in these hills. Rumor says it hides curious relics below, and every deeper layer promises richer stone, ore, gems and... who know what else.',
  },
  {
    id: 'ale',
    icon: '\u{1F37A}',
    title: 'Keep Them Merry',
    body: 'A dwarf runs on ale. Keep the cellar full and they mine with a song; let it run dry and the whole hold goes on strike.',
  },
  {
    id: 'grow',
    icon: '\u{1F451}',
    title: 'Grow Your Hold',
    body: "Hire, build, and send scouts ahead to grow a kingdom underground. Your seat is the King's Hall, where decrees, records, and trade all wait.",
  },
];

export const INTRO_CTA = 'To the Mine';