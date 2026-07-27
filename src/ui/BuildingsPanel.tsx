import { useGame } from '../game/store';
import { BUILDINGS } from '../config/buildings';
import { BREW_MODE_LIST } from '../config/brewModes';
import { buildingCost, canAfford } from '../game/economy';
import { Icon } from './Icon';
import { CostLabel } from './CostLabel';
import { sfx } from './sfx';

export function BuildingsPanel() {
  const s = useGame();
  return (
    <div className="panel">
      {Object.values(BUILDINGS).map((b) => {
        // Depth-locked buildings still show their name, art and effect: the
        // tutorial points the player at a building well before it is reachable
        // ("gather stone for the first Brewery"), and a "???" row makes that
        // advice unreadable. The button carries the depth requirement instead.
        const locked = s.depth < b.unlockDepth;
        const level = s.buildings[b.id];
        const cost = buildingCost(s, b.id);
        const maxed = level >= b.maxLevel;
        const showBrewModes = b.id === 'brewery' && level >= 1;
        return (
          <div
            key={b.id}
            data-hint={`building-${b.id}`}
            className={`row${locked ? ' locked' : ''}${showBrewModes ? ' has-brew-modes' : ''}`}
          >
            <Icon id={b.id} />
            <div className="row-main">
              <strong>{b.name}</strong> <span className="desc">Lv {level}/{b.maxLevel}</span>
              {locked ? (
                <p className="desc">Unlocks at {b.unlockDepth} m — {b.description}</p>
              ) : maxed ? (
                <p className="desc">Max level — {b.description}</p>
              ) : (
                <p className="build-delta">
                  Lv {level} → {level + 1}: <span>{b.description}</span>
                </p>
              )}
            </div>
            <button
              disabled={locked || maxed || !canAfford(s.resources, cost)}
              onClick={() => { s.buildBuilding(b.id); sfx.coin(); }}
            >
              {locked ? `🔒 ${b.unlockDepth} m` : maxed ? 'MAX' : <CostLabel cost={cost} />}
            </button>
            {showBrewModes && (
              <div className="brew-modes">
                {BREW_MODE_LIST.map((m) => (
                  <span key={m.id} className="brew-mode-option">
                    <button
                      className={`brew-mode-button ${s.brewMode === m.id ? 'active' : ''}`}
                      title={m.description}
                      onClick={() => s.setBrewMode(m.id)}
                    >
                      {m.name}
                    </button>
                    <span
                      className="brew-mode-help"
                      data-tooltip={m.description}
                      aria-label={`${m.name}: ${m.description}`}
                      tabIndex={0}
                    >
                      ?
                    </span>
                  </span>
                ))}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
