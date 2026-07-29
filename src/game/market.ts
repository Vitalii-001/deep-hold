import type { GameState } from './types';
import { MARKET_PERK_MAP } from '../config/market';

// Market perks (NEW_FEATURES.md §3). The per-unit exchange that used to live
// here is gone: sellPrice scaled with depth while production scaled far faster,
// so one stone pile bought most of a perk. Crowns are now earned by shipping a
// caravan — see game/trade.ts. Perk purchasing is unchanged.

// Buy a one-time perk: pays Crowns, records it in marketPerks, and lands its
// modifier in permanentBonuses so economy.ts applies the effect. Idempotent;
// no-op when already owned or unaffordable.
export function buyMarketPerk(s: GameState, perkId: string): GameState {
  const perk = MARKET_PERK_MAP[perkId];
  if (!perk) return s;
  if (s.marketPerks.includes(perkId)) return s;
  if (s.crowns < perk.costCrowns) return s;

  const permanentBonuses = s.permanentBonuses.includes(perk.modifier)
    ? s.permanentBonuses
    : [...s.permanentBonuses, perk.modifier];

  return {
    ...s,
    crowns: s.crowns - perk.costCrowns,
    marketPerks: [...s.marketPerks, perkId],
    permanentBonuses,
  };
}
