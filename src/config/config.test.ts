import { expect, test } from 'vitest';
import { LAYERS, layerAtDepth } from './layers';
import { MILESTONES } from './milestones';
import { UPGRADE_LIST, UPGRADES } from './upgrades';
import { WORKERS } from './workers';
import { BUILDINGS } from './buildings';
import { CHARTER, CHARTER_GOAL_COUNT, findCharterGoal } from './charter';
import { MINING_METHODS } from './miningMethods';
import { INTRO_BEATS, INTRO_CTA, INTRO_SPEAKER } from './intro';
import { DISCOVERIES, DISCOVERY_MAP } from './discoveries';
import { OFFLINE_BONUSES } from './offlineBonuses';
import { ORDERS, ORDER_MAP } from './orders';
import { isScaling } from '../game/orders';
import { BALANCE } from './balance';
import { FINDS, LAYER_SET_BONUSES } from './finds';
import { initialState } from '../game/store';

const RESOURCE_IDS = ['stone', 'ore', 'ingot', 'gold', 'gem', 'ale'];

test('layers start at 0, sorted by depth, with valid hardness/hazard/yields', () => {
  expect(LAYERS[0].depth).toBe(0);
  for (let i = 1; i < LAYERS.length; i++) {
    expect(LAYERS[i].depth).toBeGreaterThan(LAYERS[i - 1].depth);
  }
  expect(LAYERS).toHaveLength(10);
  for (const l of LAYERS) {
    expect(l.hardness).toBeGreaterThanOrEqual(1);
    expect(l.hazard).toBeGreaterThan(0);
    for (const key of Object.keys(l.baseYield)) expect(RESOURCE_IDS).toContain(key);
  }
});

test('mining methods: balanced is the neutral baseline, bulk carries the risk', () => {
  expect(MINING_METHODS.balanced).toMatchObject({ stoneMult: 1, secondaryMult: 1, digMult: 1, aleMult: 1, caveInMult: 0 });
  expect(MINING_METHODS.selective.secondaryMult).toBeGreaterThan(1);
  expect(MINING_METHODS.selective.caveInMult).toBe(0);
  expect(MINING_METHODS.bulk.caveInMult).toBeGreaterThan(0);
  expect(MINING_METHODS.bulk.aleMult).toBeGreaterThan(1);
});

test('layerAtDepth picks the deepest layer at or above the given depth', () => {
  expect(layerAtDepth(0).id).toBe('dirt');
  expect(layerAtDepth(24.9).id).toBe('dirt');
  expect(layerAtDepth(25).id).toBe('stone');
  expect(layerAtDepth(99999).id).toBe('ruins');
});

test('milestones are sorted, unique, and grant a production bonus', () => {
  const ids = MILESTONES.map((m) => m.id);
  expect(new Set(ids).size).toBe(ids.length);
  for (let i = 1; i < MILESTONES.length; i++) {
    expect(MILESTONES[i].depth).toBeGreaterThan(MILESTONES[i - 1].depth);
  }
  for (const m of MILESTONES) expect(m.mult).toBeGreaterThan(1);
});

test('spec requires 20-25 upgrades with unique ids and valid costs', () => {
  expect(UPGRADE_LIST.length).toBeGreaterThanOrEqual(20);
  expect(UPGRADE_LIST.length).toBeLessThanOrEqual(25);
  const ids = UPGRADE_LIST.map((u) => u.id);
  expect(new Set(ids).size).toBe(ids.length);
  for (const u of UPGRADE_LIST) {
    // Every upgrade must actually do something: a stat multiplier, or an
    // additive offline bonus. Neither means a purchase that changes nothing.
    if (u.stat === undefined) {
      expect(u.mult).toBeUndefined();
      expect(OFFLINE_BONUSES[u.id]).toBeGreaterThan(0);
    } else {
      expect(u.mult).toBeGreaterThan(1);
    }
    for (const key of Object.keys(u.cost)) expect(RESOURCE_IDS).toContain(key);
    expect(UPGRADES[u.id]).toBe(u);
  }
});

test('offline bonuses are additive points that land exactly on the ceiling', () => {
  const sum = Object.values(OFFLINE_BONUSES).reduce((a, b) => a + b, 0);
  // Equality is the strong form of the "never above the live rate" invariant:
  // it also pins "a full set wastes nothing", which the balance split relies on.
  expect(BALANCE.offline.baseRate + sum).toBeCloseTo(BALANCE.offline.maxRate);
  for (const v of Object.values(OFFLINE_BONUSES)) expect(v).toBeGreaterThan(0);
});

test('intro is three well-formed beats spoken by the Royal Steward', () => {
  expect(INTRO_SPEAKER).toBe('Royal Steward');
  expect(INTRO_BEATS.length).toBe(3);
  const ids = INTRO_BEATS.map((b) => b.id);
  expect(new Set(ids).size).toBe(ids.length);
  for (const b of INTRO_BEATS) {
    expect(b.icon.length).toBeGreaterThan(0);
    expect(b.title.length).toBeGreaterThan(0);
    expect(b.body.length).toBeGreaterThan(0);
  }
  expect(INTRO_CTA.length).toBeGreaterThan(0);
});

test('charter has unique goal ids, positive targets and valid rewards', () => {
  const s = initialState();
  const ids = CHARTER.flatMap((ch) => ch.goals.map((g) => g.id));
  expect(new Set(ids).size).toBe(ids.length);
  expect(ids.length).toBe(CHARTER_GOAL_COUNT);
  for (const ch of CHARTER) {
    expect(ch.goals.length).toBeGreaterThan(0);
    for (const key of Object.keys(ch.reward ?? {})) expect(RESOURCE_IDS).toContain(key);
    for (const g of ch.goals) {
      const { current, target } = g.progress(s);
      expect(target).toBeGreaterThan(0);
      expect(current).toBeGreaterThanOrEqual(0);
      for (const key of Object.keys(g.reward ?? {})) expect(RESOURCE_IDS).toContain(key);
      expect(findCharterGoal(g.id)!.goal).toBe(g);
    }
  }
  expect(findCharterGoal('no-such-goal')).toBeNull();
});

test('discoveries are unique, depth-sorted, with valid options', () => {
  const ids = DISCOVERIES.map((d) => d.id);
  expect(new Set(ids).size).toBe(ids.length);
  for (let i = 1; i < DISCOVERIES.length; i++) {
    expect(DISCOVERIES[i].depth).toBeGreaterThan(DISCOVERIES[i - 1].depth);
  }
  for (const d of DISCOVERIES) {
    expect(DISCOVERY_MAP[d.id]).toBe(d);
    expect(d.options.length).toBeGreaterThanOrEqual(2);
    const optIds = d.options.map((o) => o.id);
    expect(new Set(optIds).size).toBe(optIds.length);
    for (const o of d.options) {
      for (const key of Object.keys(o.gain ?? {})) expect(RESOURCE_IDS).toContain(key);
      for (const key of Object.keys(o.cost ?? {})) expect(RESOURCE_IDS).toContain(key);
      if (o.caveInChance !== undefined) {
        expect(o.caveInChance).toBeGreaterThan(0);
        expect(o.caveInChance).toBeLessThanOrEqual(1);
      }
      expect(o.toast.length).toBeGreaterThan(0);
    }
  }
});

test('workers and buildings have valid costs and growth', () => {
  for (const w of Object.values(WORKERS)) {
    expect(w.costGrowth).toBeGreaterThan(1);
    expect(w.baseRate).toBeGreaterThan(0);
    for (const key of Object.keys(w.baseCost)) expect(RESOURCE_IDS).toContain(key);
  }
  expect(Object.keys(BUILDINGS)).toHaveLength(7);
  for (const b of Object.values(BUILDINGS)) {
    expect(b.costGrowth).toBeGreaterThan(1);
    expect(b.maxLevel).toBeGreaterThan(0);
    for (const key of Object.keys(b.baseCost)) expect(RESOURCE_IDS).toContain(key);
  }
});

test('order ids are unique and ORDER_MAP round-trips', () => {
  const ids = ORDERS.map((o) => o.id);
  expect(new Set(ids).size).toBe(ids.length);
  for (const o of ORDERS) expect(ORDER_MAP[o.id]).toBe(o);
});

test('a delivery order ships less than the work it asks for', () => {
  for (const o of ORDERS) {
    if (!o.deliver) continue;
    const entries = Object.entries(o.deliver);
    // One resource only: deliver has to line up with the goal's single metric,
    // and both scale off the same tier factor.
    expect(entries).toHaveLength(1);
    const [rid, amount] = entries[0];
    expect(RESOURCE_IDS).toContain(rid);
    // Deliver must sit BELOW the production target. They are two axes now: the
    // goal says how much work the order takes, deliver says what handing it in
    // costs. Equal numbers would charge the player twice for the same stone.
    expect(o.goal.kind).toBe('liveDelta');
    if (o.goal.kind === 'liveDelta') expect(amount).toBeLessThan(o.goal.target);
  }
});

test('scaling and modifier rewards are disjoint, one sink per resource', () => {
  const scaling = ORDERS.filter(isScaling);
  for (const o of scaling) {
    expect(o.reward.modifier).toBeUndefined();
    expect(o.reward.resources).toBeDefined();
  }
  const sunk = scaling.map((o) => Object.keys(o.deliver!)[0]).sort();
  expect(sunk).toEqual(['ale', 'gem', 'gold', 'ingot', 'ore', 'stone']);
});

test('a fresh game has already passed every milestone at or above the start depth', () => {
  const s = initialState();
  const behind = MILESTONES.filter((m) => m.depth <= BALANCE.dig.startDepthM);
  // The mine opens on an abandoned shaft already dug to startDepthM, so these
  // are history before the player touches anything. Leaving them unseeded makes
  // the first tick award them, which reads as a reward for doing nothing.
  expect(behind.length).toBeGreaterThan(0); // guards the test against a config change
  for (const m of behind) expect(s.milestonesReached).toContain(m.id);
});

test('a fresh game has not been given any milestone it has not reached', () => {
  const s = initialState();
  for (const id of s.milestonesReached) {
    const m = MILESTONES.find((x) => x.id === id);
    expect(m).toBeDefined();
    expect(m!.depth).toBeLessThanOrEqual(BALANCE.dig.startDepthM);
  }
});

test('every layer that holds finds has exactly one set bonus', () => {
  const layersWithFinds = [...new Set(FINDS.map((f) => f.layerId))];
  expect(layersWithFinds.length).toBeGreaterThan(0);
  for (const layerId of layersWithFinds) {
    expect(LAYER_SET_BONUSES.filter((b) => b.layerId === layerId)).toHaveLength(1);
  }
});

test('no set bonus points at a layer with no finds to collect', () => {
  for (const bonus of LAYER_SET_BONUSES) {
    expect(FINDS.some((f) => f.layerId === bonus.layerId)).toBe(true);
  }
});

test('every set bonus pulls one of the three levers economy.ts reads', () => {
  // Widening LayerSetBonusConfig would mean touching economy.ts, which the
  // Collection plan deliberately does not do — so a bonus that pulls nothing is
  // a config typo that would otherwise sit there doing exactly nothing.
  for (const bonus of LAYER_SET_BONUSES) {
    const pulls =
      (bonus.stat !== undefined && bonus.statMult !== undefined) ||
      bonus.aleStorageMult !== undefined ||
      bonus.surveySpeedMult !== undefined;
    expect(pulls).toBe(true);
  }
});
