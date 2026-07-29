import type { Cost, GameState, ResourceId, TradeOffer } from './types';
import {
  SURPLUS,
  TRADE,
  TRADE_TEMPLATES,
  TRADE_TEMPLATE_MAP,
  type TradeTemplate,
} from '../config/trade';
import { canAfford, payCost, productionRates } from './economy';
import { surplusOf } from './reserve';

// Trading Post logic (2026-07-29). Pure; the store wraps these.

let offerSeq = 0;

// Which production rate feeds each resource. productionRates is the same
// selector the forecast panel uses, so a contract is sized against exactly the
// numbers the player can already see — morale, mining method and upgrades all
// included.
function rateFor(s: GameState, resource: ResourceId): number {
  const rates = productionRates(s);
  if (resource === 'stone') return rates.mining;
  if (resource === 'ingot') return rates.smelt;
  if (resource === 'ale') return rates.brew;
  return rates.secondary[resource] ?? 0;
}

// Seconds of production -> a whole number of units, floored so a stalled or
// striking hold is never offered "deliver 2 Stone". The floors are per resource
// because ale, ingots, gold and gems are produced an order of magnitude slower
// than stone and a shared floor would leave them a trickle.
function demandFor(s: GameState, template: TradeTemplate): Cost {
  const demand: Cost = {};
  for (const [rid, seconds] of Object.entries(template.demandSec)) {
    const resource = rid as ResourceId;
    const floor = TRADE.minDemandByResource[resource] ?? TRADE.minDemand;
    demand[resource] = Math.max(floor, Math.ceil(rateFor(s, resource) * (seconds as number)));
  }
  return demand;
}

// Both the demand and the reward are resolved HERE and frozen onto the offer.
// If the player then buys an upgrade the contract simply gets easier; that is
// intended, not a leak — the deal was struck at the rate of the day.
export function generateOffer(s: GameState, template: TradeTemplate, rng: () => number): TradeOffer {
  const [low, high] = template.rewardCrowns;
  return {
    id: `${template.id}-${++offerSeq}`,
    templateId: template.id,
    demand: demandFor(s, template),
    rewardCrowns: Math.round(low + rng() * (high - low)),
    travelSec: template.travelSec,
  };
}

export function drawableTemplates(s: GameState, offers: TradeOffer[]): TradeTemplate[] {
  const taken = new Set(offers.map((o) => o.templateId));
  // The template a caravan is currently out on is also off the board, or
  // collecting would try to redraw a slot that already exists.
  if (s.caravan?.templateId) taken.add(s.caravan.templateId);
  return TRADE_TEMPLATES.filter((t) => t.minDepth <= s.depth && !taken.has(t.id));
}

// Tops the board up to TRADE.offerSlots. Returns the SAME array reference when
// nothing was added, so the per-tick caller does not churn state.
export function refillOffers(s: GameState, rng: () => number): TradeOffer[] {
  const offers = [...s.tradeOffers];
  let added = false;
  while (offers.length < TRADE.offerSlots) {
    const pool = drawableTemplates(s, offers);
    if (pool.length === 0) break;
    const pick = pool[Math.floor(rng() * pool.length) % pool.length];
    offers.push(generateOffer(s, pick, rng));
    added = true;
  }
  return added ? offers : s.tradeOffers;
}

// ---- the caravan ---------------------------------------------------------

export function caravanReady(s: GameState): boolean {
  return s.caravan !== null && s.caravan.remainingSec <= 0;
}

// Goods are handed over NOW. That is the whole shape of the feature: the
// stockpile empties at the moment of the decision, and the reward is a separate
// event later, so a contract is a commitment rather than a swap.
export function acceptOffer(s: GameState, offerId: string, _rng: () => number): GameState {
  if (s.caravan) return s; // one caravan for everything, contracts and surplus alike
  const offer = s.tradeOffers.find((o) => o.id === offerId);
  if (!offer || !canAfford(s.resources, offer.demand)) return s;

  const template = TRADE_TEMPLATE_MAP[offer.templateId];
  return {
    ...s,
    resources: payCost(s.resources, offer.demand),
    caravan: {
      kind: 'contract',
      templateId: offer.templateId,
      offerId: offer.id,
      label: template?.title ?? offer.templateId,
      cargo: offer.demand,
      rewardCrowns: offer.rewardCrowns,
      remainingSec: offer.travelSec,
    },
  };
}

// Wall-clock countdown. Deliberately NOT restored by simulateOffline the way
// activeOrders are: a Royal Order is work still owed and must freeze, a caravan
// is time already bought and should arrive.
export function tickCaravan(s: GameState, dt: number): GameState {
  if (!s.caravan || s.caravan.remainingSec <= 0 || dt <= 0) return s;
  return { ...s, caravan: { ...s.caravan, remainingSec: Math.max(0, s.caravan.remainingSec - dt) } };
}

// Pays out and frees the caravan. For a contract run the offer it came from is
// removed and the board refilled, so exactly that slot is redrawn — the other
// two offers are untouched, because offers do not expire.
export function collectCaravan(s: GameState, rng: () => number): GameState {
  if (!caravanReady(s)) return s;
  const caravan = s.caravan!;

  const collected: GameState = {
    ...s,
    crowns: s.crowns + caravan.rewardCrowns,
    caravan: null,
    tradeOffers: caravan.offerId
      ? s.tradeOffers.filter((o) => o.id !== caravan.offerId)
      : s.tradeOffers,
  };

  return { ...collected, tradeOffers: refillOffers(collected, rng) };
}

// Ship Surplus: same caravan, shorter trip, worse rate. Only stone and ore ship
// in bulk — gold and gems are never liquidated by a single button, because they
// gate late goals and a mis-click there is expensive.
// How much would actually leave on the next surplus run: the free surplus,
// capped by the wagon. Exported so the panel can show the figure before the
// player commits, rather than re-deriving the capacity formula in the UI.
export function surplusShipment(s: GameState, resource: ResourceId): number {
  if (!SURPLUS.shippable.includes(resource)) return 0;
  const capacity = Math.max(
    SURPLUS.cargoMinUnits,
    Math.floor(rateFor(s, resource) * SURPLUS.cargoSec),
  );
  return Math.min(surplusOf(s, resource), capacity);
}

export function shipSurplus(s: GameState, resource: ResourceId): GameState {
  if (s.caravan) return s;
  if (!SURPLUS.shippable.includes(resource)) return s;

  const rate = rateFor(s, resource);
  const units = surplusShipment(s, resource);
  if (units <= 0) return s;

  // How long the hold would take to mine this cargo, priced at the same
  // per-production-second rate contracts use, minus the surplus penalty. A flat
  // per-unit price would drift below contract value as production grows — see
  // the note on SURPLUS.
  const productionSec = rate > 0 ? units / rate : 0;
  // A hold producing nothing has no "seconds of production" to price, so the
  // floor takes over. It is an edge case: a hold with no workers is not playing.
  const crowns = Math.max(
    1,
    Math.round(productionSec * SURPLUS.crownsPerProductionSec * SURPLUS.penalty),
  );

  return {
    ...s,
    resources: { ...s.resources, [resource]: s.resources[resource] - units },
    caravan: {
      kind: 'surplus',
      label: 'Surplus Shipment',
      cargo: { [resource]: units },
      rewardCrowns: crowns,
      remainingSec: SURPLUS.travelSec,
    },
  };
}

export { TRADE_TEMPLATE_MAP };
