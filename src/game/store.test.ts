import { beforeEach, expect, test } from 'vitest';
import { initialState, useGame } from './store';
import { BALANCE } from '../config/balance';

beforeEach(() => {
  useGame.getState().hydrate(initialState());
});

function cheat(resources: Partial<Record<string, number>>) {
  const s = useGame.getState();
  s.hydrate({ ...initialState(), resources: { ...initialState().resources, ...resources } as never });
}

test('initial state matches config', () => {
  const s = useGame.getState();
  expect(s.resources.stone).toBe(15); // just enough to hire the first miner
  expect(s.resources.ale).toBe(20);
  expect(s.depth).toBe(BALANCE.dig.startDepthM);
  expect(s.workers.miner).toBe(0);
});

test('hireWorker refuses when unaffordable, works when affordable', () => {
  cheat({ stone: 0 });
  useGame.getState().hireWorker('miner');
  expect(useGame.getState().workers.miner).toBe(0);
  cheat({ stone: 100 });
  useGame.getState().hireWorker('miner');
  expect(useGame.getState().workers.miner).toBe(1);
  expect(useGame.getState().resources.stone).toBe(85); // 100 - 15
});

test('hireWorker enforces cap (2 miners with no mine shaft)', () => {
  cheat({ stone: 1_000_000 });
  for (let i = 0; i < 10; i++) useGame.getState().hireWorker('miner');
  expect(useGame.getState().workers.miner).toBe(2);
});

test('buildBuilding enforces unlock depth', () => {
  cheat({ stone: 1_000_000 });
  useGame.getState().buildBuilding('brewery'); // unlocks at 25 m
  expect(useGame.getState().buildings.brewery).toBe(0);
  useGame.getState().hydrate({ ...useGame.getState(), depth: 25 });
  useGame.getState().buildBuilding('brewery');
  expect(useGame.getState().buildings.brewery).toBe(1);
});

test('buyUpgrade enforces required building and no double-buy', () => {
  const rich = { ...initialState(), depth: 500, resources: { stone: 1e9, ore: 0, ingot: 1e9, gold: 1e9, gem: 1e9, ale: 0 } };
  useGame.getState().hydrate(rich);
  useGame.getState().buyUpgrade('ironPicks'); // requires forge
  expect(useGame.getState().upgrades).toEqual([]);
  useGame.getState().hydrate({ ...useGame.getState(), buildings: { ...useGame.getState().buildings, forge: 1 } });
  useGame.getState().buyUpgrade('ironPicks');
  useGame.getState().buyUpgrade('ironPicks');
  expect(useGame.getState().upgrades).toEqual(['ironPicks']);
});

test('setMiningMethod and toggleMuted', () => {
  useGame.getState().setMiningMethod('bulk');
  expect(useGame.getState().miningMethod).toBe('bulk');
  useGame.getState().toggleMuted();
  expect(useGame.getState().muted).toBe(true);
});

test('initialState starts with no completed tutorial steps', () => {
  expect(initialState().tutorialDone).toEqual([]);
});

test('fresh game shows the intro; completeIntro and replayIntro toggle it', () => {
  expect(initialState().onboarding.introSeen).toBe(false);
  useGame.getState().completeIntro();
  expect(useGame.getState().onboarding.introSeen).toBe(true);
  useGame.getState().replayIntro();
  expect(useGame.getState().onboarding.introSeen).toBe(false);
});

test('chooseDiscovery applies the pending choice exactly once', () => {
  useGame.getState().hydrate({
    ...initialState(),
    depth: 200,
    pendingDiscoveryId: 'goldenDoor',
    resources: { ...initialState().resources, gold: 0 },
  });
  useGame.getState().chooseDiscovery('nonsense'); // unknown option: ignored
  expect(useGame.getState().pendingDiscoveryId).toBe('goldenDoor');
  useGame.getState().chooseDiscovery('seal');
  expect(useGame.getState().resources.gold).toBe(20);
  expect(useGame.getState().pendingDiscoveryId).toBeNull();
  expect(useGame.getState().discoveryChoices).toEqual({ goldenDoor: 'seal' });
  useGame.getState().chooseDiscovery('seal'); // no pending discovery: no-op
  expect(useGame.getState().resources.gold).toBe(20);
});

test('holdFeast: needs brewery, ale and an expired cooldown; grants the window', () => {
  const base = {
    ...initialState(),
    buildings: { ...initialState().buildings, brewery: 1 },
    playedSec: 100,
  };
  // no ale — refused
  useGame.getState().hydrate({ ...base, resources: { ...base.resources, ale: 10 } });
  useGame.getState().holdFeast();
  expect(useGame.getState().feastUntilSec).toBe(0);
  // affordable — fires and spends ale
  useGame.getState().hydrate({ ...base, resources: { ...base.resources, ale: 60 } });
  useGame.getState().holdFeast();
  const s = useGame.getState();
  expect(s.resources.ale).toBe(60 - BALANCE.feast.aleCost);
  expect(s.feastUntilSec).toBe(100 + BALANCE.feast.durationSec);
  expect(s.feastCooldownUntilSec).toBe(100 + BALANCE.feast.cooldownSec);
  // still cooling — second feast refused
  useGame.getState().holdFeast();
  expect(useGame.getState().resources.ale).toBe(60 - BALANCE.feast.aleCost);
});

test('setBrewMode switches the recipe', () => {
  expect(useGame.getState().brewMode).toBe('thin');
  useGame.getState().setBrewMode('stout');
  expect(useGame.getState().brewMode).toBe('stout');
});

test('fresh games open on the abandoned shaft at startDepthM, blocked by rubble', () => {
  useGame.getState().hydrate(initialState());
  expect(useGame.getState().depth).toBe(BALANCE.dig.startDepthM);
  expect(useGame.getState().rubbleProgress).toBe(0);
});

test('hiring a miner never changes depth', () => {
  const s = initialState();
  s.resources.stone = 1e6;
  useGame.getState().hydrate(s);
  useGame.getState().hireWorker('miner');
  expect(useGame.getState().workers.miner).toBe(1);
  expect(useGame.getState().depth).toBe(BALANCE.dig.startDepthM);
});

test('mineChunkClick rolls the reward in the store and applies it', () => {
  useGame.getState().hydrate({
    ...initialState(),
    resources: { ...initialState().resources, stone: 0 },
  });
  const reward = useGame.getState().mineChunkClick('dirt', 3, () => 0.99);
  expect(reward.stone).toBeGreaterThan(0);
  expect(useGame.getState().resources.stone).toBe(reward.stone);
});

test('claimChunkFind records a find, bumps the counter, and flags a new award', () => {
  useGame.getState().hydrate(initialState());
  const find = useGame.getState().claimChunkFind('iron', () => 0); // low roll → guaranteed drop
  expect(find).not.toBeNull();
  expect(useGame.getState().findsCollected).toContain(find!.id);
  expect(useGame.getState().records.totalFindsCollected).toBe(1);
  expect(useGame.getState().newAwards.some((a) => a.type === 'find' && a.id === find!.id)).toBe(true);
});

test('manualMine grants a random [min..max] stone early and stops after a Mine Shaft', () => {
  const { stoneMin, stoneMax } = BALANCE.manualMine;
  useGame.getState().hydrate({
    ...initialState(),
    resources: { ...initialState().resources, stone: 0 },
  });
  expect(useGame.getState().manualMine(() => 0)).toBe(stoneMin); // low roll → min
  expect(useGame.getState().resources.stone).toBe(stoneMin);
  expect(useGame.getState().manualMine(() => 0.999)).toBe(stoneMax); // high roll → max

  // once the pillar building is up, manual mining is a no-op and returns 0
  useGame.getState().hydrate({
    ...initialState(),
    resources: { ...initialState().resources, stone: 0 },
    buildings: { ...initialState().buildings, mineShaft: 1 },
  });
  expect(useGame.getState().manualMine(() => 0)).toBe(0);
  expect(useGame.getState().resources.stone).toBe(0);
});

test('a caravan round trip banks crowns and buyMarketPerk spends them via the store', () => {
  // Replaces the old sellResource test: Crowns are no longer minted by dumping
  // a stockpile at a per-unit price, they come home with the caravan.
  useGame.getState().hydrate({
    ...initialState(),
    depth: 200,
    workers: { miner: 10, smith: 0, brewer: 0, scout: 0 },
    buildings: { ...initialState().buildings, mineShaft: 4, tradingPost: 1 },
    resources: { ...initialState().resources, stone: 50_000 },
  });

  useGame.getState().shipSurplus('stone');
  const caravan = useGame.getState().caravan!;
  expect(caravan.kind).toBe('surplus');
  expect(useGame.getState().resources.stone).toBeLessThan(50_000);

  // arrive, then collect
  useGame.getState().tick(caravan.remainingSec);
  useGame.getState().collectCaravan(() => 0.5);
  const earned = useGame.getState().crowns;
  expect(earned).toBeGreaterThan(0);
  expect(Number.isInteger(earned)).toBe(true);
  expect(useGame.getState().caravan).toBeNull();

  useGame.getState().hydrate({ ...useGame.getState(), crowns: 500 });
  useGame.getState().buyMarketPerk('deepCellar');
  expect(useGame.getState().marketPerks).toContain('deepCellar');
  expect(useGame.getState().crowns).toBeLessThan(500);
  expect(useGame.getState().permanentBonuses).toContain('deepCellar');
});

test('claimChunkFind returns null and changes nothing on a missed roll', () => {
  useGame.getState().hydrate(initialState());
  const find = useGame.getState().claimChunkFind('iron', () => 0.999);
  expect(find).toBeNull();
  expect(useGame.getState().findsCollected).toEqual([]);
  expect(useGame.getState().records.totalFindsCollected).toBe(0);
});

test('mineChunkClick clamps totalClicks and falls back to the face layer on bad ids', () => {
  useGame.getState().hydrate({
    ...initialState(),
    resources: { ...initialState().resources, stone: 0 },
  });
  // totalClicks=0 would explode the per-click share — must be clamped into range
  const cheat = useGame.getState().mineChunkClick('gems', 0, () => 0.99);
  expect(cheat.stone).toBeLessThanOrEqual(BALANCE.mineInteractions.rewardMaxStone);
  // unknown layer id → face layer (dirt at depth 0 → stone only)
  const fallback = useGame.getState().mineChunkClick('nope', 3, () => 0);
  expect(Object.keys(fallback)).toEqual(['stone']);
});

test('completeTutorialStep records an id exactly once (idempotent)', () => {
  useGame.getState().hydrate(initialState());
  useGame.getState().completeTutorialStep('clickMine');
  useGame.getState().completeTutorialStep('clickMine');
  useGame.getState().completeTutorialStep('hireMiner');
  expect(useGame.getState().tutorialDone).toEqual(['clickMine', 'hireMiner']);
});

test('toggleDisplayedArtifact enforces found artifacts and three display slots', () => {
  useGame.getState().hydrate({
    ...initialState(),
    artifactsFound: ['ancientTankard', 'stonebeardCompass', 'firstHammerHead'],
  });
  useGame.getState().toggleDisplayedArtifact('unknown');
  expect(useGame.getState().displayedArtifacts).toEqual([]);
  useGame.getState().toggleDisplayedArtifact('ancientTankard');
  useGame.getState().toggleDisplayedArtifact('stonebeardCompass');
  useGame.getState().toggleDisplayedArtifact('firstHammerHead');
  expect(useGame.getState().displayedArtifacts).toEqual(['ancientTankard', 'stonebeardCompass', 'firstHammerHead']);
  useGame.getState().toggleDisplayedArtifact('ancientTankard');
  expect(useGame.getState().displayedArtifacts).toEqual(['stonebeardCompass', 'firstHammerHead']);
});
