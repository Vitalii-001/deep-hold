import type { ResourceId } from '../game/types';

// Trading Post (2026-07-29). A contract is a round trip, not an exchange rate:
// the player hands goods over, the caravan is away for a while, and Crowns come
// back.
//
// Sizes are generated from the hold's CURRENT production rate, never from
// depth. The old model priced a unit as base * (1 + depthMult * depth): price
// grew linearly with depth while production grew exponentially, so at 75 m one
// 800-Stone pile nearly bought a perk and by 700 m the same perk was pocket
// change. No amount of tuning fixes that shape. Sizing by rate means a Bulk
// Contract is about five minutes of work at every depth, so the reward can stay
// in a fixed hand-tuned band — it is paid for a fixed amount of the player's
// time.

export type TradeKind = 'bulk' | 'guild' | 'special';

export interface TradeTemplate {
  id: string;
  kind: TradeKind;
  title: string;
  minDepth: number; // not offered until the hold reaches this depth
  // Resources asked for, each as SECONDS OF PRODUCTION at the current rate.
  // { stone: 300 } means "five minutes of the stone you are currently mining".
  demandSec: Partial<Record<ResourceId, number>>;
  travelSec: number;
  rewardCrowns: [number, number]; // inclusive band, rolled once at generation
}

export const TRADE_TEMPLATES: TradeTemplate[] = [
  {
    id: 'masonsGuild',
    kind: 'bulk',
    title: "Masons' Guild",
    minDepth: 75,
    demandSec: { stone: 300 },
    travelSec: 270,
    rewardCrowns: [8, 10],
  },
  {
    id: 'roadWorks',
    kind: 'bulk',
    title: 'Road Works',
    minDepth: 75,
    demandSec: { stone: 360 },
    travelSec: 300,
    rewardCrowns: [9, 11],
  },
  {
    id: 'ironmongers',
    kind: 'guild',
    title: "Ironmongers' Contract",
    minDepth: 75,
    demandSec: { ore: 480 },
    travelSec: 420,
    rewardCrowns: [12, 16],
  },
  {
    id: 'forgeContract',
    kind: 'special',
    title: 'Forge Contract',
    minDepth: 90,
    demandSec: { ingot: 600 },
    travelSec: 600,
    rewardCrowns: [18, 25],
  },
  {
    id: 'brewersExchange',
    kind: 'special',
    title: "Brewers' Exchange",
    minDepth: 100,
    demandSec: { ale: 540, stone: 240 },
    travelSec: 660,
    rewardCrowns: [20, 26],
  },
  {
    id: 'royalMint',
    kind: 'guild',
    title: 'Royal Mint',
    minDepth: 200,
    demandSec: { gold: 480 },
    travelSec: 480,
    rewardCrowns: [16, 22],
  },
  {
    id: 'jewellersCommission',
    kind: 'special',
    title: "Jeweller's Commission",
    minDepth: 450,
    demandSec: { gem: 600 },
    travelSec: 720,
    rewardCrowns: [24, 30],
  },
];

export const TRADE_TEMPLATE_MAP: Record<string, TradeTemplate> = Object.fromEntries(
  TRADE_TEMPLATES.map((t) => [t.id, t]),
);

export const TRADE = {
  offerSlots: 3,
  // A contract may never ask for less than this, however slow the hold is.
  // rate * seconds on a stalled or striking hold would otherwise produce
  // "deliver 2 Stone", which reads as a bug rather than as a contract.
  minDemand: 25,
  // Ale, ingots, gold and gems are produced far slower than stone, so a shared
  // floor would still leave them a trickle. These are per resource.
  minDemandByResource: { ale: 40, ingot: 8, gold: 15, gem: 4 } as Partial<Record<ResourceId, number>>,
} as const;

// Ship Surplus: the same caravan, a shorter trip, a worse rate. Deliberately
// unattractive next to a named contract — it is the pressure valve for a
// stockpile that has outgrown its uses, not the main way to earn Crowns.
export const SURPLUS = {
  travelSec: 120,
  // How much the wagon takes, in SECONDS OF PRODUCTION rather than units.
  //
  // A fixed unit capacity is the same trap as a fixed unit price, one step
  // removed: at 40 miners a 1000-stone hold is barely 30 seconds of output, the
  // payout collapses onto the 1-Crown floor, and that floor then makes surplus
  // look generous per unit again. Sizing the wagon in production-seconds keeps
  // a shipment a meaningful slice at every scale — and keeps surplus a fixed
  // fraction of contract value forever, which is the property that matters.
  cargoSec: 180,
  cargoMinUnits: 1000, // a floor for slow holds, so an early hoard still ships
  // Only stone and ore ship in bulk; gold and gems never do, so the player
  // cannot liquidate the resources that gate late goals with one button.
  shippable: ['stone', 'ore'] as ResourceId[],
  // Paid per SECOND OF PRODUCTION the cargo represents, NOT per unit.
  //
  // A flat per-unit rate is the exact mistake the old exchange made, and it
  // reappeared here on the first attempt: a contract's demand grows with the
  // hold's output while its reward band stays fixed, so contract value per unit
  // falls as the hold grows — and a fixed surplus rate quietly overtakes it.
  // The first draft paid 0.007/stone against a contract worth 0.0038/stone,
  // making the pressure valve the better deal.
  //
  // Pricing both sides in seconds of production keeps the ratio fixed forever:
  // a Bulk contract pays ~9 Crowns for 300 s of mining, so ~0.03 Crowns per
  // production-second, and surplus pays a deliberate fraction of that.
  crownsPerProductionSec: 0.03,
  penalty: 0.55,
} as const;
