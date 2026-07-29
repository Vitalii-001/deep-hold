import { beforeEach, expect, test, vi } from 'vitest';
import { clearSave, hasMeaningfulProgress, loadGame, saveGame, SAVE_KEY } from './save';
import { initialState } from './store';

const mem = new Map<string, string>();
vi.stubGlobal('localStorage', {
  getItem: (k: string) => mem.get(k) ?? null,
  setItem: (k: string, v: string) => void mem.set(k, String(v)),
  removeItem: (k: string) => void mem.delete(k),
  clear: () => mem.clear(),
});

beforeEach(() => mem.clear());

test('roundtrip preserves game state', () => {
  const s = initialState();
  s.resources.stone = 123.45;
  s.workers.miner = 3;
  s.depth = 77;
  s.upgrades = ['sharpPicks'];
  saveGame(s, 5000);
  const loaded = loadGame();
  expect(loaded).not.toBeNull();
  expect(loaded!.savedAt).toBe(5000);
  expect(loaded!.state.resources.stone).toBeCloseTo(123.45);
  expect(loaded!.state.workers.miner).toBe(3);
  expect(loaded!.state.upgrades).toEqual(['sharpPicks']);
});

test('save strips non-GameState keys (store actions)', () => {
  const dirty = { ...initialState(), clickMine: () => {}, extraJunk: 42 };
  saveGame(dirty as never, 1);
  const raw = JSON.parse(mem.get(SAVE_KEY)!);
  expect(raw.state.clickMine).toBeUndefined();
  expect(raw.state.extraJunk).toBeUndefined();
});

test('missing or corrupt save returns null', () => {
  expect(loadGame()).toBeNull();
  mem.set(SAVE_KEY, 'not json {{{');
  expect(loadGame()).toBeNull();
});

test('future/unknown version returns null', () => {
  mem.set(SAVE_KEY, JSON.stringify({ version: 999, savedAt: 1, state: initialState() }));
  expect(loadGame()).toBeNull();
  mem.set(SAVE_KEY, JSON.stringify({ version: 0, savedAt: 1, state: initialState() }));
  expect(loadGame()).toBeNull();
});

test('v1 save migrates through the whole chain to the current version', () => {
  const v1 = { version: 1, savedAt: 7, state: { depth: 42, workers: { miner: 2 } } };
  mem.set(SAVE_KEY, JSON.stringify(v1));
  const loaded = loadGame();
  expect(loaded).not.toBeNull();
  expect(loaded!.state.depth).toBe(42);
  expect(loaded!.state.workers.miner).toBe(2);
  expect(loaded!.state.playedSec).toBe(0); // v2
  expect(loaded!.state.brewMode).toBe('thin'); // v3
  expect(loaded!.state.feastUntilSec).toBe(0);
  expect(loaded!.state.miningMethod).toBe('balanced'); // v4
  expect(loaded!.state.surveyProgress).toEqual({});
  expect(loaded!.state.permanentBonuses).toEqual([]); // v5
  expect(loaded!.state.activeOrders).toEqual([]);
  expect(loaded!.state.ordersCompleted).toEqual([]); // v6
  expect(loaded!.state.expeditions).toEqual([]);
  expect(loaded!.state.trophiesEarned).toEqual([]); // v7
  expect(loaded!.state.artifactsFound).toEqual([]);
  expect(loaded!.state.displayedArtifacts).toEqual([]);
  expect(loaded!.state.newAwards).toEqual([]);
  expect(loaded!.state.records.totalAleBrewed).toBe(0);
});

test('v4 migration maps old digMode: reckless players keep their risk appetite', () => {
  const v1 = { version: 1, savedAt: 7, state: { depth: 42, digMode: 'reckless' } };
  mem.set(SAVE_KEY, JSON.stringify(v1));
  const loaded = loadGame();
  expect(loaded!.state.miningMethod).toBe('bulk');
  expect('digMode' in (loaded!.state as unknown as Record<string, unknown>)).toBe(false);
});

test('current-version roundtrip preserves playedSec', () => {
  const s = initialState();
  s.playedSec = 1234.5;
  s.records.totalAleBrewed = 77;
  s.records.bestOfflineYield = { stone: 120 };
  saveGame(s, 1);
  const loaded = loadGame()!.state;
  expect(loaded.playedSec).toBeCloseTo(1234.5);
  expect(loaded.records.totalAleBrewed).toBe(77);
  expect(loaded.records.bestOfflineYield.stone).toBe(120);
});

test('old save missing new fields is filled from initialState', () => {
  const partial = { version: 1, savedAt: 1, state: { depth: 42, resources: { stone: 10 } } };
  mem.set(SAVE_KEY, JSON.stringify(partial));
  const loaded = loadGame();
  expect(loaded!.state.depth).toBe(42);
  expect(loaded!.state.resources.stone).toBe(10);
  expect(loaded!.state.resources.ale).toBe(20); // filled from initialState
  expect(loaded!.state.miningMethod).toBe('balanced');
});

test('clearSave removes the entry', () => {
  saveGame(initialState(), 1);
  clearSave();
  expect(loadGame()).toBeNull();
});

test('charter and discovery fields roundtrip and default safely for old saves', () => {
  const s = initialState();
  s.charterGoalsDone = ['c1-gatherStone'];
  s.discoveriesSeen = ['coldSpring'];
  s.discoveryChoices = { coldSpring: 'pipe' };
  s.pendingDiscoveryId = 'mushroomNook';
  saveGame(s, 1);
  const loaded = loadGame()!.state;
  expect(loaded.charterGoalsDone).toEqual(['c1-gatherStone']);
  expect(loaded.discoveriesSeen).toEqual(['coldSpring']);
  expect(loaded.discoveryChoices).toEqual({ coldSpring: 'pipe' });
  expect(loaded.pendingDiscoveryId).toBe('mushroomNook');

  mem.clear();
  mem.set(SAVE_KEY, JSON.stringify({ version: 1, savedAt: 1, state: { depth: 300 } }));
  const old = loadGame()!.state;
  expect(old.charterGoalsDone).toEqual([]);
  expect(old.discoveriesSeen).toEqual([]);
  expect(old.discoveryChoices).toEqual({});
  expect(old.pendingDiscoveryId).toBeNull();
});

test('hasMeaningfulProgress: fresh state is false, any progress axis is true', () => {
  expect(hasMeaningfulProgress(initialState())).toBe(false);
  const dug = initialState();
  dug.depth += 1; // deeper than the fresh starting shaft
  expect(hasMeaningfulProgress(dug)).toBe(true);
  const hired = initialState();
  hired.workers.brewer = 1;
  expect(hasMeaningfulProgress(hired)).toBe(true);
  const built = initialState();
  built.buildings.temple = 1;
  expect(hasMeaningfulProgress(built)).toBe(true);
  const upgraded = initialState();
  upgraded.upgrades = ['sharpPicks'];
  expect(hasMeaningfulProgress(upgraded)).toBe(true);
});

test('onboarding roundtrips; old saves with progress skip the intro', () => {
  // explicit onboarding is preserved as-is
  const s = initialState();
  s.onboarding = { introSeen: true };
  saveGame(s, 1);
  expect(loadGame()!.state.onboarding.introSeen).toBe(true);

  // old save (no onboarding field) with progress: intro treated as seen
  mem.clear();
  mem.set(SAVE_KEY, JSON.stringify({ version: 1, savedAt: 1, state: { depth: 300 } }));
  expect(loadGame()!.state.onboarding.introSeen).toBe(true);

  // old save with no progress at all: intro still shows
  mem.clear();
  mem.set(SAVE_KEY, JSON.stringify({ version: 1, savedAt: 1, state: { muted: true } }));
  expect(loadGame()!.state.onboarding.introSeen).toBe(false);
});

test('v8 migration credits the in-flight haul and drops the cart fields', () => {
  const v7 = {
    version: 7,
    savedAt: 3,
    state: {
      resources: { stone: 100, ore: 5, ingot: 0, gold: 0, gem: 0, ale: 20 },
      cartBuffer: { stone: 12, ore: 3 },
      cart: { phase: 'up', phaseLeftSec: 2, tripDepth: 80, load: { stone: 30, gold: 1 }, lastDelivery: null },
    },
  };
  mem.set(SAVE_KEY, JSON.stringify(v7));
  const loaded = loadGame()!.state as unknown as Record<string, unknown>;
  const res = loaded.resources as Record<string, number>;
  expect(res.stone).toBeCloseTo(142); // 100 + 12 at the face + 30 on the cart
  expect(res.ore).toBeCloseTo(8);
  expect(res.gold).toBeCloseTo(1);
  expect('cart' in loaded).toBe(false);
  expect('cartBuffer' in loaded).toBe(false);
});

test('v8 migration tolerates a save with no cart fields at all', () => {
  mem.set(SAVE_KEY, JSON.stringify({ version: 7, savedAt: 3, state: { depth: 55 } }));
  const loaded = loadGame()!.state;
  expect(loaded.depth).toBe(55);
  expect(loaded.resources.stone).toBe(15); // filled from initialState
});

test('tutorialDone roundtrips and defaults to [] for old saves', () => {
  const s = initialState();
  s.tutorialDone = ['clickMine', 'hireMiner'];
  saveGame(s, 1);
  expect(loadGame()!.state.tutorialDone).toEqual(['clickMine', 'hireMiner']);

  mem.clear();
  mem.set(SAVE_KEY, JSON.stringify({ version: 1, savedAt: 1, state: { depth: 300 } }));
  expect(loadGame()!.state.tutorialDone).toEqual([]);
});


test('v9 migration stamps tier onto the board and defaults orderTiers', () => {
  const v8 = {
    version: 8,
    savedAt: 3,
    state: { depth: 150, activeOrders: [{ templateId: 'wallStone', remainingSec: 42 }] },
  };
  mem.set(SAVE_KEY, JSON.stringify(v8));
  const loaded = loadGame()!.state;
  // v8 climbs the whole chain, so v10 stamps target/progress on the way past.
  expect(loaded.activeOrders).toEqual([
    { templateId: 'wallStone', remainingSec: 42, tier: 0, target: 800, progress: 0 },
  ]);
  expect(loaded.orderTiers).toEqual({});
});

test('v9 orders are migrated with a target and zeroed progress', () => {
  const v9 = {
    version: 9,
    savedAt: 1,
    state: {
      depth: 300,
      resources: { stone: 0, ore: 0, ingot: 0, gold: 340, gem: 0, ale: 20 },
      activeOrders: [
        { templateId: 'wallStone', remainingSec: 120, tier: 0 },
        { templateId: 'pushDeep', remainingSec: 300, tier: 0 },
      ],
    },
  };
  mem.set(SAVE_KEY, JSON.stringify(v9));
  const loaded = loadGame()!.state;
  for (const o of loaded.activeOrders) {
    expect(o.target).toBeGreaterThan(0);
    expect(o.progress).toBe(0);
  }
  // The in-flight timer is untouched by the migration.
  expect(loaded.activeOrders[0].remainingSec).toBe(120);
  // The state order's personal target is resolved against the SAVED standing,
  // not against a fresh game: 300 m rounds up to 375, not to 75.
  expect(loaded.activeOrders[1].target).toBe(375);
});

test('v10 saves gain an empty trade board and no caravan', () => {
  mem.set(SAVE_KEY, JSON.stringify({ version: 10, savedAt: 1, state: { depth: 200, crowns: 40 } }));
  const loaded = loadGame()!.state;
  expect(loaded.tradeOffers).toEqual([]);
  expect(loaded.caravan).toBeNull();
  expect(loaded.crowns).toBe(40); // Crowns already banked are not taken away
});
