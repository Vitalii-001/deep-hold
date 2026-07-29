import { expect, test } from 'vitest';
import { protectedReserve, surplusOf } from './reserve';
import { initialState } from './store';

test('an unmet charter goal reserves its whole target', () => {
  const s = { ...initialState(), depth: 200 };
  s.resources = { ...s.resources, gold: 30 };
  // Everything up to "Own 50 Gold" is done, so that is the live goal.
  s.charterGoalsDone = [
    'c1-hireMiner', 'c1-gatherStone', 'c1-buildMineShaft', 'c1-reach25',
    'c2-buildBrewery', 'c2-hireBrewer', 'c2-keepAle', 'c2-reach75',
    'c3-reach75', 'c3-buildSmelter', 'c3-hireSmith', 'c3-ingots10', 'c3-reach120',
    'c4-buildForge', 'c4-buildGreatHall', 'c4-hireScout',
  ];
  expect(protectedReserve(s).gold).toBe(50);
  expect(surplusOf(s, 'gold')).toBe(0); // 30 held against a 50 reserve
});

test('a goal already met reserves nothing', () => {
  // It is about to be claimed by the next tick anyway, so holding stock back
  // for it would only block shipping for a fraction of a second.
  const s = { ...initialState(), depth: 200 };
  s.resources = { ...s.resources, stone: 2000 };
  s.charterGoalsDone = ['c1-hireMiner']; // c1-gatherStone wants 40, and 2000 is plenty
  expect(protectedReserve(s).stone ?? 0).toBe(0);
  expect(surplusOf(s, 'stone')).toBe(2000);
});

test('an active order delivery is protected too', () => {
  const s = { ...initialState(), depth: 200 };
  s.resources = { ...s.resources, ore: 900 };
  s.activeOrders = [
    { templateId: 'oreTithe', remainingSec: 300, tier: 0, target: 240, progress: 0 },
  ];
  expect(protectedReserve(s).ore).toBe(150); // oreTithe delivers 150 Ore
  expect(surplusOf(s, 'ore')).toBe(750);
});

test('two claims on the same resource take the larger, not the sum', () => {
  // The reserve answers "how much must survive", not "how much is owed in
  // total": the same 500 Stone can satisfy a goal and a delivery in turn.
  const s = { ...initialState(), depth: 200 };
  s.resources = { ...s.resources, stone: 3000 };
  s.charterGoalsDone = ['c1-hireMiner'];
  s.activeOrders = [
    { templateId: 'wallStone', remainingSec: 300, tier: 0, target: 800, progress: 0 },
  ];
  expect(protectedReserve(s).stone).toBe(500); // max(40 goal, 500 delivery)
});

test('surplus never goes negative when the reserve exceeds the stockpile', () => {
  const s = { ...initialState(), depth: 200 };
  s.resources = { ...s.resources, ore: 10 };
  s.activeOrders = [
    { templateId: 'oreTithe', remainingSec: 300, tier: 0, target: 240, progress: 0 },
  ];
  expect(surplusOf(s, 'ore')).toBe(0);
});

test('depth and building goals reserve nothing', () => {
  const s = { ...initialState(), depth: 200 };
  s.resources = { ...s.resources, stone: 1000 };
  // c1-buildMineShaft is a building goal — it has a cost, but not one the
  // reserve can name a resource for, so it protects nothing.
  s.charterGoalsDone = ['c1-hireMiner', 'c1-gatherStone'];
  expect(protectedReserve(s).stone ?? 0).toBe(0);
  expect(surplusOf(s, 'stone')).toBe(1000);
});

test('surplus is whole units — a caravan does not carry a third of a stone', () => {
  const s = { ...initialState(), depth: 200 };
  s.resources = { ...s.resources, stone: 120.7 };
  expect(Number.isInteger(surplusOf(s, 'stone'))).toBe(true);
});
