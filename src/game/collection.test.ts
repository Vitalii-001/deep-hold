import { expect, test } from 'vitest';
import { collectionProgress, layerCollections, lockedTotals, mostRecentFind } from './collection';
import { FINDS } from '../config/finds';
import { LAYERS } from '../config/layers';
import { initialState } from './store';

const LAYERS_WITH_FINDS = LAYERS.filter((l) => FINDS.some((f) => f.layerId === l.id)).map((l) => l.id);

test('a fresh hold has everything locked except the layer it opens in', () => {
  const s = initialState(); // opens at startDepthM, 20 m — Topsoil only
  const rows = layerCollections(s);
  expect(rows[0].layerId).toBe('dirt');
  expect(rows[0].locked).toBe(false);
  expect(rows.filter((r) => r.locked)).toHaveLength(rows.length - 1);
});

test('rows follow layer order and only cover layers that hold finds', () => {
  const s = { ...initialState(), depth: 2000 };
  expect(layerCollections(s).map((r) => r.layerId)).toEqual(LAYERS_WITH_FINDS);
});

test('a layer reports its own progress and completion', () => {
  const s = { ...initialState(), depth: 2000 };
  s.findsCollected = ['trilobiteFossil']; // the whole Stone set
  const rows = layerCollections(s);

  const stone = rows.find((r) => r.layerId === 'stone')!;
  expect(stone.collected).toBe(1);
  expect(stone.total).toBe(1);
  expect(stone.complete).toBe(true);
  expect(stone.bonus?.layerId).toBe('stone');

  const mushroom = rows.find((r) => r.layerId === 'mushroom')!;
  expect(mushroom.collected).toBe(0);
  expect(mushroom.total).toBe(2);
  expect(mushroom.complete).toBe(false);
});

test('overall progress counts locked layers in the total but never in the tally', () => {
  const s = initialState();
  s.findsCollected = ['rustyBuckle'];
  const p = collectionProgress(s);
  expect(p.total).toBe(FINDS.length); // all 22, reachable or not
  expect(p.collected).toBe(1);
  expect(p.pct).toBeCloseTo((1 / FINDS.length) * 100, 5);
});

test('lockedTotals aggregates exactly the layers still out of reach', () => {
  const s = initialState(); // only Topsoil reachable
  const reachableTotal = layerCollections(s)
    .filter((r) => !r.locked)
    .reduce((n, r) => n + r.total, 0);
  const locked = lockedTotals(s);
  expect(locked.total).toBe(FINDS.length - reachableTotal);
  expect(locked.collected).toBe(0);
});

test('nothing is locked once the hold reaches the bottom', () => {
  const deep = { ...initialState(), depth: 2000 };
  expect(lockedTotals(deep)).toEqual({ collected: 0, total: 0 });
});

test('the most recent find is the last one collected, or null on a fresh hold', () => {
  const s = initialState();
  expect(mostRecentFind(s)).toBeNull();
  s.findsCollected = ['rustyBuckle', 'trilobiteFossil'];
  expect(mostRecentFind(s)?.id).toBe('trilobiteFossil');
});

test('an unknown id in findsCollected is ignored rather than inflating a count', () => {
  // A save from a build where a find was renamed must still open the screen —
  // and must not push a layer to a false "complete", which would hand out a set
  // bonus that was never earned.
  const s = { ...initialState(), depth: 2000 };
  s.findsCollected = ['somethingRemoved', 'somethingElseRemoved'];
  expect(mostRecentFind(s)).toBeNull();
  expect(collectionProgress(s).collected).toBe(0);
  for (const row of layerCollections(s)) {
    expect(row.collected).toBe(0);
    expect(row.complete).toBe(false);
  }
});
