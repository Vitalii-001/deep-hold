import { create } from 'zustand';
import type { OfflineSummary } from '../game/offline';
import type { EmblemKind, MoodId } from './events/eventPresentation';
import { useUiSettings } from './uiSettings';

export type ActivePanel =
  | 'overview'
  | 'workers'
  | 'buildings'
  | 'upgrades'
  | 'orders'
  | 'milestones'
  | 'stats'
  | 'adBoosts';

export interface ConfirmationRequest {
  title: string;
  message: string;
  confirmLabel: string;
  danger?: boolean;
  onConfirm: () => void;
}

// Where clicking a proclamation takes the player: a King's Hall tab, optionally
// scrolled to a specific card (by element id). tab is a HallTab string kept
// loose here to avoid importing the modal into the store.
export interface HallLink {
  tab: string;
  anchorId?: string;
}

// A non-blocking royal proclamation for honor-tier moments (spec 2026-07-21).
export interface Proclamation {
  id: number;
  title: string;
  detail?: string;
  emblem: EmblemKind;
  mood: MoodId;
  icon?: string; // award icon id; when absent the banner draws the emblem
  link?: HallLink; // click → open King's Hall at this tab/anchor
}

export interface UiStore {
  offlineSummary: OfflineSummary | null;
  latestOfflineSummary: OfflineSummary | null;
  toasts: { id: number; text: string }[];
  activePanel: ActivePanel;
  creditsOpen: boolean;
  settingsOpen: boolean;
  kingsHallOpen: boolean;
  tradingPostOpen: boolean;
  collectionOpen: boolean;
  tradingPostTab: 'contracts' | 'caravan' | 'merchant';
  kingsHallTab: string | null; // pending tab to open at (consumed by the modal)
  kingsHallAnchor: string | null; // pending element id to scroll to
  adPlaying: boolean; // rewarded ad in flight: sim paused, audio muted, UI blocked
  confirmation: ConfirmationRequest | null;
  proclamations: Proclamation[];
  setOfflineSummary: (s: OfflineSummary | null) => void;
  pushToast: (text: string) => void;
  removeToast: (id: number) => void;
  pushProclamation: (p: Omit<Proclamation, 'id'>) => void;
  dismissProclamation: (id: number) => void;
  setActivePanel: (p: ActivePanel) => void;
  setCreditsOpen: (v: boolean) => void;
  openTradingPost: (tab?: 'contracts' | 'caravan' | 'merchant') => void;
  closeTradingPost: () => void;
  openCollection: () => void;
  closeCollection: () => void;
  setSettingsOpen: (v: boolean) => void;
  openKingsHall: (tab?: string, anchorId?: string) => void;
  consumeKingsHallNav: () => void; // modal calls this after honoring tab/anchor
  closeKingsHall: () => void;
  setAdPlaying: (v: boolean) => void;
  openConfirmation: (request: ConfirmationRequest) => void;
  closeConfirmation: () => void;
}

let toastId = 0;
let proclamationId = 0;

export const useUi = create<UiStore>()((set) => ({
  offlineSummary: null,
  latestOfflineSummary: null,
  toasts: [],
  activePanel: 'overview',
  creditsOpen: false,
  settingsOpen: false,
  kingsHallOpen: false,
  tradingPostOpen: false,
  collectionOpen: false,
  tradingPostTab: 'contracts',
  kingsHallTab: null,
  kingsHallAnchor: null,
  adPlaying: false,
  confirmation: null,
  proclamations: [],
  setOfflineSummary: (s) =>
    set((u) => ({
      offlineSummary: s && useUiSettings.getState().skipOfflineSummary ? null : s,
      latestOfflineSummary: s ?? u.latestOfflineSummary,
    })),
  // Keep only the most recent few so bursts of events (hire, build, upgrade)
  // never pile into a tall, intrusive column.
  pushToast: (text) => set((u) => ({ toasts: [...u.toasts, { id: ++toastId, text }].slice(-4) })),
  removeToast: (id) => set((u) => ({ toasts: u.toasts.filter((t) => t.id !== id) })),
  pushProclamation: (p) =>
    set((u) => ({ proclamations: [...u.proclamations, { ...p, id: ++proclamationId }].slice(-3) })),
  dismissProclamation: (id) => set((u) => ({ proclamations: u.proclamations.filter((x) => x.id !== id) })),
  setActivePanel: (p) => set({ activePanel: p }),
  setCreditsOpen: (v) => set({ creditsOpen: v }),
  setSettingsOpen: (v) => set({ settingsOpen: v }),
  // tab/anchor are strings only — guarded so `onClick={openKingsHall}` (which
  // would pass a DOM event) can't wedge a bad value into the tab.
  openKingsHall: (tab, anchorId) =>
    set({
      kingsHallOpen: true,
      kingsHallTab: typeof tab === 'string' ? tab : null,
      kingsHallAnchor: typeof anchorId === 'string' ? anchorId : null,
    }),
  consumeKingsHallNav: () => set({ kingsHallTab: null, kingsHallAnchor: null }),
  closeKingsHall: () => set({ kingsHallOpen: false, kingsHallTab: null, kingsHallAnchor: null }),
  // Guarded like openKingsHall: onClick={openTradingPost} would otherwise
  // hand a DOM event straight into the tab.
  openTradingPost: (tab) =>
    set({ tradingPostOpen: true, tradingPostTab: typeof tab === 'string' ? tab : 'contracts' }),
  closeTradingPost: () => set({ tradingPostOpen: false }),
  openCollection: () => set({ collectionOpen: true }),
  closeCollection: () => set({ collectionOpen: false }),
  setAdPlaying: (v) => set({ adPlaying: v }),
  openConfirmation: (request) => set({ confirmation: request }),
  closeConfirmation: () => set({ confirmation: null }),
}));
