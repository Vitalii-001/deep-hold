import type { GameState } from './types';
import { initialState } from './store';
import { mergeRecords } from './records';
import { clearInvalidPendingDiscovery } from './discoveries';
import { BALANCE } from '../config/balance';
import { ORDER_MAP, ORDER_TIER_GROWTH, orderGoalTarget } from '../config/orders';
import { isScaling } from './orders';

export const SAVE_KEY = 'deep-hold-save';
// When bumping, add a MIGRATIONS entry for the new version — old saves are
// upgraded step-by-step in loadGame instead of being dropped.
export const SAVE_VERSION = 10;

// Each migration lifts a raw persisted state from (version - 1) to `version`.
// They run on the raw saved object BEFORE the initialState merge, so they only
// need to add/rename fields that can't rely on plain defaulting (renames,
// semantic changes); brand-new fields with safe defaults are covered by the
// merge itself.
type RawState = Record<string, unknown>;
const MIGRATIONS: Record<number, (s: RawState) => RawState> = {
  // v2 (Phase 0): playedSec game-time clock — plain default is fine, entry
  // exists to exercise the migration path end-to-end.
  2: (s) => ({ ...s, playedSec: s.playedSec ?? 0 }),
  // v3 (Phase 1, Ale v2): brew mode + feast game-time timers.
  3: (s) => ({
    ...s,
    brewMode: s.brewMode ?? 'thin',
    feastUntilSec: 0,
    feastCooldownUntilSec: 0,
  }),
  // v4 (Phase 2, Mining v2): digMode folds into miningMethod (§6.1).
  4: (s) => {
    const { digMode, ...rest } = s;
    return {
      ...rest,
      miningMethod: digMode === 'reckless' ? 'bulk' : 'balanced',
      surveyProgress: {},
      surveyBonuses: {},
    };
  },
  // v5 (Phase 3, Retention): permanent modifiers + Royal Orders board.
  5: (s) => ({ ...s, permanentBonuses: [], activeOrders: [] }),
  // v6 (Phase 3 strict): Royal Order history + return timers.
  6: (s) => ({ ...s, ordersCompleted: [], expeditions: [] }),
  // v7 (Phase 4, King's Hall awards): no retro-grant; counters start at zero.
  7: (s) => ({
    ...s,
    trophiesEarned: [],
    artifactsFound: [],
    displayedArtifacts: [],
    newAwards: [],
    records: mergeRecords(undefined),
  }),
  // v8 (cart removal): mining credits resources directly. Pay out whatever was
  // still at the dig face or riding the cart, then drop the fields.
  8: (s) => {
    const { cart, cartBuffer, ...rest } = s;
    const resources: Record<string, number> = { ...(rest.resources as Record<string, number> | undefined) };
    const load = (cart as { load?: Record<string, number> | null } | undefined)?.load;
    for (const batch of [cartBuffer as Record<string, number> | undefined, load]) {
      if (!batch) continue;
      for (const [rid, v] of Object.entries(batch)) {
        if (typeof v === 'number') resources[rid] = (resources[rid] ?? 0) + v;
      }
    }
    return { ...rest, resources };
  },
  // v9 (repeatable orders): per-template completion counters, and every order
  // already on the board starts at tier 0. The stamping is the reason this
  // migration exists at all — loadGame's merge is flat, so it never reaches
  // inside the array, and an unstamped order would carry tier: undefined into
  // the scaling maths and produce NaN targets.
  9: (s) => ({
    ...s,
    orderTiers: {},
    activeOrders: Array.isArray(s.activeOrders)
      ? (s.activeOrders as Record<string, unknown>[]).map((o) => ({ ...o, tier: 0 }))
      : [],
  }),
  // v10 (action orders): goals became work done during the order, so an order
  // carries its own frozen target and an accumulated progress count. Same
  // reason v9 exists — the merge is flat and never reaches inside the array.
  //
  // Progress starts at zero deliberately. The old model never recorded work
  // done, so there is nothing to carry over, and zero is strictly kinder than
  // declaring an in-flight order already failed. The target is resolved
  // against the SAVED state, so a state goal lands ahead of where that hold
  // actually stands rather than ahead of a fresh game.
  10: (s) => ({
    ...s,
    activeOrders: Array.isArray(s.activeOrders)
      ? (s.activeOrders as Record<string, unknown>[]).map((o) => {
          const cfg = ORDER_MAP[o.templateId as string];
          const tier = typeof o.tier === 'number' ? o.tier : 0;
          const factor = cfg && isScaling(cfg) ? ORDER_TIER_GROWTH ** tier : 1;
          return {
            ...o,
            target: cfg ? orderGoalTarget(cfg.goal, s as unknown as GameState, factor) : 1,
            progress: 0,
          };
        })
      : [],
  }),
};

const STATE_KEYS = Object.keys(initialState()) as (keyof GameState)[];

function pickPersisted(s: GameState): GameState {
  const out = {} as Record<string, unknown>;
  for (const k of STATE_KEYS) out[k] = s[k];
  return out as unknown as GameState;
}

// A save that has clearly been played: the intro would only annoy this player.
export function hasMeaningfulProgress(s: GameState): boolean {
  // Note: stone is not a signal (fresh games start with a little), and fresh
  // games now open at startDepthM — only deeper counts as real progress.
  return (
    s.depth > BALANCE.dig.startDepthM ||
    s.upgrades.length > 0 ||
    Object.values(s.workers).some((n) => n > 0) ||
    Object.values(s.buildings).some((n) => n > 0)
  );
}

export function saveGame(state: GameState, now: number = Date.now()): void {
  try {
    localStorage.setItem(
      SAVE_KEY,
      JSON.stringify({ version: SAVE_VERSION, savedAt: now, state: pickPersisted(state) }),
    );
  } catch {
    // storage full or unavailable — skip this save, try again next autosave
  }
}

export function loadGame(): { state: GameState; savedAt: number } | null {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return null;
    const data = JSON.parse(raw);
    let version = data.version;
    if (typeof version !== 'number' || version < 1 || version > SAVE_VERSION) return null;
    if (typeof data.savedAt !== 'number') return null;
    let saved = data.state ?? {}; // any: raw JSON, validated by merge below
    while (version < SAVE_VERSION) {
      version++;
      const migrate = MIGRATIONS[version];
      if (!migrate) return null; // gap in the migration chain — treat as unreadable
      saved = migrate(saved);
    }
    const init = initialState();
    const state: GameState = {
      ...init,
      ...saved,
      resources: { ...init.resources, ...(saved.resources ?? {}) },
      workers: { ...init.workers, ...(saved.workers ?? {}) },
      buildings: { ...init.buildings, ...(saved.buildings ?? {}) },
      records: mergeRecords(saved.records as Partial<GameState['records']> | undefined),
    };
    if (saved.onboarding === undefined) {
      // Save predates the intro: players with real progress skip it silently.
      state.onboarding = { introSeen: hasMeaningfulProgress(state) };
    }
    if (saved.rubbleProgress === undefined && state.depth > BALANCE.dig.startDepthM) {
      // Save predates the rubble gate but is already past the starting shaft —
      // treat it as cleared so we never re-block an established mine.
      state.rubbleProgress = BALANCE.dig.rubbleClearSec;
    }
    // A pendingDiscoveryId pointing at removed content would otherwise wedge
    // every modal below it (Settings, King's Hall, ...) shut on load.
    return { state: clearInvalidPendingDiscovery(state), savedAt: data.savedAt };
  } catch {
    return null;
  }
}

export function clearSave(): void {
  localStorage.removeItem(SAVE_KEY);
}
