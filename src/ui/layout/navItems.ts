import type { ActivePanel } from '../uiStore';

export interface NavItem {
  id: ActivePanel;
  label: string;
  icon: string; // id of an SVG in src/assets/icons (rendered via <Icon />)
}

export const NAV_ITEMS: NavItem[] = [
  { id: 'overview', label: 'Overview', icon: 'overview' },
  { id: 'workers', label: 'Workers', icon: 'miner' },
  { id: 'buildings', label: 'Buildings', icon: 'buildings' },
  { id: 'upgrades', label: 'Upgrades', icon: 'upgrades' },
  { id: 'orders', label: 'Orders', icon: 'orders' },
  { id: 'milestones', label: 'Milestones', icon: 'milestones' },
  { id: 'stats', label: 'Stats', icon: 'stats' },
  { id: 'adBoosts', label: 'Ad Boosts', icon: 'adboosts' },
];
