import { expect, test } from 'vitest';
import { advanceOrders, bumpOrderMetric } from './orderProgress';
import { createTickContext, type TickContext } from './systems/context';
import { initialState } from './store';
import type { ActiveOrder, GameState } from './types';

function ctxWith(over: Partial<TickContext> = {}, state: GameState = initialState()): TickContext {
  return Object.assign(createTickContext(state, 1, 0, () => 0.5), over);
}

function order(templateId: string, over: Partial<ActiveOrder> = {}): ActiveOrder {
  return { templateId, remainingSec: 300, tier: 0, target: 100, progress: 0, ...over };
}

test('a liveDelta order accumulates the tick delta for its own metric only', () => {
  const orders = [order('wallStone'), order('feastAle')];
  const next = advanceOrders(orders, ctxWith({ stoneMined: 12, aleBrewed: 3 }));
  expect(next[0].progress).toBeCloseTo(12);
  expect(next[1].progress).toBeCloseTo(3);
});

test('ale progress is gross brewed, not net of what the dwarves drank', () => {
  // 30 brewed while 25 were drunk is 30 units of brewing work, not 5. Reading
  // the stockpile delta would credit the brewers with a fraction of their shift.
  const next = advanceOrders([order('feastAle')], ctxWith({ aleBrewed: 30, aleConsumed: 25 }));
  expect(next[0].progress).toBeCloseTo(30);
});

test('a continuous duration goal resets when the condition breaks', () => {
  let orders = [order('steadyShift', { target: 120 })];
  orders = advanceOrders(orders, ctxWith({ merry: true }));
  orders = advanceOrders(orders, ctxWith({ merry: true }));
  expect(orders[0].progress).toBeCloseTo(2);
  orders = advanceOrders(orders, ctxWith({ merry: false }));
  expect(orders[0].progress).toBe(0); // resetOnBreak: a strike costs the streak
});

test('a cumulative duration goal keeps its total across a break', () => {
  const selective = { ...initialState(), miningMethod: 'selective' as const };
  let orders = [order('carefulSeam', { target: 90 })];
  orders = advanceOrders(orders, ctxWith({}, selective));
  orders = advanceOrders(orders, ctxWith({})); // balanced — adds nothing
  orders = advanceOrders(orders, ctxWith({}, selective));
  expect(orders[0].progress).toBeCloseTo(2); // the break cost nothing
});

test('state orders are never advanced by the tick', () => {
  // Their progress is read from live state in orderStatus, which is what lets
  // them finish offline. A counter here would double-count.
  const next = advanceOrders([order('pushDeep', { target: 375 })], ctxWith({ stoneMined: 500 }));
  expect(next[0].progress).toBe(0);
});

test('an unchanged pass returns the same array reference', () => {
  const orders = [order('pushDeep')];
  expect(advanceOrders(orders, ctxWith({}))).toBe(orders);
});

test('event metrics are pushed in from where they happen', () => {
  const orders = [order('looseRock', { target: 2 }), order('wallStone')];
  const next = bumpOrderMetric(orders, 'chunksCompleted');
  expect(next[0].progress).toBe(1);
  expect(next[1].progress).toBe(0); // untouched: different metric
  expect(bumpOrderMetric(orders, 'oreMined')).toBe(orders); // nothing listening
});
