import { expect, test } from 'vitest';
import { claimDaily, dailyStatus } from './daily';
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
