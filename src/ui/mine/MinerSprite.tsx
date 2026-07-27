import stripUrl from '../../assets/characters/miner_strip.png';

// Animated mining dwarf from the hand-painted 10-frame sprite sheet
// (assets/characters/miner_v1.png, sliced + aligned into miner_strip.png).
// Pure CSS steps() animation over the horizontal strip; the swing speed rides
// the inherited --dig-speed so morale / method / rally still pace it. Replaces
// the inline-SVG DwarfFigure for the mining pose only (the sheet has no
// walk/brewer poses — those keep the SVG).
export function MinerSprite() {
  return <span className="miner-sprite" style={{ backgroundImage: `url(${stripUrl})` }} aria-hidden="true" />;
}
