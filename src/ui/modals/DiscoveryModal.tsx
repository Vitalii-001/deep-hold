import { type CSSProperties } from 'react';
import { useGame } from '../../game/store';
import { useUi } from '../uiStore';
import { DISCOVERY_MAP } from '../../config/discoveries';
import { canAfford } from '../../game/economy';
import { discoveryPresentation, MOOD_COLOR } from '../events/eventPresentation';
import { EventEmblem } from '../events/EventEmblem';
import { AssistantPortrait } from '../AssistantPortrait';
import { sfx } from '../sfx';

// One-time depth event with a permanent choice. No backdrop dismiss: the
// discovery stays pending (and persists in the save) until the player picks.
export function DiscoveryModal() {
  const pendingId = useGame((s) => s.pendingDiscoveryId);
  const resources = useGame((s) => s.resources);
  const chooseDiscovery = useGame((s) => s.chooseDiscovery);
  const pushToast = useUi((u) => u.pushToast);

  const discovery = pendingId ? DISCOVERY_MAP[pendingId] : undefined;
  if (!discovery) return null;

  const pres = discoveryPresentation(discovery.id, discovery.depth);

  return (
    <div className="modal-backdrop">
      <div
        className={`modal discovery-modal mood-${pres.mood}`}
        style={{ '--mood': MOOD_COLOR[pres.mood] } as CSSProperties}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="discovery-head">
          <span className="discovery-emblem" aria-hidden="true"><EventEmblem kind={pres.emblem} /></span>
          <div className="discovery-head-text">
            <p className="eyebrow">Your miners report — {discovery.depth} m</p>
            <h2>{discovery.name}</h2>
          </div>
          <AssistantPortrait className="discovery-steward" />
        </div>
        <p className="desc discovery-text">{discovery.text}</p>
        <div className="discovery-options">
          {discovery.options.map((opt) => {
            const affordable = !opt.cost || canAfford(resources, opt.cost);
            const risky = (opt.caveInChance ?? 0) > 0;
            return (
              <button
                key={opt.id}
                className={`discovery-option ${risky ? 'risky' : ''}`}
                disabled={!affordable}
                onClick={() => {
                  chooseDiscovery(opt.id);
                  pushToast(opt.toast);
                  sfx.coin();
                }}
              >
                <strong>{opt.label}</strong>
                <span className="desc">
                  {opt.hint}
                  {!affordable && ' — not enough resources'}
                </span>
                {risky && <span className="risk-tag">⚠ cave-in risk</span>}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
