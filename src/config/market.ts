// Market perks (NEW_FEATURES.md §3). Crowns buy quality of life, never active
// production — that rule is what keeps the Market from eating the game's own
// progression. Crowns themselves are earned through caravan contracts
// (config/trade.ts); the flat per-unit sell table that used to live here is
// gone, because its price scaled with depth while output scaled far faster.

export interface MarketPerkConfig {
  id: string; // doubles as the config/modifiers.ts id whose effect it grants
  name: string;
  costCrowns: number;
  description: string;
  modifier: string; // MODIFIERS id added to permanentBonuses on purchase
}

export const MARKET_PERKS: MarketPerkConfig[] = [
  { id: 'deepCellar', name: 'Deep Cellar', costCrowns: 40, description: '+200 ale storage.', modifier: 'deepCellar' },
  { id: 'nightShiftPact', name: 'Night Shift Pact', costCrowns: 80, description: '+5% offline yield.', modifier: 'nightShiftPact' },
  { id: 'mastersLedger', name: "Master's Ledger", costCrowns: 220, description: '+10% offline yield.', modifier: 'mastersLedger' },
];

export const MARKET_PERK_MAP: Record<string, MarketPerkConfig> = Object.fromEntries(
  MARKET_PERKS.map((p) => [p.id, p]),
);
