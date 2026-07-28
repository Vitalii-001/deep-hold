import type { Cost, GameState } from '../game/types';

// Royal Orders (Phase 3.2): parallel timed micro-goals — the "one more contract"
// retention hook. Game-time timers (§6.5): they pause offline. Expiry is
// penalty-free (§R7). Rewards are either resources (repeatable) or a permanent
// modifier (one-time — the order stops being offered once its modifier is owned).

// What an order actually asks for. Three kinds, because they behave differently
// while the player is away and that difference is the point of the model:
//
//  liveDelta    — work done DURING the order (stone mined, ale brewed). The
//                 count lives on the ActiveOrder and freezes while away.
//  liveDuration — time spent in a state during the order. Same freezing.
//  state        — a standing the hold reaches. Read from live state, so it
//                 keeps advancing offline and the player can come back to a
//                 finished one.
//
// A stockpile check is deliberately NOT expressible here. That was the old
// model: `progress: (s) => ({ current: s.resources.stone, target: 500 })` let a
// player sitting on 50k Stone close an order the instant it was drawn, which
// made the timer decorative and the board a vending machine.
export type OrderMetric =
  | 'stoneMined'
  | 'oreMined'
  | 'goldMined'
  | 'gemsMined'
  | 'aleBrewed'
  | 'ingotsSmelted'
  | 'surveysCompleted'
  | 'chunksCompleted';

export type OrderCondition = 'merry' | 'selective' | 'bulk';

export type OrderGoal =
  | { kind: 'liveDelta'; metric: OrderMetric; target: number }
  | { kind: 'liveDuration'; condition: OrderCondition; targetSec: number; resetOnBreak: boolean }
  // `personalTarget` makes the goal relative to where the hold already stands
  // when the order is drawn. A fixed target in a random pool can be passed
  // before the order is ever offered, and `drawable` then withholds it forever
  // — fatal for goldHoard, whose reward is a permanent modifier.
  | { kind: 'state'; metric: 'depth' | 'goldStock'; personalTarget: (s: GameState) => number };

export interface OrderConfig {
  id: string;
  title: string;
  minDepth: number; // not offered until the hold reaches this depth
  durationSec: number; // game-time window
  goal: OrderGoal;
  // Consumed from resources on claim. A SEPARATE axis from the goal: the goal
  // gates when a claim is possible, deliver is what it costs. Always below the
  // production target — mine 800, hand over 500 — so the order is both a task
  // and a sink without charging twice for the same work.
  deliver?: Cost;
  reward: { resources?: Cost; modifier?: string };
}

export const ORDERS: OrderConfig[] = [
  {
    id: 'wallStone',
    title: 'Mine 800 Stone for the walls',
    minDepth: 0,
    durationSec: 300,
    goal: { kind: 'liveDelta', metric: 'stoneMined', target: 800 },
    deliver: { stone: 500 },
    reward: { resources: { ale: 40 } },
  },
  {
    id: 'looseRock',
    title: 'Clear 2 loose rock chunks',
    minDepth: 10,
    durationSec: 300,
    goal: { kind: 'liveDelta', metric: 'chunksCompleted', target: 2 },
    reward: { resources: { ale: 25 } },
  },
  {
    id: 'steadyShift',
    title: 'Keep the hold merry for 2 minutes',
    minDepth: 25,
    durationSec: 420,
    goal: { kind: 'liveDuration', condition: 'merry', targetSec: 120, resetOnBreak: true },
    reward: { resources: { stone: 200 } },
  },
  {
    id: 'feastAle',
    title: 'Brew 200 Ale for a royal feast',
    minDepth: 25,
    durationSec: 420,
    goal: { kind: 'liveDelta', metric: 'aleBrewed', target: 200 },
    deliver: { ale: 120 },
    reward: { modifier: 'brewersGuild' },
  },
  {
    id: 'cellarTithe',
    title: 'Brew 200 Ale for the garrison',
    minDepth: 60,
    durationSec: 420,
    goal: { kind: 'liveDelta', metric: 'aleBrewed', target: 200 },
    deliver: { ale: 120 },
    reward: { resources: { gold: 40 } },
  },
  {
    id: 'smithsOre',
    title: 'Mine 160 Ore for the smiths',
    minDepth: 75,
    durationSec: 360,
    goal: { kind: 'liveDelta', metric: 'oreMined', target: 160 },
    deliver: { ore: 100 },
    reward: { modifier: 'ironPact' },
  },
  {
    id: 'carefulSeam',
    title: 'Work a seam carefully for 90 seconds',
    minDepth: 75,
    durationSec: 420,
    goal: { kind: 'liveDuration', condition: 'selective', targetSec: 90, resetOnBreak: false },
    reward: { resources: { ore: 40 } },
  },
  {
    id: 'armoryIngots',
    title: 'Smelt 40 Ingots for the armory',
    minDepth: 90,
    durationSec: 480,
    goal: { kind: 'liveDelta', metric: 'ingotsSmelted', target: 40 },
    deliver: { ingot: 25 },
    reward: { modifier: 'deepMineCharter' },
  },
  {
    id: 'oreTithe',
    title: 'Mine 240 Ore for the foundry',
    minDepth: 100,
    durationSec: 360,
    goal: { kind: 'liveDelta', metric: 'oreMined', target: 240 },
    deliver: { ore: 150 },
    reward: { resources: { gold: 50 } },
  },
  {
    id: 'ingotQuota',
    title: 'Smelt 65 Ingots for the quota',
    minDepth: 120,
    durationSec: 480,
    goal: { kind: 'liveDelta', metric: 'ingotsSmelted', target: 65 },
    deliver: { ingot: 40 },
    reward: { resources: { gold: 60 } },
  },
  {
    id: 'surveyPact',
    title: 'Complete a scout survey',
    minDepth: 120,
    durationSec: 600,
    goal: { kind: 'liveDelta', metric: 'surveysCompleted', target: 1 },
    reward: { modifier: 'royalFavor' },
  },
  {
    id: 'pushDeep',
    title: 'Push the dig deeper',
    minDepth: 200,
    durationSec: 600,
    // Always ahead of the hold and always a round number, so the card reads
    // like a decree rather than an arithmetic result.
    goal: { kind: 'state', metric: 'depth', personalTarget: (s) => Math.ceil((s.depth + 75) / 25) * 25 },
    reward: { resources: { gold: 80 } },
  },
  {
    id: 'goldHoard',
    title: 'Add 200 Gold to the treasury',
    minDepth: 200,
    durationSec: 540,
    goal: { kind: 'state', metric: 'goldStock', personalTarget: (s) => s.resources.gold + 200 },
    reward: { modifier: 'gildedPicks' },
  },
  {
    id: 'goldTribute',
    title: 'Mine 240 Gold for the treasury',
    minDepth: 300,
    durationSec: 540,
    goal: { kind: 'liveDelta', metric: 'goldMined', target: 240 },
    deliver: { gold: 150 },
    reward: { resources: { gem: 8 } },
  },
  {
    id: 'gemCut',
    title: 'Cut 24 Gems for the crown',
    minDepth: 450,
    durationSec: 600,
    goal: { kind: 'liveDelta', metric: 'gemsMined', target: 24 },
    deliver: { gem: 15 },
    reward: { modifier: 'ancestralWard' },
  },
  {
    id: 'gemTribute',
    title: 'Cut 32 Gems for the crown jewels',
    minDepth: 500,
    durationSec: 600,
    goal: { kind: 'liveDelta', metric: 'gemsMined', target: 32 },
    deliver: { gem: 20 },
    reward: { resources: { gold: 400 } },
  },
];

export const ORDER_MAP: Record<string, OrderConfig> = Object.fromEntries(ORDERS.map((o) => [o.id, o]));
export const MAX_ACTIVE_ORDERS = 3;

// Per completion, applied identically to the target/deliver amount and to the
// reward. Equal growth on both sides is deliberate: the player hands over one
// resource and is paid in another, so a constant ratio keeps the deal fair
// while the numbers track the hold's income.
export const ORDER_TIER_GROWTH = 1.35;

// The target an instance is created with. Tier scaling is applied here, once,
// at draw time — the result is then frozen onto the ActiveOrder so a config
// edit mid-order cannot move the goalposts under the player.
export function orderGoalTarget(goal: OrderGoal, s: GameState, factor: number): number {
  if (goal.kind === 'liveDuration') return goal.targetSec; // durations do not scale
  if (goal.kind === 'state') return goal.personalTarget(s);
  return Math.ceil(goal.target * factor);
}
