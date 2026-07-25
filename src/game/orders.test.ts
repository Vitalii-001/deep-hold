import { expect, test } from 'vitest';
import { initialState } from './store';
import {
  applyOrderClaim,
  applyOrderReroll,
  drawable,
  orderStatus,
  refillOrders,
  tickOrders,
} from './orders';
import type { GameState } from './types';

function richState(over: Partial<GameState> = {}): GameState {
  const s = { ...initialState(), ...over };
  s.resources = { stone: 10_000, ore: 10_000, ingot: 10_000, gold: 10_000, gem: 10_000, ale: 10_000 };
  return s;
}

test('refillOrders draws up to the active order cap from unlocked templates', () => {
  const s = initialState();
  s.resources.stone = 0;
  const active = refillOrders(s, () => 0);
  expect(active.length).toBeGreaterThan(0);
  expect(active.length).toBeLessThanOrEqual(3);
  expect(active[0].templateId).toBe('wallStone');
});

test('tickOrders decrements game-time and drops expired orders without penalty', () => {
  const s = richState({ activeOrders: [{ templateId: 'wallStone', remainingSec: 10, tier: 0 }] });
  const mid = tickOrders(s, 4);
  expect(mid?.[0].remainingSec).toBe(6);
  const expired = tickOrders(s, 11);
  expect(expired).toEqual([]);
});

test('claiming a deliver order consumes delivery, grants reward, and records history', () => {
  const s = richState({ activeOrders: [{ templateId: 'wallStone', remainingSec: 100, tier: 0 }] });
  s.resources.ale = 5; // below storage so the +40 ale reward is fully received
  const beforeStone = s.resources.stone;
  const status = orderStatus(s, s.activeOrders[0]);
  expect(status?.claimable).toBe(true);
  const next = applyOrderClaim(s, 'wallStone');
  expect(next.resources.stone).toBe(beforeStone - 500);
  expect(next.resources.ale).toBe(45);
  expect(next.activeOrders).toEqual([]);
  expect(next.ordersCompleted).toEqual(['wallStone']);
});

test('ale rewards are capped by storage but never take ale away', () => {
  const s = richState({ activeOrders: [{ templateId: 'wallStone', remainingSec: 100, tier: 0 }] });
  s.resources.ale = 10_000; // already far above the 50 storage
  const next = applyOrderClaim(s, 'wallStone');
  expect(next.resources.ale).toBe(10_000); // capped: no gain, but nothing lost
});

test('claiming a modifier order grants the permanent modifier once', () => {
  const s = richState({ depth: 120, activeOrders: [{ templateId: 'smithsOre', remainingSec: 100, tier: 0 }] });
  const next = applyOrderClaim(s, 'smithsOre');
  expect(next.permanentBonuses).toContain('ironPact');
  const again = applyOrderClaim({ ...next, activeOrders: [{ templateId: 'smithsOre', remainingSec: 100, tier: 0 }] }, 'smithsOre');
  expect(again.permanentBonuses.filter((id) => id === 'ironPact')).toHaveLength(1);
});

test('reroll replaces the selected order through the same drawable pool', () => {
  const s = richState({ depth: 200, activeOrders: [{ templateId: 'wallStone', remainingSec: 100, tier: 0 }] });
  const next = applyOrderReroll(s, 'wallStone', () => 0.99);
  expect(next.activeOrders.some((o) => o.templateId === 'wallStone')).toBe(false);
  expect(next.activeOrders.length).toBeGreaterThan(0);
});

test('resource orders are repeatable; modifier orders stay one-time', () => {
  // completed resource order comes back — the board must never run dry
  const s = initialState();
  s.resources.stone = 0;
  s.ordersCompleted = ['wallStone'];
  const refilled = refillOrders(s, () => 0);
  expect(refilled.some((o) => o.templateId === 'wallStone')).toBe(true);

  // a modifier order whose bonus is already owned is never offered again
  const owned = initialState();
  owned.resources.stone = 0;
  owned.depth = 80;
  owned.resources.ore = 0;
  owned.permanentBonuses = ['ironPact'];
  const pool = refillOrders(owned, () => 0);
  expect(pool.some((o) => o.templateId === 'smithsOre')).toBe(false);
});

test('target and reward scale with the tier', () => {
  const s = richState({ activeOrders: [{ templateId: 'wallStone', remainingSec: 100, tier: 2 }] });
  const status = orderStatus(s, s.activeOrders[0])!;
  expect(status.target).toBe(912); // ceil(500 * 1.35^2)
  expect(status.deliver).toEqual({ stone: 912 });
  expect(status.reward.resources).toEqual({ ale: 73 }); // round(40 * 1.35^2)
});

test('claiming a scaling order pays the scaled cost and bumps only its own tier', () => {
  // The counter matches the drawn tier, as it would in play: the order was drawn
  // after one completion. They are separate fields — the instance tier is frozen
  // at draw time, the counter is what the next draw will read.
  const s = richState({
    orderTiers: { wallStone: 1 },
    activeOrders: [{ templateId: 'wallStone', remainingSec: 100, tier: 1 }],
  });
  s.buildings.brewery = 5; // 300 ale storage, so the scaled 54-ale reward is not capped
  s.resources.ale = 5;
  const beforeStone = s.resources.stone;
  const next = applyOrderClaim(s, 'wallStone');
  expect(next.resources.stone).toBe(beforeStone - 675); // ceil(500 * 1.35)
  expect(next.resources.ale).toBe(5 + 54); // round(40 * 1.35)
  expect(next.orderTiers).toEqual({ wallStone: 2 });
});

test('a drawn order takes the current tier and then keeps it', () => {
  // Not richState: until the drawable fix lands, an order whose goal is already
  // met is withheld, and a stocked hold would never be offered wallStone.
  const s = initialState();
  s.resources.stone = 0;
  s.orderTiers = { wallStone: 3 };
  const drawn = refillOrders(s, () => 0).find((o) => o.templateId === 'wallStone')!;
  expect(drawn.tier).toBe(3);

  // an order already on the board does not move when another completes
  const board = richState({
    orderTiers: { wallStone: 0 },
    activeOrders: [
      { templateId: 'wallStone', remainingSec: 100, tier: 0 },
      { templateId: 'ingotQuota', remainingSec: 100, tier: 0 },
    ],
  });
  const after = applyOrderClaim(board, 'wallStone');
  expect(after.activeOrders.find((o) => o.templateId === 'ingotQuota')!.tier).toBe(0);
});

test('modifier orders never scale and never record a tier', () => {
  const s = richState({
    depth: 120,
    orderTiers: { smithsOre: 5 }, // even if something wrote one, it must be ignored
    activeOrders: [{ templateId: 'smithsOre', remainingSec: 100, tier: 5 }],
  });
  const status = orderStatus(s, s.activeOrders[0])!;
  expect(status.target).toBe(100); // unscaled
  expect(status.deliver).toEqual({ ore: 100 });

  const next = applyOrderClaim(s, 'smithsOre');
  expect(next.orderTiers.smithsOre).toBe(5); // untouched, not incremented
});

test('drawable keeps delivery sinks and drops satisfied non-delivery goals', () => {
  // 10 000 of everything: every delivery target is already met, and at 900 m the
  // "reach 300 m" goal is long past.
  const s = richState({ depth: 900 });
  const ids = drawable(s, []).map((o) => o.id);
  expect(ids).toContain('wallStone'); // a sink you can pay right now is the point
  expect(ids).toContain('ingotQuota');
  expect(ids).not.toContain('pushDeep'); // would spawn pre-completed
});
