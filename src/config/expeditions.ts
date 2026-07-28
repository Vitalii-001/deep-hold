import type { Cost, GameState } from '../game/types';
import { nextLayer } from './layers';

// Return timers (Phase 3.4): unlike Royal Orders, these are meant to mature
// while the player is away. They are deliberately small and config-driven so
// future ad slots / free alternatives can reuse the same actions.
export interface ExpeditionConfig {
  id: string;
  title: string;
  description: string;
  durationSec: number;
  unlock: (s: GameState) => boolean;
  canStart?: (s: GameState) => boolean;
  cost?: Cost;
  rewardAle?: number; // ale granted on claim, capped by storage
  rewardLabel: string;
  freeRushSec: number;
  freeRushCost: Cost;
  adRushSec: number;
  oncePerGame?: boolean; // teaching timers that must not come back after claiming
}

export const EXPEDITIONS: ExpeditionConfig[] = [
  {
    // The teaching timer. Everything else here matures in 30-60 minutes, which
    // is longer than a first session — so a new player never sees a return
    // timer pay out and never learns that leaving is part of the loop. This one
    // is short enough to land inside the first sitting.
    //
    // It unlocks on the first Mine Shaft rather than on the Brewery: the
    // Brewery needs 150 stone and 25 m, several minutes away, which would put
    // this back outside the window it exists to cover.
    //
    // Free, because it is a lesson rather than a trade. Six minutes is fixed,
    // not rolled: a tutorial beat the player is meant to learn from should be
    // the same every time.
    id: 'firstBatch',
    title: 'First Stout Batch',
    description:
      'Set the first cask to work. Leave it be — in six minutes the cellar will thank you. This is how every return timer works: start it, go do something else, come back richer.',
    durationSec: 6 * 60,
    unlock: (s) => s.buildings.mineShaft >= 1,
    rewardAle: 40,
    rewardLabel: '+40 Ale, capped by storage',
    freeRushSec: 90,
    freeRushCost: { stone: 15 },
    adRushSec: 120,
    oncePerGame: true,
  },
  {
    id: 'stoutBatch',
    title: 'Stout Maturation',
    description: 'Set aside a few casks. In 30 minutes they return as a stronger cellar reserve.',
    durationSec: 30 * 60,
    unlock: (s) => s.buildings.brewery >= 1,
    cost: { ale: 20 },
    rewardAle: 80,
    rewardLabel: '+80 Ale, capped by storage',
    freeRushSec: 5 * 60,
    freeRushCost: { stone: 120 },
    adRushSec: 15 * 60,
  },
  {
    id: 'scoutReport',
    title: 'Scout Expedition',
    description: 'Send scouts ahead. The report completes a survey for the next layer.',
    durationSec: 60 * 60,
    unlock: (s) => s.workers.scout >= 1,
    canStart: (s) => nextLayer(s.depth) !== null,
    rewardLabel: 'Survey report for the next layer',
    freeRushSec: 10 * 60,
    freeRushCost: { stone: 250, ale: 15 },
    adRushSec: 20 * 60,
  },
];

export const EXPEDITION_MAP: Record<string, ExpeditionConfig> = Object.fromEntries(
  EXPEDITIONS.map((e) => [e.id, e]),
);
