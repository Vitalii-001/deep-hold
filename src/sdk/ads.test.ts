import { beforeEach, expect, test } from 'vitest';
import { showRewardedAd } from './ads';
import { initialState, useGame } from '../game/store';
import { BALANCE } from '../config/balance';
import { statMult } from '../game/economy';

beforeEach(() => {
  useGame.getState().hydrate(initialState());
});

test('stub ad always rewards', async () => {
  await expect(showRewardedAd()).resolves.toBe('rewarded');
});

test('claimBlessing doubles production for 4 hours', () => {
  const now = 1_000_000;
  useGame.getState().claimBlessing(now);
  const s = useGame.getState();
  expect(s.blessingUntil).toBe(now + BALANCE.blessing.durationHours * 3600 * 1000);
  // The blessing's own contribution, not the absolute product: a fresh game
  // already carries the milestones behind its starting depth.
  const during = statMult(s, 'mining', now);
  const expired = statMult(s, 'mining', s.blessingUntil + 1);
  expect(during / expired).toBeCloseTo(BALANCE.blessing.mult);
  expect(expired).toBeLessThan(during); // it really does lapse
});

test('claimAleBarrel adds ale up to storage cap', () => {
  useGame.getState().claimAleBarrel();
  expect(useGame.getState().resources.ale).toBe(50); // 20 + 50 capped at 50 storage
});
