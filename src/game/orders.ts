import type { ActiveOrder, Cost, GameState, ResourceId } from './types';
import {
  MAX_ACTIVE_ORDERS,
  ORDER_MAP,
  ORDERS,
  ORDER_TIER_GROWTH,
  orderGoalTarget,
  type OrderConfig,
} from '../config/orders';
import { MODIFIERS } from '../config/modifiers';
import { aleStorage, canAfford, payCost } from './economy';

const ORDER_HISTORY_CAP = 50;

export interface OrderStatus {
  order: ActiveOrder;
  config: OrderConfig;
  current: number;
  target: number; // scaled for this instance's tier
  deliver?: Cost; // scaled
  reward: OrderConfig['reward']; // resources scaled; modifier passed through
  complete: boolean;
  claimable: boolean; // complete AND (for deliver orders) affordable to hand over
}

// A template scales when it is a delivery sink paid in resources. A permanent
// modifier granted repeatedly is not a tier, it is a bug — so those never scale.
// Named once here so a new template cannot forget to opt in.
export function isScaling(config: OrderConfig): boolean {
  return !!config.deliver && !config.reward.modifier;
}

function scaleCost(cost: Cost, factor: number, round: (n: number) => number): Cost {
  const out: Cost = {};
  for (const [rid, v] of Object.entries(cost)) out[rid as ResourceId] = round((v as number) * factor);
  return out;
}

export function orderStatus(s: GameState, order: ActiveOrder): OrderStatus | null {
  const config = ORDER_MAP[order.templateId];
  if (!config) return null;
  const factor = isScaling(config) ? ORDER_TIER_GROWTH ** order.tier : 1;
  // Deliver still scales at read time because tier is frozen on the order, so
  // the result is stable. The TARGET cannot work that way — a state goal's
  // target is personal to the hold at draw time — so it is stored instead.
  const deliver = config.deliver ? scaleCost(config.deliver, factor, Math.ceil) : undefined;
  const reward = {
    resources: config.reward.resources ? scaleCost(config.reward.resources, factor, Math.round) : undefined,
    modifier: config.reward.modifier,
  };
  // State goals read live state — that is exactly what lets them finish while
  // the player is away. Everything else reads the counter frozen into the
  // order, which offline never touches.
  const current =
    config.goal.kind === 'state'
      ? config.goal.metric === 'depth'
        ? s.depth
        : s.resources.gold
      : order.progress;
  const target = order.target;
  const complete = current >= target;
  const claimable = complete && (!deliver || canAfford(s.resources, deliver));
  return { order, config, current, target, deliver, reward, complete, claimable };
}

// A template is drawable if it's unlocked by depth, not already active, and its
// modifier reward (if any) is not already owned. That is the whole rule now —
// see the note in the body about why "already met" no longer needs checking.
// Resource-reward orders are repeatable (the "one more contract" retention
// hook must never run dry); modifier orders are one-time via permanentBonuses.
// ordersCompleted is history for UI/records, NOT an offering filter — with a
// small template pool it would permanently empty the board.
export function drawable(s: GameState, active: ActiveOrder[]): OrderConfig[] {
  const activeIds = new Set(active.map((o) => o.templateId));
  return ORDERS.filter((o) => {
    if (o.minDepth > s.depth) return false;
    if (activeIds.has(o.id)) return false;
    if (o.reward.modifier && s.permanentBonuses.includes(o.reward.modifier)) return false;
    // Nothing is withheld for being "already done" any more, and nothing needs
    // to be: action goals start at zero by construction, and state goals get a
    // personal target above the hold's current standing. Neither can spawn
    // pre-completed. That check was what could strand goldHoard's permanent
    // modifier once a player banked 200 Gold before the order was ever drawn.
    return true;
  });
}

// Tops the board up to MAX_ACTIVE_ORDERS. Pure — rng picks from the eligible
// pool. Returns the SAME array reference when nothing is added, so per-tick
// callers don't churn state / re-render subscribers.
export function refillOrders(s: GameState, rng: () => number): ActiveOrder[] {
  const active = [...s.activeOrders];
  let added = false;
  while (active.length < MAX_ACTIVE_ORDERS) {
    const pool = drawable(s, active);
    if (pool.length === 0) break;
    const pick = pool[Math.floor(rng() * pool.length) % pool.length];
    const tier = s.orderTiers[pick.id] ?? 0;
    const factor = isScaling(pick) ? ORDER_TIER_GROWTH ** tier : 1;
    active.push({
      templateId: pick.id,
      remainingSec: pick.durationSec,
      tier,
      // Resolved once, here: a state goal's target is personal to the hold's
      // standing right now, and every target must stay put for this instance.
      target: orderGoalTarget(pick.goal, s, factor),
      progress: 0,
    });
    added = true;
  }
  return added ? active : s.activeOrders;
}

// Per-tick game-time countdown + expiry (penalty-free). Returns null when
// nothing changed so callers can skip a state copy.
export function tickOrders(s: GameState, dt: number): ActiveOrder[] | null {
  if (s.activeOrders.length === 0) return null;
  let changed = false;
  const kept: ActiveOrder[] = [];
  for (const o of s.activeOrders) {
    const remainingSec = o.remainingSec - dt;
    if (remainingSec <= 0) {
      changed = true; // expired — dropped, refilled next pass
      continue;
    }
    if (remainingSec !== o.remainingSec) changed = true;
    kept.push({ ...o, remainingSec });
  }
  return changed ? kept : null;
}

function grant(res: Record<ResourceId, number>, reward: Cost): Record<ResourceId, number> {
  const out = { ...res };
  for (const [k, v] of Object.entries(reward)) out[k as ResourceId] += v as number;
  return out;
}

// Claims a completed order: consumes the deliver cost, grants resources and/or a
// permanent modifier, removes the order. Pure; returns input unchanged if the
// order isn't claimable.
export function applyOrderClaim(s: GameState, templateId: string): GameState {
  const active = s.activeOrders.find((o) => o.templateId === templateId);
  if (!active) return s;
  const status = orderStatus(s, active);
  if (!status || !status.claimable) return s;

  let resources = status.deliver ? payCost(s.resources, status.deliver) : { ...s.resources };
  if (status.reward.resources) {
    const before = resources.ale;
    resources = grant(resources, status.reward.resources);
    if (status.reward.resources.ale) {
      // ale rewards respect storage (same rule as charter/discoveries) but never take ale away
      resources.ale = Math.max(before, Math.min(aleStorage(s), resources.ale));
    }
  }

  let permanentBonuses = s.permanentBonuses;
  const mod = status.reward.modifier;
  if (mod && MODIFIERS[mod] && !permanentBonuses.includes(mod)) {
    permanentBonuses = [...permanentBonuses, mod];
  }

  const orderTiers = isScaling(status.config)
    ? { ...s.orderTiers, [templateId]: (s.orderTiers[templateId] ?? 0) + 1 }
    : s.orderTiers;

  return {
    ...s,
    resources,
    permanentBonuses,
    orderTiers,
    activeOrders: s.activeOrders.filter((o) => o.templateId !== templateId),
    ordersCompleted: [...(s.ordersCompleted ?? []), templateId].slice(-ORDER_HISTORY_CAP),
  };
}

// Reroll one order for a fresh draw (free alternative to the ad reroll).
export function applyOrderReroll(s: GameState, templateId: string, rng: () => number): GameState {
  if (!s.activeOrders.some((o) => o.templateId === templateId)) return s;
  const without = { ...s, activeOrders: s.activeOrders.filter((o) => o.templateId !== templateId) };
  return { ...without, activeOrders: refillOrders(without, rng) };
}
