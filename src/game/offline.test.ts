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
  s.activeOrders = [{ templateId: 'wallStone', remainingSec: 120, tier: 0, target: 800, progress: 0 }];
  const { state, summary } = simulateOffline(s, 3600, NOW);
  expect(state.activeOrders).toEqual([
    { templateId: 'wallStone', remainingSec: 120, tier: 0, target: 800, progress: 0 },
  ]);
  expect(summary.ordersPaused).toBe(1);
  expect(summary.events.some((e) => e.includes('Royal Orders'))).toBe(true);
});

test('an action order is frozen across an absence: same progress, same timer', () => {
  // The player left at 70/200 with 3:42 on the clock and must find exactly that
  // on return. Freezing is not implemented anywhere — it falls out of
  // simulateOffline restoring activeOrders after the simulation, which is why
  // progress lives on the order rather than as a diff against a record. This
  // test exists to make that structural dependency impossible to break quietly.
  const s = miners(4);
  s.workers.brewer = 2;
  s.activeOrders = [{ templateId: 'feastAle', remainingSec: 222, tier: 0, target: 200, progress: 70 }];

  const { state } = simulateOffline(s, 6 * 3600, NOW);

  const order = state.activeOrders.find((o) => o.templateId === 'feastAle')!;
  expect(order.progress).toBe(70); // six hours of brewing count for nothing here
  expect(order.remainingSec).toBe(222); // and the window did not burn down
  // ...while the ale itself was very much brewed.
  expect(state.records.totalAleBrewed).toBeGreaterThan(s.records.totalAleBrewed);
});

test('a state order may finish while the player is away', () => {
  // The other half of the split, and the reason it exists: the player comes
  // back to one big thing already done plus live work still to do.
  const s = miners(8);
  s.depth = 100;
  s.activeOrders = [{ templateId: 'pushDeep', remainingSec: 600, tier: 0, target: 105, progress: 0 }];

  const { state } = simulateOffline(s, 6 * 3600, NOW);

  expect(state.depth).toBeGreaterThan(105); // depth is read live, so the goal is met
  expect(state.activeOrders[0].remainingSec).toBe(600); // the timer still paused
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

test('the caravan comes home while the player is away; orders do not move', () => {
  // The contrast is the point: one absence advances the caravan and freezes the
  // order, because a caravan is time already bought and an order is work owed.
  const s = miners(2);
  s.buildings = { ...s.buildings, tradingPost: 1 };
  s.caravan = {
    kind: 'contract',
    templateId: 'masonsGuild',
    offerId: 'masonsGuild-1',
    label: "Masons' Guild",
    cargo: { stone: 600 },
    rewardCrowns: 9,
    remainingSec: 270,
  };
  s.activeOrders = [
    { templateId: 'wallStone', remainingSec: 120, tier: 0, target: 800, progress: 40 },
  ];

  const { state } = simulateOffline(s, 3600, NOW);

  expect(state.caravan?.remainingSec).toBe(0); // arrived
  expect(state.caravan?.rewardCrowns).toBe(9); // still waiting to be collected
  expect(state.activeOrders[0].progress).toBe(40); // frozen
  expect(state.activeOrders[0].remainingSec).toBe(120);
});

test('a short absence advances the caravan by the full wall clock, not half', () => {
  // Offline production runs at offlineRate, but the road does not care how hard
  // the dwarves were working — the trip takes the time it takes.
  const s = miners(2);
  s.buildings = { ...s.buildings, tradingPost: 1 };
  s.caravan = {
    kind: 'surplus', label: 'Surplus Shipment',
    cargo: { stone: 1000 }, rewardCrowns: 3, remainingSec: 120,
  };
  const { state } = simulateOffline(s, 60, NOW);
  expect(state.caravan?.remainingSec).toBeCloseTo(60, 1);
});
