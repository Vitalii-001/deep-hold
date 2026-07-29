import { expect, test } from 'vitest';
import {
  acceptOffer,
  caravanReady,
  collectCaravan,
  generateOffer,
  refillOffers,
  shipSurplus,
  tickCaravan,
} from './trade';
import { TRADE, TRADE_TEMPLATE_MAP } from '../config/trade';
import { productionRates } from './economy';
import { initialState } from './store';
import type { GameState } from './types';

function hold(over: Partial<GameState> = {}): GameState {
  const s = { ...initialState(), depth: 200, ...over };
  s.workers = { miner: 10, smith: 2, brewer: 2, scout: 0 };
  s.buildings = { ...s.buildings, mineShaft: 4, smelter: 2, brewery: 2, tradingPost: 1 };
  s.resources = { ...s.resources, ale: 300, ore: 500 };
  return s;
}

// Three offers the test hold can actually pay for. refillOffers picks at
// random, and at 200 m the pool includes gold and ale contracts this hold has
// no stock for — which is a fine thing for the game and a terrible thing for a
// test that needs to accept one.
function stoneAndOreBoard(s: GameState) {
  return [
    generateOffer(s, TRADE_TEMPLATE_MAP.masonsGuild, () => 0.5),
    generateOffer(s, TRADE_TEMPLATE_MAP.roadWorks, () => 0.5),
    generateOffer(s, TRADE_TEMPLATE_MAP.ironmongers, () => 0.5),
  ];
}

test('a contract asks for roughly its stated minutes of production', () => {
  const s = hold();
  const offer = generateOffer(s, TRADE_TEMPLATE_MAP.masonsGuild, () => 0.5);
  // demandSec.stone is 300, so the ask is five minutes of the CURRENT rate.
  const expected = Math.ceil(productionRates(s).mining * 300);
  expect(offer.demand.stone).toBe(expected);
  expect(Number.isInteger(offer.demand.stone)).toBe(true);
});

test('a faster hold is asked for more, so a contract stays five minutes of work', () => {
  const slow = generateOffer(hold(), TRADE_TEMPLATE_MAP.masonsGuild, () => 0.5);
  const fastState = hold();
  fastState.workers = { ...fastState.workers, miner: 40 };
  const fast = generateOffer(fastState, TRADE_TEMPLATE_MAP.masonsGuild, () => 0.5);
  expect(fast.demand.stone!).toBeGreaterThan(slow.demand.stone!);
});

test('rewards land inside the template band and are whole Crowns', () => {
  const s = hold();
  for (const r of [0, 0.5, 0.999]) {
    const offer = generateOffer(s, TRADE_TEMPLATE_MAP.masonsGuild, () => r);
    expect(offer.rewardCrowns).toBeGreaterThanOrEqual(8);
    expect(offer.rewardCrowns).toBeLessThanOrEqual(10);
    expect(Number.isInteger(offer.rewardCrowns)).toBe(true);
  }
});

test('a multi-resource contract sizes each resource off its own rate', () => {
  const s = hold();
  const offer = generateOffer(s, TRADE_TEMPLATE_MAP.brewersExchange, () => 0.5);
  expect(offer.demand.ale).toBeGreaterThan(0);
  expect(offer.demand.stone).toBeGreaterThan(0);
  // ale is brewed far slower than stone is mined, so the ale ask is smaller
  expect(offer.demand.ale!).toBeLessThan(offer.demand.stone!);
});

test('a stalled hold still gets a takeable contract, not "deliver 2 stone"', () => {
  const idle = hold();
  idle.workers = { miner: 0, smith: 0, brewer: 0, scout: 0 };
  const offer = generateOffer(idle, TRADE_TEMPLATE_MAP.masonsGuild, () => 0.5);
  expect(offer.demand.stone).toBe(TRADE.minDemand);
});

test('the slow resources have their own floors, not the shared one', () => {
  const idle = hold();
  idle.workers = { miner: 0, smith: 0, brewer: 0, scout: 0 };
  const forge = generateOffer(idle, TRADE_TEMPLATE_MAP.forgeContract, () => 0.5);
  expect(forge.demand.ingot).toBe(TRADE.minDemandByResource.ingot);
});

test('the board fills to three and never repeats a template', () => {
  const offers = refillOffers(hold(), () => 0.5);
  expect(offers).toHaveLength(TRADE.offerSlots);
  expect(new Set(offers.map((o) => o.templateId)).size).toBe(TRADE.offerSlots);
});

test('every offer carries a unique id, so a redraw cannot collide', () => {
  const offers = refillOffers(hold(), () => 0.5);
  const again = refillOffers({ ...hold(), tradeOffers: [] }, () => 0.5);
  const ids = [...offers, ...again].map((o) => o.id);
  expect(new Set(ids).size).toBe(ids.length);
});

test('templates above the hold depth are not offered', () => {
  const shallow = hold({ depth: 80 });
  for (const o of refillOffers(shallow, () => 0.5)) {
    expect(TRADE_TEMPLATE_MAP[o.templateId].minDepth).toBeLessThanOrEqual(80);
  }
});

test('a full board is returned by the same reference', () => {
  const s = hold();
  const filled = refillOffers(s, () => 0.5);
  const withBoard = { ...s, tradeOffers: filled };
  expect(refillOffers(withBoard, () => 0.5)).toBe(filled);
});

test('accepting a contract takes the goods now and sends the caravan', () => {
  const s = hold();
  s.resources = { ...s.resources, stone: 50_000 };
  const offers = refillOffers(s, () => 0);
  const board = { ...s, tradeOffers: offers };
  const contract = offers.find((o) => o.demand.stone)!;

  const sent = acceptOffer(board, contract.id, () => 0.5);
  expect(sent.resources.stone).toBe(50_000 - contract.demand.stone!);
  expect(sent.caravan?.remainingSec).toBe(contract.travelSec);
  expect(sent.caravan?.rewardCrowns).toBe(contract.rewardCrowns);
  expect(sent.caravan?.kind).toBe('contract');
});

test('a contract that cannot be paid for is refused', () => {
  const s = hold();
  s.resources = { ...s.resources, stone: 0, ore: 0, ale: 0 };
  const offers = refillOffers(s, () => 0);
  const board = { ...s, tradeOffers: offers };
  expect(acceptOffer(board, offers[0].id, () => 0.5).caravan).toBeNull();
});

test('the caravan slot is exclusive: no second run while one is out', () => {
  const s = hold();
  s.resources = { ...s.resources, stone: 90_000, ore: 90_000 };
  const board = { ...s, tradeOffers: stoneAndOreBoard(s) };
  const first = acceptOffer(board, board.tradeOffers[0].id, () => 0.5);
  expect(first.caravan).not.toBeNull();
  const second = acceptOffer(first, board.tradeOffers[1].id, () => 0.5);
  expect(second).toBe(first); // untouched: nothing taken twice
});

test('collecting pays whole Crowns and redraws only the slot it came from', () => {
  const s = hold();
  s.resources = { ...s.resources, stone: 90_000, ore: 90_000 };
  const offers = stoneAndOreBoard(s);
  const board = { ...s, tradeOffers: offers };
  const sent = acceptOffer(board, offers[0].id, () => 0.5);
  const arrived = tickCaravan(sent, sent.caravan!.remainingSec);
  expect(caravanReady(arrived)).toBe(true);

  const collected = collectCaravan(arrived, () => 0.5);
  expect(collected.crowns).toBe(s.crowns + sent.caravan!.rewardCrowns);
  expect(Number.isInteger(collected.crowns)).toBe(true);
  expect(collected.caravan).toBeNull();
  expect(collected.tradeOffers).toHaveLength(TRADE.offerSlots);
  // the two untouched offers survive verbatim — offers do not expire
  expect(collected.tradeOffers.map((o) => o.id)).toEqual(
    expect.arrayContaining([offers[1].id, offers[2].id]),
  );
  expect(collected.tradeOffers.map((o) => o.id)).not.toContain(offers[0].id);
});

test('collecting early pays nothing and keeps the caravan out', () => {
  const s = hold();
  s.resources = { ...s.resources, stone: 90_000 };
  const offers = stoneAndOreBoard(s);
  const sent = acceptOffer({ ...s, tradeOffers: offers }, offers[0].id, () => 0.5);
  const halfway = tickCaravan(sent, 10);
  expect(collectCaravan(halfway, () => 0.5)).toBe(halfway);
});

test('ship surplus respects the reserve, the cargo cap, and pays whole Crowns', () => {
  const s = hold();
  s.resources = { ...s.resources, stone: 2300 };
  s.activeOrders = [
    { templateId: 'wallStone', remainingSec: 300, tier: 0, target: 800, progress: 0 },
  ];
  const shipped = shipSurplus(s, 'stone');
  // reserve is wallStone's 500 deliver; surplus 1800, capped at 1000
  // capacity is 180 s of the hold’s stone rate, floored at cargoMinUnits
  const shippedUnits = s.resources.stone - shipped.resources.stone;
  expect(shippedUnits).toBeGreaterThan(0);
  expect(shippedUnits).toBeLessThanOrEqual(1800); // 2300 held, 500 reserved
  expect(shipped.caravan?.kind).toBe('surplus');
  expect(Number.isInteger(shipped.caravan!.rewardCrowns)).toBe(true);
  expect(shipped.caravan!.rewardCrowns).toBeGreaterThan(0);
});

test('gold and gems never ship in bulk', () => {
  const s = hold();
  s.resources = { ...s.resources, gold: 900, gem: 90 };
  expect(shipSurplus(s, 'gold')).toBe(s);
  expect(shipSurplus(s, 'gem')).toBe(s);
});

test('surplus is refused while the caravan is out, and when there is none to ship', () => {
  const s = hold();
  s.resources = { ...s.resources, stone: 3000 };
  const busy = shipSurplus(s, 'stone');
  expect(shipSurplus(busy, 'stone')).toBe(busy); // one caravan for everything

  const bare = hold();
  bare.resources = { ...bare.resources, stone: 0 };
  expect(shipSurplus(bare, 'stone')).toBe(bare);
});

test('a surplus run pays less per unit than a contract, at ANY production rate', () => {
  // Ship Surplus is the pressure valve, never the better deal — and it has to
  // stay that way as the hold grows. A flat per-unit surplus price fails this:
  // contract value per unit falls as output rises, so a fixed rate overtakes
  // it. Both sides are priced per production-second precisely so this holds.
  for (const miners of [10, 40, 200]) {
    const s = hold();
    s.workers = { ...s.workers, miner: miners };
    s.resources = { ...s.resources, stone: 500_000 };

    const contract = generateOffer(s, TRADE_TEMPLATE_MAP.masonsGuild, () => 0.5);
    const contractPerUnit = contract.rewardCrowns / contract.demand.stone!;

    const shipped = shipSurplus(s, 'stone');
    const units = s.resources.stone - shipped.resources.stone;
    const surplusPerUnit = shipped.caravan!.rewardCrowns / units;

    expect(surplusPerUnit).toBeLessThan(contractPerUnit);
  }
});
