import { ORDER_MAP, type OrderCondition, type OrderMetric } from '../config/orders';
import type { TickContext } from './systems/context';
import type { ActiveOrder } from './types';

// Advances every live order's progress from one tick.
//
// State goals are absent on purpose: orderStatus reads them from live state,
// which is what lets them finish while the player is away. Counting them here
// too would double-count and would also unfreeze them offline.
//
// This runs only in the live tick pipeline. Offline never reaches it, because
// offline.ts restores activeOrders wholesale after the simulation — so an
// action order's progress and its timer are both frozen for the away period
// without a single line of pause logic.

function metricAmount(metric: OrderMetric, ctx: TickContext): number {
  switch (metric) {
    case 'stoneMined':
      return ctx.stoneMined;
    case 'oreMined':
      return ctx.oreMined;
    case 'goldMined':
      return ctx.goldMined;
    case 'gemsMined':
      return ctx.gemsMined;
    // Gross brewed, never the change in stock: the dwarves drink in parallel,
    // so net movement would credit the brewers with a fraction of their work.
    case 'aleBrewed':
      return ctx.aleBrewed;
    case 'ingotsSmelted':
      return ctx.ingotsSmelted;
    default:
      return 0; // surveysCompleted and chunksCompleted arrive via bumpOrderMetric
  }
}

function conditionHolds(condition: OrderCondition, ctx: TickContext): boolean {
  if (condition === 'merry') return ctx.merry;
  return ctx.prev.miningMethod === condition;
}

export function advanceOrders(orders: ActiveOrder[], ctx: TickContext): ActiveOrder[] {
  if (orders.length === 0) return orders;
  let changed = false;
  const out = orders.map((o) => {
    const goal = ORDER_MAP[o.templateId]?.goal;
    if (!goal || goal.kind === 'state') return o;

    if (goal.kind === 'liveDuration') {
      if (conditionHolds(goal.condition, ctx)) {
        changed = true;
        return { ...o, progress: o.progress + ctx.dt };
      }
      if (goal.resetOnBreak && o.progress !== 0) {
        changed = true;
        return { ...o, progress: 0 };
      }
      return o;
    }

    const gained = metricAmount(goal.metric, ctx);
    if (gained <= 0) return o;
    changed = true;
    return { ...o, progress: o.progress + gained };
  });
  return changed ? out : orders;
}

// Event-driven metrics — a cleared rock chunk, a finished survey — are not tick
// deltas, so they are pushed in from wherever they actually happen. Same
// same-reference-when-unchanged contract as advanceOrders.
export function bumpOrderMetric(
  orders: ActiveOrder[],
  metric: OrderMetric,
  amount = 1,
): ActiveOrder[] {
  let changed = false;
  const out = orders.map((o) => {
    const goal = ORDER_MAP[o.templateId]?.goal;
    if (goal?.kind !== 'liveDelta' || goal.metric !== metric) return o;
    changed = true;
    return { ...o, progress: o.progress + amount };
  });
  return changed ? out : orders;
}
