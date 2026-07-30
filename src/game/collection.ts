import type { GameState } from './types';
import { LAYERS } from '../config/layers';
import {
  FINDS,
  FIND_MAP,
  LAYER_SET_BONUSES,
  type FindConfig,
  type LayerSetBonusConfig,
} from '../config/finds';
import { findsOfLayer } from './finds';

// Everything the Collection screen asks of the save (2026-07-30). Pure; no
// component derives this itself.

export interface LayerCollection {
  layerId: string;
  name: string;
  flavor: string;
  finds: FindConfig[];
  collected: number;
  total: number;
  complete: boolean;
  // A layer the hold has never reached. Its finds are not listed at all — "this
  // layer holds three finds" is information the player has not dug for. The
  // overall total still counts them, and lockedTotals is where they surface.
  locked: boolean;
  bonus: LayerSetBonusConfig | undefined;
}

// Ids that name a find which still exists. A save from a build where a find was
// renamed would otherwise inflate a layer count and could push a set to a false
// `complete`, handing out a bonus that was never earned.
function knownCollected(s: GameState): Set<string> {
  return new Set((s.findsCollected ?? []).filter((id) => FIND_MAP[id] !== undefined));
}

// Driven by LAYERS rather than FINDS, so rows come out shallowest-first and read
// as the descent the player actually made.
export function layerCollections(s: GameState): LayerCollection[] {
  const collected = knownCollected(s);
  const rows: LayerCollection[] = [];

  for (const layer of LAYERS) {
    const finds = findsOfLayer(layer.id);
    if (finds.length === 0) continue;
    const have = finds.filter((f) => collected.has(f.id)).length;
    rows.push({
      layerId: layer.id,
      name: layer.name,
      flavor: layer.flavor,
      finds,
      collected: have,
      total: finds.length,
      complete: have === finds.length,
      locked: s.depth < layer.depth,
      bonus: LAYER_SET_BONUSES.find((b) => b.layerId === layer.id),
    });
  }

  return rows;
}

export function collectionProgress(s: GameState): { collected: number; total: number; pct: number } {
  const collected = knownCollected(s).size;
  const total = FINDS.length;
  return { collected, total, pct: total > 0 ? (collected / total) * 100 : 0 };
}

// The layers still out of reach, as one figure — the screen's "Other Layers"
// row. `collected` is summed rather than assumed to be zero: it should be, but
// deriving it costs nothing and cannot drift if the locked rule ever changes.
export function lockedTotals(s: GameState): { collected: number; total: number } {
  return layerCollections(s)
    .filter((r) => r.locked)
    .reduce(
      (acc, r) => ({ collected: acc.collected + r.collected, total: acc.total + r.total }),
      { collected: 0, total: 0 },
    );
}

// findsCollected is append-only, so the last entry is the newest keepsake. Used
// as the Featured Find until the player picks another.
export function mostRecentFind(s: GameState): FindConfig | null {
  const ids = s.findsCollected ?? [];
  for (let i = ids.length - 1; i >= 0; i -= 1) {
    const find = FIND_MAP[ids[i]];
    if (find) return find;
  }
  return null;
}
