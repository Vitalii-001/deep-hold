import type { GameState } from './types';
import { BALANCE } from '../config/balance';

// Daily Crown Grant (NEW_FEATURES.md §4). Wall-clock retention reward paid in Crowns.
// Pure — the store wraps claimDaily; the UI reads dailyStatus.

export interface DailyStatus {
  claimable: boolean;
  streak: number; // the current streak (before any new claim)
  reward: number; // Crowns the next claim would grant
  nextClaimInMs: number; // 0 when claimable, else ms until it is
}

function rewardForStreak(streak: number): number {
  const cfg = BALANCE.daily;
  return cfg.baseCrowns + cfg.perStreakCrowns * Math.min(streak, cfg.streakCap);
}

// The streak the next claim would land on: +1 while claimed within the grace
// window, reset to 1 on the first ever claim or after a long miss.
function nextStreak(s: GameState, now: number): number {
  if (s.lastDailyClaimMs === 0) return 1;
  const withinGrace = now - s.lastDailyClaimMs <= BALANCE.daily.streakGraceHours * 3_600_000;
  return withinGrace ? s.dailyStreak + 1 : 1;
}

export function dailyStatus(s: GameState, now: number): DailyStatus {
  const cooldownMs = BALANCE.daily.cooldownHours * 3_600_000;
  const elapsed = now - s.lastDailyClaimMs;
  const claimable = s.lastDailyClaimMs === 0 || elapsed >= cooldownMs;
  return {
    claimable,
    streak: s.dailyStreak,
    reward: rewardForStreak(nextStreak(s, now)),
    nextClaimInMs: claimable ? 0 : cooldownMs - elapsed,
  };
}

// Whether to NUDGE the player about the grant — a separate question from
// whether it is claimable, which is what dailyStatus answers.
//
// A fresh game has lastDailyClaimMs === 0, so the grant is claimable from the
// first frame. Badging it there costs more than it gives: it pulses for
// attention at the exact moment the player must learn "hire a miner", and it
// pays Crowns, which have nowhere to go until the Trading Post at 75 m — a good
// fifteen minutes away. Two attention magnets, one of them for a currency the
// player cannot spend.
//
// So the nudge waits for the first calm stretch: Shaft built, second miner
// hired, dwarves digging toward 25 m. The tutorial's opening arc is done and
// the 25 m pile-up has not started. Nothing is withheld — the grant stays
// claimable throughout, and a player who opens the King's Hall early will find
// it. Only the badge waits.
//
// Returning players are unaffected: their hold is long past both conditions,
// so the badge shows immediately as it always did.
export function dailyNudgeReady(s: GameState, now: number): boolean {
  if (!dailyStatus(s, now).claimable) return false;
  return s.buildings.mineShaft >= 1 && s.workers.miner >= 2;
}

export function claimDaily(s: GameState, now: number): GameState {
  if (!dailyStatus(s, now).claimable) return s;
  const streak = nextStreak(s, now);
  return {
    ...s,
    crowns: s.crowns + rewardForStreak(streak),
    dailyStreak: streak,
    lastDailyClaimMs: now,
  };
}
