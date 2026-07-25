import { expect, test } from 'vitest';
import { offlineRate, simulateOffline } from './offline';
import { initialState } from './store';
import { BALANCE } from '../config/balance';
import { MILESTONES } from '../config/milestones';
import type { GameState } from './types';

const NOW = 2_000_000_000;

function miners(n: number): GameState {
  const s = initialState();
  s.workers.miner = n;
  s.resources.stone = 0; // start from zero so absolute-total assertions are clean
  s.resources.ale = 1e9; // effectively infinite for rate tests
  s.buildings.brewery = 1000; // huge ale storage so morale stays happy for the whole window
  return s;
}

test('offline gains at 50% of live rate', () => {
  // Past every milestone so their permanent production bonus is constant across
  // the window — otherwise depth-crossings would skew the flat 50% math.
  const s = miners(2);
  s.depth = 2000;
  s.milestonesReached = MILESTONES.map((m) => m.id);
  const bonus = MILESTONES.reduce((acc, m) => acc * m.mult, 1);
  const { state, summary } = simulateOffline(s, 3600, NOW);
  // live: 2 * 0.5 * 1.5 * bonus /s; offline x0.5 over 3600s. Mining credits
  // resources directly now, so `gained` is the whole yield — conservation is exact.
  const expected = 2 * 0.5 * 1.5 * bonus * 0.5 * 3600;
  expect(summary.gained.stone).toBeCloseTo(expected, 0);
  expect(state.resources.stone).toBeCloseTo(expected, 0);
  expect(summary.elapsedSec).toBe(3600);
  expect(summary.metersDug).toBeGreaterThan(0);
  expect(state.records.bestOfflineYield.stone).toBe(summary.gained.stone);
});

test('offline time is capped at 12 hours', () => {
  const { summary } = simulateOffline(miners(2), 100 * 3600, NOW);
  expect(summary.elapsedSec).toBe(12 * 3600);
});

test('ale runs out offline and slows the second phase', () => {
  const s = initialState();
  s.workers.miner = 2;
  s.resources.ale = 1; // tiny
  const { summary } = simulateOffline(s, 3600, NOW);
  const { summary: rich } = simulateOffline(miners(2), 3600, NOW);
  expect(summary.gained.stone).toBeLessThan(rich.gained.stone);
  expect(summary.gained.stone).toBeGreaterThan(0);
});

test('offline does not advance the playedSec game-time clock', () => {
  const s = miners(2);
  s.playedSec = 500;
  const { state } = simulateOffline(s, 3600, NOW);
  expect(state.playedSec).toBe(500);
});

test('mining method keeps working offline but cave-ins never fire', () => {
  const s = miners(2);
  s.miningMethod = 'bulk';
  const { state } = simulateOffline(s, 12 * 3600, NOW);
  expect(state.miningMethod).toBe('bulk');
  expect(state.caveInUntil).toBe(0);
});

test('royal order timers pause offline', () => {
  const s = miners(2);
  s.activeOrders = [{ templateId: 'wallStone', remainingSec: 120, tier: 0 }];
  const { state, summary } = simulateOffline(s, 3600, NOW);
  expect(state.activeOrders).toEqual([{ templateId: 'wallStone', remainingSec: 120, tier: 0 }]);
  expect(summary.ordersPaused).toBe(1);
  expect(summary.events.some((e) => e.includes('Royal Orders'))).toBe(true);
});

test('return timers mature by wall-clock while offline', () => {
  const s = miners(2);
  s.expeditions = [{ templateId: 'stoutBatch', remainingSec: 1800 }];
  const { state, summary } = simulateOffline(s, 1800, NOW);
  expect(state.expeditions[0].remainingSec).toBe(0);
  expect(summary.expeditionsReady).toEqual(['stoutBatch']);
  expect(summary.events.some((e) => e.includes('Stout Maturation'))).toBe(true);
});

test('offline summary reports awards earned while away', () => {
  const { state, summary } = simulateOffline(miners(2), 3600, NOW);
  expect(state.newAwards).toContainEqual({ type: 'record', id: 'bestOfflineYield' });
  expect(summary.awards).toContainEqual({ type: 'record', id: 'bestOfflineYield' });
});

test('offlineRate: base alone, additive per bonus, exactly at the ceiling when full', () => {
  const bare = initialState();
  expect(offlineRate(bare)).toBe(BALANCE.offline.baseRate);

  expect(offlineRate({ ...bare, upgrades: ['nightShift'] })).toBeCloseTo(0.65);
  expect(
    offlineRate({ ...bare, upgrades: ['nightShift'], permanentBonuses: ['nightShiftPact'] }),
  ).toBeCloseTo(0.7);

  const full = {
    ...bare,
    upgrades: ['nightShift', 'ancestralOverseers'],
    permanentBonuses: ['nightShiftPact', 'mastersLedger'],
  };
  expect(offlineRate(full)).toBeCloseTo(BALANCE.offline.maxRate);
});

test('offlineRate ignores ids that carry no offline bonus', () => {
  const s = { ...initialState(), upgrades: ['sharpPicks'], permanentBonuses: ['royalFavor'] };
  expect(offlineRate(s)).toBe(BALANCE.offline.baseRate);
});

test('a full set of offline bonuses at most doubles the bare yield', () => {
  // Same fixture shape as the 50%-rate test: past every milestone and deep in
  // the last layer, so the faster run cannot cross a new milestone or a layer
  // boundary and skew the comparison.
  const fixture = () => {
    const s = miners(2);
    s.depth = 2000;
    s.milestonesReached = MILESTONES.map((m) => m.id);
    return s;
  };
  const bare = simulateOffline(fixture(), 3600, NOW).summary.gained.stone;
  const full = simulateOffline(
    {
      ...fixture(),
      upgrades: ['nightShift', 'ancestralOverseers'],
      permanentBonuses: ['nightShiftPact', 'mastersLedger'],
    },
    3600,
    NOW,
  ).summary.gained.stone;
  expect(full).toBeGreaterThan(bare);
  expect(full).toBeLessThanOrEqual(bare * 2 + 1e-6);
});

test('the summary reports the rate the run actually used', () => {
  const bare = simulateOffline(miners(2), 3600, NOW).summary;
  expect(bare.rate).toBe(BALANCE.offline.baseRate);

  const kitted = simulateOffline(
    { ...miners(2), upgrades: ['nightShift'], permanentBonuses: ['mastersLedger'] },
    3600,
    NOW,
  ).summary;
  expect(kitted.rate).toBeCloseTo(0.75);
});
