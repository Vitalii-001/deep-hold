import { expect, test } from 'vitest';
import { applyDiscoveryChoice, clearInvalidPendingDiscovery, getNextPendingDiscovery } from './discoveries';
import { DISCOVERY_MAP } from '../config/discoveries';
import { BALANCE } from '../config/balance';
import { initialState } from './store';
import type { GameState } from './types';

const NOW = 1_000_000_000;

function state(over: Partial<GameState> = {}): GameState {
  const s = { ...initialState(), ...over };
  s.resources = { ...s.resources, stone: 0 }; // measure discovery grants from zero
  return s;
}

function option(discoveryId: string, optionId: string) {
  const d = DISCOVERY_MAP[discoveryId];
  return { discovery: d, option: d.options.find((o) => o.id === optionId)! };
}

test('no discovery pending above the first trigger depth', () => {
  expect(getNextPendingDiscovery(state({ depth: 24.9 }))).toBeNull();
});

test('reaching 25 m queues the Cold Spring', () => {
  expect(getNextPendingDiscovery(state({ depth: 25 }))!.id).toBe('coldSpring');
});

test('clearInvalidPendingDiscovery leaves a real pending id untouched', () => {
  const s = state({ pendingDiscoveryId: 'coldSpring' });
  expect(clearInvalidPendingDiscovery(s)).toBe(s); // same reference: no-op
});

test('clearInvalidPendingDiscovery drops a dangling id (removed content)', () => {
  // regression: a discovery id that no longer exists in config must not wedge
  // the modal chain shut forever (Settings/King's Hall check this field first)
  const s = state({ pendingDiscoveryId: 'someRemovedDiscovery' });
  expect(clearInvalidPendingDiscovery(s).pendingDiscoveryId).toBeNull();
});

test('clearInvalidPendingDiscovery leaves no-pending state untouched', () => {
  const s = state({ pendingDiscoveryId: null });
  expect(clearInvalidPendingDiscovery(s)).toBe(s);
});

test('only one discovery is pending at a time', () => {
  const s = state({ depth: 60, pendingDiscoveryId: 'coldSpring' });
  expect(getNextPendingDiscovery(s)).toBeNull();
});

test('seen discoveries are skipped; the next shallowest unseen one queues', () => {
  const s = state({ depth: 60, discoveriesSeen: ['coldSpring'] });
  expect(getNextPendingDiscovery(s)!.id).toBe('mushroomNook');
});

test('choice applies the gain, records itself and clears pending', () => {
  const s = state({ depth: 200, pendingDiscoveryId: 'goldenDoor' });
  const { discovery, option: opt } = option('goldenDoor', 'seal');
  const next = applyDiscoveryChoice(s, discovery, opt, NOW);
  expect(next.resources.gold).toBe(20);
  expect(next.discoveriesSeen).toEqual(['goldenDoor']);
  expect(next.discoveryChoices).toEqual({ goldenDoor: 'seal' });
  expect(next.pendingDiscoveryId).toBeNull();
  expect(next.caveInUntil).toBe(0); // seal carries no risk
});

test('choices are one-time: a resolved discovery cannot be re-applied', () => {
  const s = state({ depth: 200, pendingDiscoveryId: 'goldenDoor' });
  const { discovery, option: opt } = option('goldenDoor', 'pry');
  const once = applyDiscoveryChoice(s, discovery, opt, NOW, () => 1);
  expect(applyDiscoveryChoice(once, discovery, opt, NOW, () => 1)).toBe(once);
  // even if pending were forced back on, the seen guard holds
  const forced = { ...once, pendingDiscoveryId: 'goldenDoor' };
  expect(applyDiscoveryChoice(forced, discovery, opt, NOW, () => 1)).toBe(forced);
});

test('risky choice can trigger a cave-in', () => {
  const s = state({ depth: 200, pendingDiscoveryId: 'goldenDoor' });
  const { discovery, option: opt } = option('goldenDoor', 'pry');
  const hit = applyDiscoveryChoice(s, discovery, opt, NOW, () => 0);
  expect(hit.resources.gold).toBe(50);
  expect(hit.caveInUntil).toBe(NOW + BALANCE.dig.caveIn.stunSec * 1000);
  const miss = applyDiscoveryChoice(s, discovery, opt, NOW, () => 1);
  expect(miss.caveInUntil).toBe(0);
});

test('costed option requires affordability and pays the cost', () => {
  const s = state({ depth: 80, pendingDiscoveryId: 'ironShrine' });
  const { discovery, option: opt } = option('ironShrine', 'offering');
  s.resources.stone = 10; // cannot afford the 30-stone offering
  expect(applyDiscoveryChoice(s, discovery, opt, NOW)).toBe(s);
  s.resources.stone = 50;
  const next = applyDiscoveryChoice(s, discovery, opt, NOW);
  expect(next.resources.stone).toBe(20);
  expect(next.resources.ingot).toBe(5);
  expect(next.permanentBonuses).toContain('ancientKnowledge');
});

test('discovery choices can grant permanent modifiers', () => {
  const s = state({ depth: 130, pendingDiscoveryId: 'clanBanner' });
  const { discovery, option: opt } = option('clanBanner', 'hang');
  const next = applyDiscoveryChoice(s, discovery, opt, NOW);
  expect(next.resources.stone).toBe(150);
  expect(next.permanentBonuses).toContain('clanHonor');
});

test('ale gains are capped by storage', () => {
  const s = state({ depth: 30, pendingDiscoveryId: 'coldSpring' });
  s.resources.ale = 40; // storage 50 with no brewery
  const { discovery, option: opt } = option('coldSpring', 'pipe');
  const next = applyDiscoveryChoice(s, discovery, opt, NOW);
  expect(next.resources.ale).toBe(50);
});

test('a choice for the wrong pending discovery is ignored', () => {
  const s = state({ depth: 30, pendingDiscoveryId: 'coldSpring' });
  const { discovery, option: opt } = option('goldenDoor', 'seal');
  expect(applyDiscoveryChoice(s, discovery, opt, NOW)).toBe(s);
});
