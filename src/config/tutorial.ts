import type { GameState } from '../game/types';
import { brewerCoverage, canAfford, isStriking, workerCost } from '../game/economy';
import { WORKERS } from './workers';
import { BUILDINGS } from './buildings';

export type HintTab = 'workers' | 'buildings' | 'upgrades';
export const BREWERY_STONE_HINT_TARGET = 'brewery-stone-chunk';

export interface TutorialStepConfig {
  id: string;
  text: string;
  target: string; // data-hint value of the element the arrow points at
  tab?: HintTab; // if the target lives in a side-panel tab, name it here
  detail?: (s: GameState) => string | null; // optional context shown under the main hint text
  requiresShown?: boolean; // doneWhen is only checked while this step is the shown one
  showWhen: (s: GameState) => boolean;
  doneWhen: (s: GameState) => boolean;
}

// Rounded down to the nearest five so the hint reads as a rule of thumb rather
// than a promise. Derived, never a literal: the real figure moves with depth,
// recipe and mining method, and the line this replaced claimed "~30 dwarves",
// about three times the truth.
function brewerCoverageHint(s: GameState): number {
  return Math.max(5, Math.floor(brewerCoverage(s) / 5) * 5);
}

const MINER_COST = WORKERS.miner.baseCost.stone ?? 0; // 15
const SHAFT_COST = BUILDINGS.mineShaft.baseCost.stone ?? 0; // 50
const BREWERY_DEPTH = BUILDINGS.brewery.unlockDepth; // 25

export const TUTORIAL_STEPS: TutorialStepConfig[] = [
  {
    id: 'hireMiner',
    text: 'Hire a miner — he digs and gathers while you rest.',
    target: 'worker-miner',
    tab: 'workers',
    showWhen: (s) => s.workers.miner === 0 && s.resources.stone >= MINER_COST,
    doneWhen: (s) => s.workers.miner >= 1,
  },
  {
    // Early bridge: click the Mine button to top up stone for the first Shaft.
    id: 'mineStone',
    text: `Grab a pick, my King — help gather ${SHAFT_COST} Stone for your first Mine Shaft.`,
    target: 'mine-btn',
    showWhen: (s) => s.workers.miner >= 1 && s.buildings.mineShaft === 0 && s.resources.stone < SHAFT_COST,
    doneWhen: (s) => s.resources.stone >= SHAFT_COST,
  },
  {
    id: 'buildShaft',
    text: 'Build a Mine Shaft and reveal +3 miner slots.',
    target: 'building-mineShaft',
    tab: 'buildings',
    showWhen: (s) => s.buildings.mineShaft === 0 && s.workers.miner >= 1 && s.resources.stone >= SHAFT_COST,
    doneWhen: (s) => s.buildings.mineShaft >= 1,
  },
  {
    // Payoff of the Shaft: fill its new bunks so the dwarves reach 30 m faster.
    id: 'hireMoreMiners',
    text: 'The Shaft opened new bunks — hire more miners to dig down to 30 m.',
    target: 'worker-miner',
    tab: 'workers',
    showWhen: (s) => s.buildings.mineShaft >= 1 && s.workers.miner < 2 && s.depth < 30,
    doneWhen: (s) => s.workers.miner >= 2 || s.depth >= 30,
  },
  {
    id: 'breweryStoneChunk',
    text: 'Help your worker dwarves gather extra stone, my King. It will get the first Brewery built faster.',
    target: BREWERY_STONE_HINT_TARGET,
    showWhen: (s) => s.workers.miner >= 2 && s.buildings.brewery === 0 && s.depth < BREWERY_DEPTH,
    doneWhen: (s) => s.buildings.brewery >= 1 || s.depth >= BREWERY_DEPTH,
  },
  {
    id: 'buildBrewery',
    text: "The ale won't last forever — build a Brewery!",
    target: 'building-brewery',
    tab: 'buildings',
    showWhen: (s) => s.buildings.brewery === 0 && s.depth >= BREWERY_DEPTH,
    doneWhen: (s) => s.buildings.brewery >= 1,
  },
  {
    id: 'hireBrewer',
    text: 'Hire a brewer — one keeps the cellar ahead of a small crew.',
    target: 'worker-brewer',
    tab: 'workers',
    detail: (s) => {
      const cost = workerCost(s, 'brewer');
      // Affordability keeps priority: a player who cannot buy the brewer needs
      // the shortfall, not the ratio.
      if (!canAfford(s.resources, cost)) {
        const missingStone = Math.max(0, Math.ceil((cost.stone ?? 0) - s.resources.stone));
        return missingStone > 0
          ? `Need ${missingStone} more stone. Mine more stone, then hire the Brewer.`
          : 'Gather the missing resources, then hire the Brewer.';
      }
      return `One brewer keeps about ${brewerCoverageHint(s)} dwarves in ale.`;
    },
    showWhen: (s) => s.buildings.brewery >= 1 && s.workers.brewer === 0,
    doneWhen: (s) => s.workers.brewer >= 1,
  },
  {
    id: 'strikeExplain',
    text: 'No ale = STRIKE: work slows to 40%. Keep the ale flowing!',
    target: 'ale-status',
    requiresShown: true,
    showWhen: (s) => isStriking(s),
    doneWhen: (s) => !isStriking(s),
  },
];
