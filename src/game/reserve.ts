import type { Cost, GameState, ResourceId } from './types';
import { getCurrentGoal } from './charter';
import { orderStatus } from './orders';

// What Ship Surplus must leave alone. Two sources, both already in the game:
// the Charter's next goal and the delivery cost of every active Royal Order.
//
// This guards the BULK button only. Accepting a named contract that eats into
// the reserve stays allowed — that is a deliberate choice made with open eyes,
// and the card warns rather than blocks. The thing worth protecting against is
// a one-click "ship everything" quietly selling the stone earmarked for the
// next building.

// Charter goals state a target, not a cost, so the resource has to be named.
// Depth and building goals reserve nothing: a depth goal needs no stockpile,
// and a building's cost is already visible on its own button.
const GOAL_RESOURCE: Record<string, ResourceId> = {
  'c1-gatherStone': 'stone',
  'c3-ingots10': 'ingot',
  'c4-gold50': 'gold',
  'c5-gems20': 'gem',
  'c6-gold300': 'gold',
  'c6-gems40': 'gem',
  'c7-gems100': 'gem',
};

export function protectedReserve(s: GameState): Cost {
  const out: Cost = {};
  // max, not sum: the reserve answers "how much must survive a shipment", and
  // the same 500 Stone can satisfy a goal and then a delivery in turn.
  const claim = (rid: ResourceId, amount: number) => {
    if (amount > 0) out[rid] = Math.max(out[rid] ?? 0, Math.ceil(amount));
  };

  const current = getCurrentGoal(s);
  if (current) {
    const rid = GOAL_RESOURCE[current.goal.id];
    if (rid) {
      const { current: have, target } = current.goal.progress(s);
      if (target > have) claim(rid, target);
    }
  }

  for (const order of s.activeOrders) {
    const status = orderStatus(s, order);
    if (!status?.deliver) continue;
    for (const [rid, amount] of Object.entries(status.deliver)) {
      claim(rid as ResourceId, amount as number);
    }
  }

  return out;
}

// What is free to ship, in whole units — a caravan does not carry a third of a
// stone, and the number is shown to the player before they commit.
export function surplusOf(s: GameState, resource: ResourceId): number {
  return Math.max(0, Math.floor(s.resources[resource] - (protectedReserve(s)[resource] ?? 0)));
}
