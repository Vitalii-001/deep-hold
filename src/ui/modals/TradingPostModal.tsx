import { SURPLUS, TRADE_TEMPLATE_MAP } from '../../config/trade';
import { MARKET_PERKS } from '../../config/market';
import { canAfford } from '../../game/economy';
import { formatDuration, formatNumber } from '../../game/format';
import { protectedReserve, surplusOf } from '../../game/reserve';
import { caravanReady, surplusShipment } from '../../game/trade';
import { useGame } from '../../game/store';
import { CostLabel } from '../CostLabel';
import { Icon } from '../Icon';
import { useUi } from '../uiStore';
import { sfx } from '../sfx';
import type { ResourceId } from '../../game/types';

// The Trading Post, opened from its own building on the surface rather than
// buried in the King's Hall (2026-07-29). Three tabs: the contracts on offer,
// the caravan itself, and the merchant's standing goods.

function ContractsTab() {
  const s = useGame();
  const accept = useGame((st) => st.acceptTradeOffer);
  const reserve = protectedReserve(s);
  const busy = s.caravan !== null;

  if (s.tradeOffers.length === 0) {
    return (
      <div className="tp-tab-body">
        <p className="desc">The Steward is still writing to the guilds. Keep digging.</p>
      </div>
    );
  }

  return (
    <div className="tp-tab-body">
      {busy && <p className="desc tp-busy">The caravan is on the road. It can only carry one load at a time.</p>}
      {s.tradeOffers.map((offer) => {
        const template = TRADE_TEMPLATE_MAP[offer.templateId];
        const affordable = canAfford(s.resources, offer.demand);
        // Dipping into the reserve is allowed here — a named contract is a
        // deliberate choice, so this warns instead of disabling. Ship Surplus is
        // the blunt instrument that gets blocked.
        const eatsReserve = (Object.keys(offer.demand) as ResourceId[]).some(
          (rid) => s.resources[rid] - (offer.demand[rid] ?? 0) < (reserve[rid] ?? 0),
        );
        return (
          <div key={offer.id} className="goal-card tp-contract">
            <p className="eyebrow">{template?.kind ?? 'contract'} contract</p>
            <h3>{template?.title ?? offer.templateId}</h3>
            <p className="desc">
              Deliver <CostLabel cost={offer.demand} />
            </p>
            <p className="desc">
              Reward: {formatNumber(offer.rewardCrowns)} <Icon id="crown" /> · Travel:{' '}
              {formatDuration(offer.travelSec)}
            </p>
            {affordable && eatsReserve && (
              <p className="desc tp-warn">
                This dips into stock your next goal or an active order needs.
              </p>
            )}
            <div className="goal-footer">
              <button
                disabled={busy || !affordable}
                onClick={() => {
                  accept(offer.id);
                  sfx.coin();
                }}
              >
                {busy ? 'Caravan out' : affordable ? 'Send Caravan' : 'Not enough goods'}
              </button>
            </div>
          </div>
        );
      })}
    </div>
  );
}

function SurplusPanel() {
  const s = useGame();
  const ship = useGame((st) => st.shipSurplus);
  const reserve = protectedReserve(s);

  return (
    <div className="tp-surplus">
      <p className="eyebrow">Ship Surplus</p>
      <p className="desc">
        A short run at a worse rate. Only stone and ore go in bulk, and stock your next goal or an
        active order needs is held back.
      </p>
      {SURPLUS.shippable.map((rid) => {
        const held = Math.floor(s.resources[rid]);
        const kept = reserve[rid] ?? 0;
        const surplus = surplusOf(s, rid);
        const shipping = surplusShipment(s, rid);
        return (
          <div key={rid} className="tp-surplus-row">
            <span className="tp-surplus-res">
              <Icon id={rid} /> {formatNumber(held)}
            </span>
            <span className="desc">
              Reserved {formatNumber(kept)} · Surplus {formatNumber(surplus)}
            </span>
            <button
              className="mini-action"
              disabled={surplus <= 0}
              onClick={() => {
                ship(rid);
                sfx.coin();
              }}
            >
              Ship {formatNumber(shipping)}
            </button>
          </div>
        );
      })}
    </div>
  );
}

function CaravanTab() {
  const s = useGame();
  const collect = useGame((st) => st.collectCaravan);
  const caravan = s.caravan;

  if (!caravan) {
    return (
      <div className="tp-tab-body">
        <p className="desc">The caravan is at the post, waiting for a load.</p>
        <SurplusPanel />
      </div>
    );
  }

  const ready = caravanReady(s);
  const total = caravan.kind === 'surplus' ? SURPLUS.travelSec : (TRADE_TEMPLATE_MAP[caravan.templateId ?? '']?.travelSec ?? caravan.remainingSec);
  const pct = total > 0 ? Math.max(0, Math.min(100, ((total - caravan.remainingSec) / total) * 100)) : 100;

  return (
    <div className="tp-tab-body">
      <div className={`goal-card tp-caravan ${ready ? 'ready' : ''}`}>
        <p className="eyebrow">{ready ? 'Returned' : `Returns in ${formatDuration(caravan.remainingSec)}`}</p>
        <h3>{caravan.label}</h3>
        <p className="desc">
          Carrying <CostLabel cost={caravan.cargo} />
        </p>
        <p className="desc">
          Reward: {formatNumber(caravan.rewardCrowns)} <Icon id="crown" />
        </p>
        <div className="goal-progress">
          <div className="goal-progress-fill" style={{ width: `${pct}%` }} />
        </div>
        <div className="goal-footer">
          <button
            disabled={!ready}
            onClick={() => {
              collect();
              sfx.coin();
            }}
          >
            {ready ? 'Collect' : 'On the road'}
          </button>
        </div>
      </div>
    </div>
  );
}

function MerchantTab() {
  const s = useGame();
  const buy = useGame((st) => st.buyMarketPerk);

  return (
    <div className="tp-tab-body">
      <p className="eyebrow">Royal Perks</p>
      <div className="artifact-shelf">
        {MARKET_PERKS.map((perk) => {
          const owned = s.marketPerks.includes(perk.id);
          const affordable = s.crowns >= perk.costCrowns;
          return (
            <div key={perk.id} className={`hall-card ${owned ? 'displayed' : ''}`}>
              <strong>{perk.name}</strong>
              <span className="desc">{perk.description}</span>
              {owned ? (
                <span className="desc">Owned</span>
              ) : (
                <button
                  type="button"
                  className="mini-action"
                  disabled={!affordable}
                  onClick={() => buy(perk.id)}
                >
                  {perk.costCrowns} <Icon id="crown" />
                </button>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

const TABS = [
  { id: 'contracts', label: 'Contracts' },
  { id: 'caravan', label: 'Caravan' },
  { id: 'merchant', label: 'Merchant' },
] as const;

export function TradingPostModal() {
  const crowns = useGame((s) => s.crowns);
  const ready = useGame(caravanReady);
  const tab = useUi((u) => u.tradingPostTab);
  const setTab = useUi((u) => u.openTradingPost);
  const close = useUi((u) => u.closeTradingPost);

  return (
    <div className="modal-backdrop" onClick={close}>
      <div className="modal trading-post-modal" onClick={(e) => e.stopPropagation()}>
        <div className="tp-head">
          <div>
            <p className="eyebrow">Trading Post</p>
            <h2>
              <Icon id="crown" /> {formatNumber(crowns)} Crowns
            </h2>
          </div>
          <button className="mini-action" onClick={close} aria-label="Close">
            ✕
          </button>
        </div>
        <div className="tp-tabs">
          {TABS.map((t) => (
            <button
              key={t.id}
              className={tab === t.id ? 'active' : ''}
              onClick={() => setTab(t.id)}
            >
              {t.label}
              {t.id === 'caravan' && ready && <span className="tp-tab-dot" aria-hidden="true" />}
            </button>
          ))}
        </div>
        {tab === 'contracts' && <ContractsTab />}
        {tab === 'caravan' && <CaravanTab />}
        {tab === 'merchant' && <MerchantTab />}
      </div>
    </div>
  );
}
