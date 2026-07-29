import { expect, test } from 'vitest';
import { buyMarketPerk } from './market';
import { MARKET_PERKS } from '../config/market';
import { MODIFIERS } from '../config/modifiers';
import { offlineRate } from './offline';
import { initialState } from './store';
import type { GameState } from './types';

function state(over: Partial<GameState> = {}): GameState {
  return { ...initialState(), ...over };
}

test('every market perk maps to a real modifier', () => {
  for (const perk of MARKET_PERKS) {
    expect(MODIFIERS[perk.modifier]).toBeTruthy();
  }
});

test('buying a perk pays crowns, records it, and activates its modifier effect', () => {
  const s = state({ crowns: 500 });
  const perk = MARKET_PERKS.find((p) => p.modifier === 'nightShiftPact')!;
  const before = offlineRate(s);
  const after = buyMarketPerk(s, perk.id);
  expect(after.crowns).toBe(500 - perk.costCrowns);
  expect(after.marketPerks).toContain(perk.id);
  expect(after.permanentBonuses).toContain(perk.modifier);
  expect(offlineRate(after)).toBeCloseTo(before + 0.05);
});

test('perks cannot be bought twice or without enough crowns', () => {
  const perk = MARKET_PERKS[0];
  const owned = state({ crowns: 1000, marketPerks: [perk.id] });
  expect(buyMarketPerk(owned, perk.id)).toBe(owned); // already owned
  const broke = state({ crowns: 0 });
  expect(buyMarketPerk(broke, perk.id)).toBe(broke); // cannot afford
});
