import { expect, test } from 'vitest';
import { useUi } from './uiStore';
import type { OfflineSummary } from '../game/offline';

test('activePanel defaults to overview and can be switched', () => {
  expect(useUi.getState().activePanel).toBe('overview');
  useUi.getState().setActivePanel('buildings');
  expect(useUi.getState().activePanel).toBe('buildings');
  useUi.getState().setActivePanel('overview');
});

test('creditsOpen defaults to false and toggles', () => {
  expect(useUi.getState().creditsOpen).toBe(false);
  useUi.getState().setCreditsOpen(true);
  expect(useUi.getState().creditsOpen).toBe(true);
  useUi.getState().setCreditsOpen(false);
});

test('settingsOpen defaults to false and toggles', () => {
  expect(useUi.getState().settingsOpen).toBe(false);
  useUi.getState().setSettingsOpen(true);
  expect(useUi.getState().settingsOpen).toBe(true);
  useUi.getState().setSettingsOpen(false);
});

test('confirmation can be opened and closed', () => {
  const request = {
    title: 'Reset save?',
    message: 'Delete all progress?',
    confirmLabel: 'Reset',
    onConfirm: () => undefined,
  };
  expect(useUi.getState().confirmation).toBeNull();
  useUi.getState().openConfirmation(request);
  expect(useUi.getState().confirmation?.title).toBe('Reset save?');
  useUi.getState().closeConfirmation();
  expect(useUi.getState().confirmation).toBeNull();
});

test('pushProclamation enqueues and caps at 3, dismiss removes by id', () => {
  const s = useUi.getState();
  useUi.setState({ proclamations: [] });
  s.pushProclamation({ title: 'A', emblem: 'decree', mood: 'royal' });
  s.pushProclamation({ title: 'B', emblem: 'decree', mood: 'royal' });
  s.pushProclamation({ title: 'C', emblem: 'decree', mood: 'gold' });
  s.pushProclamation({ title: 'D', emblem: 'decree', mood: 'gold' });
  const q = useUi.getState().proclamations;
  expect(q.length).toBe(3); // capped
  expect(q.map((p) => p.title)).toEqual(['B', 'C', 'D']); // oldest dropped
  const midId = q[1].id;
  useUi.getState().dismissProclamation(midId);
  expect(useUi.getState().proclamations.map((p) => p.title)).toEqual(['B', 'D']);
});

test('setOfflineSummary keeps the latest report after the modal is dismissed', () => {
  const summary: OfflineSummary = {
    elapsedSec: 120,
    rate: 0.5,
    gained: { stone: 10, ore: 0, ingot: 0, gold: 0, gem: 0, ale: 5 },
    metersDug: 2,
    events: [],
    ordersPaused: 0,
    expeditionsReady: [],
    awards: [],
  };
  useUi.getState().setOfflineSummary(summary);
  expect(useUi.getState().offlineSummary).toBe(summary);
  expect(useUi.getState().latestOfflineSummary).toBe(summary);
  useUi.getState().setOfflineSummary(null);
  expect(useUi.getState().offlineSummary).toBeNull();
  expect(useUi.getState().latestOfflineSummary).toBe(summary);
});
