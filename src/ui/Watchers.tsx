import { useEffect, useRef } from 'react';
import { useGame } from '../game/store';
import { useUi } from './uiStore';
import { MILESTONES } from '../config/milestones';
import { findCharterGoal } from '../config/charter';
import { BUILDINGS } from '../config/buildings';
import { SURVEY_BONUSES } from '../config/survey';
import { MODIFIERS } from '../config/modifiers';
import { ORDER_MAP } from '../config/orders';
import { isStriking } from '../game/economy';
import type { BuildingId } from '../game/types';

export function Watchers() {
  const milestones = useGame((s) => s.milestonesReached);
  const charterDone = useGame((s) => s.charterGoalsDone);
  const buildings = useGame((s) => s.buildings);
  const surveyBonuses = useGame((s) => s.surveyBonuses);
  const permanentBonuses = useGame((s) => s.permanentBonuses);
  const ordersCompleted = useGame((s) => s.ordersCompleted);
  const caveInUntil = useGame((s) => s.caveInUntil);
  const striking = useGame(isStriking);
  const pushToast = useUi((u) => u.pushToast);
  const pushProclamation = useUi((u) => u.pushProclamation);
  const seenMilestones = useRef<string[] | null>(null);
  const seenCharter = useRef<string[] | null>(null);
  const prevBuildings = useRef<Record<BuildingId, number> | null>(null);
  const seenSurveys = useRef<string[] | null>(null);
  const seenModifiers = useRef<string[] | null>(null);
  const seenOrderCount = useRef<number | null>(null);
  const lastCaveIn = useRef(caveInUntil);
  const wasStriking = useRef(striking);

  useEffect(() => {
    if (seenMilestones.current === null) {
      seenMilestones.current = milestones; // loaded from save — don't re-toast
      return;
    }
    for (const id of milestones) {
      if (!seenMilestones.current.includes(id)) {
        const m = MILESTONES.find((x) => x.id === id);
        if (m) pushToast(`⛏️ ${m.text} — +${Math.round((m.mult - 1) * 100)}% production`);
      }
    }
    seenMilestones.current = milestones;
  }, [milestones, pushToast]);

  useEffect(() => {
    if (seenCharter.current === null) {
      seenCharter.current = charterDone; // loaded from save — don't re-toast
      return;
    }
    for (const id of charterDone) {
      if (seenCharter.current.includes(id)) continue;
      const found = findCharterGoal(id);
      if (!found) continue;
      // A goal that closes its chapter gets ONE banner, not two: the chapter
      // title already tells the player the goal landed, and the moment a
      // chapter closes is the most crowded in the game. Chapter I ends at 25 m,
      // where the milestone toast, the Cold Spring modal and the Brewery unlock
      // all arrive at once.
      const closesChapter = found.chapter.goals.every((g) => charterDone.includes(g.id));
      pushProclamation(
        closesChapter
          ? { title: found.chapter.title, detail: 'Chapter complete!', emblem: 'decree', mood: 'gold', link: { tab: 'office' } }
          : { title: 'Charter Goal Complete', detail: found.goal.text, emblem: 'decree', mood: 'royal', link: { tab: 'office' } },
      );
    }
    seenCharter.current = charterDone;
  }, [charterDone, pushProclamation]);

  // Building builds diff the previous snapshot so a build toasts exactly once,
  // regardless of which panel triggered it. First render seeds the ref so a
  // loaded save never re-toasts. (Hire/upgrade toasts were dropped as noise —
  // the panels already reflect those; spec 2026-07-21.)
  useEffect(() => {
    if (prevBuildings.current === null) {
      prevBuildings.current = buildings;
      return;
    }
    for (const id of Object.keys(buildings) as BuildingId[]) {
      const level = buildings[id];
      if (level > prevBuildings.current[id]) {
        pushToast(level === 1 ? `🏗️ ${BUILDINGS[id].name} built!` : `🏗️ ${BUILDINGS[id].name} → Lv ${level}`);
      }
    }
    prevBuildings.current = buildings;
  }, [buildings, pushToast]);

  useEffect(() => {
    const keys = Object.keys(surveyBonuses);
    if (seenSurveys.current === null) {
      seenSurveys.current = keys; // loaded from save — don't re-toast
      return;
    }
    for (const layerId of keys) {
      if (!seenSurveys.current.includes(layerId)) {
        const bonus = SURVEY_BONUSES.find((b) => b.id === surveyBonuses[layerId]);
        if (bonus) pushToast(bonus.toast);
      }
    }
    seenSurveys.current = keys;
  }, [surveyBonuses, pushToast]);

  useEffect(() => {
    if (seenModifiers.current === null) {
      seenModifiers.current = permanentBonuses;
      return;
    }
    for (const id of permanentBonuses) {
      if (!seenModifiers.current.includes(id)) {
        const mod = MODIFIERS[id];
        if (mod) pushProclamation({ title: 'Permanent Boon', detail: `${mod.name} — ${mod.description}`, emblem: 'decree', mood: 'gold', link: { tab: 'office' } });
      }
    }
    seenModifiers.current = permanentBonuses;
  }, [permanentBonuses, pushProclamation]);

  useEffect(() => {
    if (seenOrderCount.current === null) {
      seenOrderCount.current = ordersCompleted.length;
      return;
    }
    if (ordersCompleted.length > seenOrderCount.current) {
      const id = ordersCompleted[ordersCompleted.length - 1];
      pushProclamation({ title: 'Royal Order Complete', detail: ORDER_MAP[id]?.title ?? id, emblem: 'decree', mood: 'royal', link: { tab: 'office' } });
    }
    seenOrderCount.current = ordersCompleted.length;
  }, [ordersCompleted, pushProclamation]);

  useEffect(() => {
    if (caveInUntil > lastCaveIn.current) {
      pushToast('💥 CAVE-IN! The dwarves are digging themselves out...');
    }
    lastCaveIn.current = caveInUntil;
  }, [caveInUntil, pushToast]);

  useEffect(() => {
    if (striking && !wasStriking.current) {
      pushToast('🪧 The ale ran dry — the dwarves are ON STRIKE! Brew more ale.');
    } else if (!striking && wasStriking.current) {
      pushToast('🍺 The ale flows again — back to work!');
    }
    wasStriking.current = striking;
  }, [striking, pushToast]);

  return null;
}
