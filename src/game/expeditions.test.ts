import { expect, test } from 'vitest';
import { initialState } from './store';
import {
  claimExpedition,
  rushExpedition,
  startExpedition,
  tickExpeditions,
} from './expeditions';

test('stout batch starts after Brewery, spends ale, and counts down', () => {
  const s = initialState();
  s.buildings.brewery = 1;
  s.resources.ale = 40;
  const started = startExpedition(s, 'stoutBatch');
  expect(started.resources.ale).toBe(20);
  expect(started.expeditions).toEqual([{ templateId: 'stoutBatch', remainingSec: 1800, targetLayerId: undefined }]);
  const ticked = tickExpeditions(started, 300);
  expect(ticked.expeditions[0].remainingSec).toBe(1500);
});

test('ready stout batch claims ale up to storage cap', () => {
  const s = initialState();
  s.buildings.brewery = 1;
  s.resources.ale = 10;
  s.expeditions = [{ templateId: 'stoutBatch', remainingSec: 0 }];
  const next = claimExpedition(s, 'stoutBatch');
  expect(next.resources.ale).toBe(90);
  expect(next.expeditions).toEqual([]);
});

test('scout expedition locks target layer and claims a survey bonus', () => {
  const s = initialState();
  s.workers.scout = 1;
  s.depth = 76; // next layer is Coal Seams
  const started = startExpedition(s, 'scoutReport');
  expect(started.expeditions[0].targetLayerId).toBe('coal');
  const ready = { ...started, expeditions: [{ ...started.expeditions[0], remainingSec: 0 }] };
  const next = claimExpedition(ready, 'scoutReport', () => 0);
  expect(next.surveyProgress.coal).toBe(100);
  expect(next.surveyBonuses.coal).toBe('richVein');
});

test('rushExpedition can spend supplies or skip cost for rewarded-ad slots', () => {
  const s = initialState();
  s.buildings.brewery = 1;
  s.resources.ale = 40;
  s.resources.stone = 200;
  const started = startExpedition(s, 'stoutBatch');
  const paid = rushExpedition(started, 'stoutBatch', 300);
  expect(paid.resources.stone).toBe(80);
  expect(paid.expeditions[0].remainingSec).toBe(1500);
  const ad = rushExpedition(paid, 'stoutBatch', 900, null);
  expect(ad.resources.stone).toBe(80);
  expect(ad.expeditions[0].remainingSec).toBe(600);
});

test('the teaching timer unlocks on the first Mine Shaft, before any Brewery', () => {
  const fresh = initialState();
  // Locked at the very start: there is nothing to teach before the first build.
  expect(startExpedition(fresh, 'firstBatch').expeditions).toHaveLength(0);

  const s = initialState();
  s.buildings.mineShaft = 1;
  const started = startExpedition(s, 'firstBatch');
  expect(started.expeditions).toHaveLength(1);
  // Free: it is a lesson, not a trade.
  expect(started.resources.stone).toBe(s.resources.stone);
  // Short enough to land inside a first session, unlike the 30-60 min timers.
  expect(started.expeditions[0].remainingSec).toBeLessThanOrEqual(8 * 60);
  expect(started.expeditions[0].remainingSec).toBeGreaterThanOrEqual(5 * 60);
});

test('the teaching timer pays ale once and never comes back', () => {
  const s = initialState();
  s.buildings.mineShaft = 1;
  s.resources.ale = 5;

  const ready = tickExpeditions(startExpedition(s, 'firstBatch'), 10 * 60);
  const claimed = claimExpedition(ready, 'firstBatch');

  expect(claimed.resources.ale).toBeGreaterThan(5);
  expect(claimed.expeditions).toHaveLength(0);
  expect(claimed.expeditionsCompleted).toContain('firstBatch');

  // Spent for good: starting it again is a no-op even though the Shaft stands.
  expect(startExpedition(claimed, 'firstBatch').expeditions).toHaveLength(0);
});

test('repeatable timers are not marked spent', () => {
  const s = initialState();
  s.buildings.brewery = 1;
  s.resources.ale = 40;
  const claimed = claimExpedition(tickExpeditions(startExpedition(s, 'stoutBatch'), 40 * 60), 'stoutBatch');
  expect(claimed.expeditionsCompleted).not.toContain('stoutBatch');
  // ...and it can be run again.
  claimed.resources.ale = 40;
  expect(startExpedition(claimed, 'stoutBatch').expeditions).toHaveLength(1);
});

test('ale payouts come from config, so both timers pay their labelled amount', () => {
  const s = initialState();
  s.buildings.mineShaft = 1;
  s.buildings.brewery = 1; // storage 100, so neither payout is clipped by the cap
  s.resources.ale = 0;

  const first = claimExpedition(tickExpeditions(startExpedition(s, 'firstBatch'), 10 * 60), 'firstBatch');
  expect(first.resources.ale).toBe(40);

  const t = { ...s, resources: { ...s.resources, ale: 20 } };
  const stout = claimExpedition(tickExpeditions(startExpedition(t, 'stoutBatch'), 40 * 60), 'stoutBatch');
  expect(stout.resources.ale).toBe(80); // 20 - 20 cost + 80 reward
});
