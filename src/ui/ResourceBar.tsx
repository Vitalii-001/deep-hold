import { useGame } from '../game/store';
import { BALANCE } from '../config/balance';
import { aleStorage, productionRates } from '../game/economy';
import { formatNumber } from '../game/format';
import { Icon } from './Icon';
import type { ResourceId } from '../game/types';

const ORDER: ResourceId[] = ['stone', 'ore', 'ingot', 'gold', 'gem', 'ale'];
const LABELS: Record<ResourceId, string> = {
  stone: 'Stone',
  ore: 'Ore',
  ingot: 'Ingot',
  gold: 'Gold',
  gem: 'Gem',
  ale: 'Ale',
};

function resourceRate(id: ResourceId, rates: ReturnType<typeof productionRates>): number {
  if (id === 'stone') return rates.mining;
  if (id === 'ingot') return rates.smelt;
  if (id === 'ale') return rates.brew - rates.aleDrink;
  return rates.secondary[id] ?? 0;
}

function formatRate(rate: number): string {
  const sign = rate > 0 ? '+' : '';
  return `${sign}${formatNumber(rate)}/s`;
}

export function ResourceBar() {
  const s = useGame();
  const rates = productionRates(s, Date.now());
  return (
    <div className="resource-bar">
      {ORDER.filter((id) => s.depth >= BALANCE.reveal[id]).map((id) => (
        <span key={id} className="resource" title={id}>
          <span className="resource-icon"><Icon id={id} /></span>
          <span className="resource-copy">
            <span className="resource-label">{LABELS[id]}</span>
            <span className="resource-value">
              {id === 'ale' ? `${formatNumber(s.resources.ale)}/${formatNumber(aleStorage(s))}` : formatNumber(s.resources[id])}
            </span>
            <span className={`resource-rate ${resourceRate(id, rates) < 0 ? 'negative' : ''}`}>
              {formatRate(resourceRate(id, rates))}
            </span>
          </span>
        </span>
      ))}
      {/* Crowns appear once the Trading Post is built, or once any are banked
          (e.g. a Daily Crown Grant reward before the Post exists) */}
      {(s.buildings.tradingPost >= 1 || s.crowns > 0) && (
        <span className="resource resource-crown" title="Crowns">
          <span className="resource-icon"><Icon id="crown" /></span>
          <span className="resource-copy">
            <span className="resource-label">Crowns</span>
            <span className="resource-value">{formatNumber(s.crowns)}</span>
          </span>
        </span>
      )}
    </div>
  );
}
