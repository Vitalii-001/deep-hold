import { useGame } from '../game/store';
import { BALANCE } from '../config/balance';
import { productionRates } from '../game/economy';
import { formatNumber } from '../game/format';
import { Icon } from './Icon';
import type { ResourceId } from '../game/types';

type TopbarResourceId = Exclude<ResourceId, 'ale'>;

const ORDER: TopbarResourceId[] = ['stone', 'ore', 'ingot', 'gold', 'gem'];
const LABELS: Record<TopbarResourceId, string> = {
  stone: 'Stone',
  ore: 'Ore',
  ingot: 'Ingot',
  gold: 'Gold',
  gem: 'Gem',
};

function resourceRate(id: TopbarResourceId, rates: ReturnType<typeof productionRates>): number {
  if (id === 'stone') return rates.mining;
  if (id === 'ingot') return rates.smelt;
  return rates.secondary[id] ?? 0;
}

function formatRate(rate: number): string {
  const sign = rate > 0 ? '+' : '';
  return `${sign}${formatNumber(rate)}/s`;
}

export function ResourceBar() {
  const s = useGame();
  const rates = productionRates(s, Date.now());
  const visibleResources = ORDER.map((id) => {
    const rate = resourceRate(id, rates);
    const unlocked = s.depth >= BALANCE.reveal[id] || s.resources[id] > 0 || Math.abs(rate) > 0.001;
    return { id, rate, unlocked };
  });
  const crownsUnlocked = s.buildings.tradingPost >= 1 || s.crowns > 0;

  return (
    <div className="resource-bar">
      {visibleResources.map(({ id, rate, unlocked }) => (
        <span key={id} className={`resource ${unlocked ? '' : 'resource--inactive'}`} title={LABELS[id]}>
          <span className="resource-icon"><Icon id={id} /></span>
          <span className="resource-copy">
            <span className="resource-label">{LABELS[id]}</span>
            <span className="resource-value">{formatNumber(s.resources[id])}</span>
            <span className={`resource-rate ${rate < 0 ? 'negative' : ''}`}>
              {formatRate(unlocked ? rate : 0)}
            </span>
          </span>
        </span>
      ))}
      <span className={`resource resource-crown ${crownsUnlocked ? '' : 'resource--inactive'}`} title="Crowns">
        <span className="resource-icon"><Icon id="crown" /></span>
        <span className="resource-copy">
          <span className="resource-label">Crowns</span>
          <span className="resource-value">{formatNumber(s.crowns)}</span>
        </span>
      </span>
    </div>
  );
}
