import { expect, test } from 'vitest';
import { claimDaily, dailyNudgeReady, dailyStatus } from './daily';
import { initialState } from './store';
import { BALANCE } from '../config/balance';
import type { GameState } from './types';

const cfg = BALANCE.daily;
const HOUR = 3_600_000;
const NOW = 1_000_000_000_000;

function state(over: Partial<GameState> = {}): GameState {
  return { ...initialState(), ...over };
}

test('a fresh game can claim immediately and starts a streak of 1', () => {
  const s = state();
  expect(dailyStatus(s, NOW).claimable).toBe(true);
  const after = claimDaily(s, NOW);
  expect(after.dailyStreak).toBe(1);
  expect(after.lastDailyClaimMs).toBe(NOW);
  expect(after.crowns).toBe(cfg.baseCrowns + cfg.perStreakCrowns * 1);
});

test('cannot claim again before the cooldown', () => {
  const claimed = claimDaily(state(), NOW);
  expect(dailyStatus(claimed, NOW + 5 * HOUR).claimable).toBe(false);
  expect(claimDaily(claimed, NOW + 5 * HOUR)).toBe(claimed); // unchanged
});

test('claiming within the grace window grows the streak', () => {
  let s = claimDaily(state(), NOW);
  s = claimDaily(s, NOW + cfg.cooldownHours * HOUR); // just past cooldown, inside grace
  expect(s.dailyStreak).toBe(2);
  s = claimDaily(s, NOW + 2 * cfg.cooldownHours * HOUR);
  expect(s.dailyStreak).toBe(3);
});

test('missing the grace window resets the streak to 1', () => {
  const s = claimDaily(state({ dailyStreak: 4, lastDailyClaimMs: NOW }), NOW + (cfg.streakGraceHours + 1) * HOUR);
  expect(s.dailyStreak).toBe(1);
});

test('reward grows with the streak but is capped', () => {
  const capped = state({ dailyStreak: cfg.streakCap + 5, lastDailyClaimMs: NOW });
  const reward = dailyStatus(capped, NOW + cfg.cooldownHours * HOUR).reward;
  expect(reward).toBe(cfg.baseCrowns + cfg.perStreakCrowns * cfg.streakCap);
});

test('nextClaimInMs counts down and hits zero at the cooldown', () => {
  const claimed = claimDaily(state(), NOW);
  expect(dailyStatus(claimed, NOW + 1 * HOUR).nextClaimInMs).toBe((cfg.cooldownHours - 1) * HOUR);
  expect(dailyStatus(claimed, NOW + cfg.cooldownHours * HOUR).nextClaimInMs).toBe(0);
});

test('the daily badge waits out the tutorial opening, but the grant never does', () => {
  const fresh = initialState();
  // Claimable from the first frame — nothing is withheld from the player.
  expect(dailyStatus(fresh, NOW).claimable).toBe(true);
  // ...but not badged: this is the "hire a miner" moment, and Crowns have
  // nowhere to go until the Trading Post at 75 m.
  expect(dailyNudgeReady(fresh, NOW)).toBe(false);

  // Shaft alone is not enough — the post-Shaft beat is its own crowded moment.
  const shaft = { ...fresh, buildings: { ...fresh.buildings, mineShaft: 1 } };
  expect(dailyNudgeReady(shaft, NOW)).toBe(false);

  // Second miner hired: the calm stretch toward 25 m begins.
  const calm = { ...shaft, workers: { ...shaft.workers, miner: 2 } };
  expect(dailyNudgeReady(calm, NOW)).toBe(true);
});

test('a returning player is badged immediately', () => {
  const established = {
    ...initialState(),
    depth: 300,
    buildings: { ...initialState().buildings, mineShaft: 4 },
    workers: { ...initialState().workers, miner: 8 },
  };
  expect(dailyNudgeReady(established, NOW)).toBe(true);
});

test('a claimed grant is not badged until the cooldown lapses', () => {
  const s = {
    ...initialState(),
    buildings: { ...initialState().buildings, mineShaft: 1 },
    workers: { ...initialState().workers, miner: 2 },
  };
  const claimed = claimDaily(s, NOW);
  expect(dailyNudgeReady(claimed, NOW)).toBe(false);
  expect(dailyNudgeReady(claimed, NOW + 21 * 3_600_000)).toBe(true);
});
