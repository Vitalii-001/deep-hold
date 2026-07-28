import { expect, test } from 'vitest';
import { TUTORIAL_STEPS } from './tutorial';
import { initialState } from '../game/store';
import type { GameState } from '../game/types';

function base(over: Partial<GameState> = {}): GameState {
  return { ...initialState(), ...over };
}
const step = (id: string) => TUTORIAL_STEPS.find((s) => s.id === id)!;

test('there are eight steps with unique ids in order', () => {
  const ids = TUTORIAL_STEPS.map((s) => s.id);
  expect(ids).toEqual([
    'hireMiner',
    'mineStone',
    'buildShaft',
    'hireMoreMiners',
    'breweryStoneChunk',
    'buildBrewery',
    'hireBrewer',
    'strikeExplain',
  ]);
});

test('hireMoreMiners nudges filling the new Shaft bunks, done at 2 miners or 30 m', () => {
  const s = base({
    workers: { ...base().workers, miner: 1 },
    buildings: { ...base().buildings, mineShaft: 1 },
    depth: 8,
  });
  expect(step('hireMoreMiners').showWhen(s)).toBe(true);
  expect(step('hireMoreMiners').doneWhen(s)).toBe(false);
  s.workers.miner = 2;
  expect(step('hireMoreMiners').showWhen(s)).toBe(false);
  expect(step('hireMoreMiners').doneWhen(s)).toBe(true);
});

test('breweryStoneChunk points at the special wall chunk after the second miner', () => {
  const s = base({
    workers: { ...base().workers, miner: 2 },
    buildings: { ...base().buildings, mineShaft: 1 },
    depth: 12,
  });
  expect(step('breweryStoneChunk').showWhen(s)).toBe(true);
  expect(step('breweryStoneChunk').target).toBe('brewery-stone-chunk');
  expect(step('breweryStoneChunk').doneWhen(s)).toBe(false);
  s.depth = 25;
  expect(step('breweryStoneChunk').doneWhen(s)).toBe(true);
  expect(step('breweryStoneChunk').showWhen(s)).toBe(false);
});

test('mineStone bridges hire→shaft: shows while short of 50 stone, done at 50', () => {
  const s = base({ workers: { ...base().workers, miner: 1 }, resources: { ...base().resources, stone: 10 } });
  expect(step('mineStone').showWhen(s)).toBe(true);
  expect(step('mineStone').doneWhen(s)).toBe(false);
  s.resources.stone = 50;
  expect(step('mineStone').showWhen(s)).toBe(false);
  expect(step('mineStone').doneWhen(s)).toBe(true);
});

test('hireMiner shows on a fresh game (starting stone affords the first miner)', () => {
  const s = base(); // fresh game starts with 15 stone
  expect(step('hireMiner').showWhen(s)).toBe(true);
  s.workers.miner = 1;
  expect(step('hireMiner').showWhen(s)).toBe(false);
  expect(step('hireMiner').doneWhen(s)).toBe(true);
});

test('buildShaft needs a miner and 50 stone', () => {
  const s = base({ workers: { ...base().workers, miner: 1 }, resources: { ...base().resources, stone: 50 } });
  expect(step('buildShaft').showWhen(s)).toBe(true);
  s.buildings.mineShaft = 1;
  expect(step('buildShaft').doneWhen(s)).toBe(true);
  expect(step('buildShaft').showWhen(s)).toBe(false);
});

test('buildBrewery shows at 25 m, completes when built', () => {
  const s = base({ depth: 25 });
  expect(step('buildBrewery').showWhen(s)).toBe(true);
  s.buildings.brewery = 1;
  expect(step('buildBrewery').doneWhen(s)).toBe(true);
  expect(step('buildBrewery').showWhen(s)).toBe(false);
});

test('hireBrewer shows once a brewery exists', () => {
  const s = base({ buildings: { ...base().buildings, brewery: 1 } });
  expect(step('hireBrewer').showWhen(s)).toBe(true);
  s.workers.brewer = 1;
  expect(step('hireBrewer').doneWhen(s)).toBe(true);
  expect(step('hireBrewer').showWhen(s)).toBe(false);
});

test('hireBrewer explains missing stone first, then what a brewer covers', () => {
  const s = base({ buildings: { ...base().buildings, brewery: 1 } });
  // Cannot afford it yet: the shortfall matters more than the ratio.
  expect(step('hireBrewer').detail?.(s)).toContain('more stone');
  s.resources.stone = 80;
  const affordable = step('hireBrewer').detail?.(s);
  expect(affordable).toContain('dwarves in ale');
  // The number is derived from brewerCoverage, so it must be a real figure in
  // the plausible band — never the ~30 the old static copy promised.
  const n = Number(affordable!.match(/about (\d+) dwarves/)![1]);
  expect(n).toBeGreaterThanOrEqual(5);
  expect(n).toBeLessThan(20);
});

test('strikeExplain shows during a strike and is marked requiresShown', () => {
  const s = base({ workers: { ...base().workers, miner: 3 } });
  s.resources.ale = 0; // striking
  expect(step('strikeExplain').requiresShown).toBe(true);
  expect(step('strikeExplain').showWhen(s)).toBe(true);
  expect(step('strikeExplain').doneWhen(s)).toBe(false);
  s.resources.ale = 50; // ale restored
  expect(step('strikeExplain').doneWhen(s)).toBe(true);
});
