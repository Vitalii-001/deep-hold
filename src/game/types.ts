import type { BrewModeId } from '../config/brewModes';
import type { MiningMethodId } from '../config/miningMethods';
import type { SurveyBonusId } from '../config/survey';

export type ResourceId = 'stone' | 'ore' | 'ingot' | 'gold' | 'gem' | 'ale';
export type WorkerId = 'miner' | 'smith' | 'brewer' | 'scout';
export type BuildingId = 'mineShaft' | 'smelter' | 'forge' | 'brewery' | 'greatHall' | 'temple' | 'tradingPost';
export type StatId = 'mining' | 'smelt' | 'brew' | 'aleThrift' | 'dig';

export type Cost = Partial<Record<ResourceId, number>>;

export type AwardType = 'trophy' | 'artifact' | 'record' | 'find';

export interface NewAward {
  type: AwardType;
  id: string;
}

export interface GameRecords {
  totalAleBrewed: number;
  totalAleConsumed: number;
  longestMerryShiftSec: number;
  currentMerryShiftSec: number;
  totalStoneMined: number;
  totalOreMined: number;
  totalGemsMined: number;
  chunksCompleted: number;
  totalGoldMined: number;
  totalIngotsSmelted: number;
  caveInsSurvived: number;
  bestOfflineYield: Partial<Record<ResourceId, number>>;
  feastsHeld: number;
  strikesRecovered: number;
  selectiveSec: number;
  bulkSec: number;
  surveysCompleted: number;
  totalFindsCollected: number;
}

export interface ActiveOrder {
  templateId: string;
  remainingSec: number; // game-time
  tier: number; // completions of this template when drawn; frozen for this instance
  // Frozen at draw time. State goals compute a personal target from the hold's
  // standing, so this cannot be re-derived from config after the fact.
  target: number;
  // Work done since the order was drawn. Stored here rather than as a baseline
  // diffed against a cumulative record so it survives a session boundary:
  // 70/100 before closing the game is still 70/100 on return. It is also what
  // makes offline freezing free — offline.ts restores activeOrders wholesale,
  // so a counter living in here cannot advance while the player is away.
  // Unused by state goals, which read live state instead.
  progress: number;
}

// A trade offer on the board. `demand` and `rewardCrowns` are resolved once,
// when the offer is generated, and never move afterwards — a later upgrade
// makes the contract easier, which is intended rather than a leak to patch.
export interface TradeOffer {
  id: string; // unique per generated offer, so a redraw cannot collide
  templateId: string;
  demand: Cost;
  rewardCrowns: number;
  travelSec: number;
}

// The single caravan; null when it is at the post. Contract runs and surplus
// runs share it, so sending one is always a choice about what it should carry.
//
// Unlike a Royal Order this keeps counting down while the player is away: the
// goods are already gone and only time is left to spend. offline.ts restores
// activeOrders after its simulation for exactly the opposite reason.
export interface Caravan {
  kind: 'contract' | 'surplus';
  templateId?: string; // contract runs only — collect redraws that slot
  offerId?: string;
  label: string; // frozen at send time so the card still reads right on return
  cargo: Cost;
  rewardCrowns: number;
  remainingSec: number;
}

export interface Expedition {
  templateId: string;
  remainingSec: number; // return timer; progresses live and while offline
  targetLayerId?: string; // scout reports lock onto the layer that was selected at start
}

export interface GameState {
  resources: Record<ResourceId, number>;
  workers: Record<WorkerId, number>;
  buildings: Record<BuildingId, number>; // levels
  upgrades: string[]; // purchased upgrade ids
  depth: number; // meters
  rubbleProgress: number; // seconds of clearing done on the starting rubble (0..BALANCE.dig.rubbleClearSec); descent is blocked until full
  milestonesReached: string[];
  miningMethod: MiningMethodId; // balanced/selective/bulk (Phase 2 — absorbed the old digMode)
  surveyProgress: Record<string, number>; // layerId -> 0..100 scout survey progress
  surveyBonuses: Partial<Record<string, SurveyBonusId>>; // layerId -> rolled permanent bonus
  caveInUntil: number; // epoch ms; production stunned while > now
  blessingUntil: number; // epoch ms; x2 production while > now
  muted: boolean;
  playedSec: number; // game-time clock: accumulates only while simulating live play (offline excluded)
  brewMode: BrewModeId; // active ale recipe (Phase 1)
  feastUntilSec: number; // playedSec until which the feast bonus lasts
  feastCooldownUntilSec: number; // playedSec when the next feast becomes available
  tutorialDone: string[]; // completed tutorial step ids
  onboarding: { introSeen: boolean }; // first-run intro state
  charterGoalsDone: string[]; // completed Royal Charter goal ids (rewards already granted)
  discoveriesSeen: string[]; // resolved discovery ids (choice made)
  discoveryChoices: Record<string, string>; // discovery id -> chosen option id
  pendingDiscoveryId: string | null; // discovery awaiting a player choice
  permanentBonuses: string[]; // owned modifier ids (orders/discoveries/artifacts)
  activeOrders: ActiveOrder[]; // Royal Orders currently on the board (Phase 3)
  ordersCompleted: string[]; // capped history of completed Royal Orders
  orderTiers: Record<string, number>; // completions per order template id — drives target/reward scaling
  expeditions: Expedition[]; // scout expeditions / fermenting batches (Phase 3 return timers)
  expeditionsCompleted: string[]; // template ids of one-off timers already claimed, so they never return
  trophiesEarned: string[]; // King's Hall trophies earned after Phase 4 migration
  artifactsFound: string[]; // discovered artifacts available for display
  displayedArtifacts: string[]; // max 3, only these grant bonuses
  findsCollected: string[]; // collectible finds dug up (Collection tab; full layer set = bonus)
  tradeOffers: TradeOffer[]; // Trading Post board; offers do not expire, only the collected slot redraws
  caravan: Caravan | null; // the one caravan — contract runs and surplus runs share it
  crowns: number; // Trading Post currency (§3) — earned by selling surplus, never a ResourceId
  marketPerks: string[]; // purchased Market perk ids (§3); their modifier effect also lands in permanentBonuses
  lastDailyClaimMs: number; // wall-clock ms of the last Daily Crown Grant claim (§4); 0 = never
  dailyStreak: number; // consecutive Daily Crown Grant claims (§4)
  newAwards: NewAward[]; // capped unread award badges for King's Hall
  records: GameRecords; // accumulated counters for Hall records and award conditions
}
