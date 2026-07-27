import { useState } from 'react';
import { useGame } from '../game/store';
import { sfx } from './sfx';

// Early Mine button (spec 2026-07-20-early-mine-button-design.md). Manual
// click-mining that bridges the gap between hiring the first miner and building
// the first Mine Shaft. Fixed in the mine frame, visible only in that window;
// the store action self-gates so it can never pay out later.
let uid = 0;

interface Pop {
  id: number;
  x: number; // % offset for a little spread
  amount: number; // stone granted by this click
}

export function MineButton() {
  const show = useGame((s) => s.workers.miner >= 1 && s.buildings.mineShaft < 1);
  const manualMine = useGame((s) => s.manualMine);
  const completeTutorialStep = useGame((s) => s.completeTutorialStep);
  const [pops, setPops] = useState<Pop[]>([]);

  if (!show) return null;

  const click = () => {
    const amount = manualMine();
    if (amount <= 0) return;
    // The player has learned the action — dismiss the "gather 50 Stone" hint on
    // the first click instead of nagging until they hit 50. (Idempotent.)
    completeTutorialStep('mineStone');
    sfx.pick();
    setPops((cur) => [...cur, { id: ++uid, x: 40 + Math.random() * 20, amount }].slice(-6));
  };

  return (
    <div className="mine-btn-dock">
      <button type="button" className="mine-btn" data-hint="mine-btn" onClick={click}>
        ⛏ Mine
      </button>
      {pops.map((p) => (
        <span
          key={p.id}
          className="mine-btn-float"
          style={{ left: `${p.x}%` }}
          onAnimationEnd={() => setPops((cur) => cur.filter((x) => x.id !== p.id))}
        >
          +{p.amount} 🪨
        </span>
      ))}
    </div>
  );
}
