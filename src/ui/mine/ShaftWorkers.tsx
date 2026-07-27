import { type CSSProperties } from 'react';
import { MinerSprite } from './MinerSprite';

// Overflow miners (spec 2026-07-21): everyone past the 3 at the dig face works
// on the timber shaft-floors above it. Rendered inside .shaft-interior; takes
// the painted-beam y-anchors from MineWorld and fills the floors nearest the
// face upward. Purely visual — no economy here.

const PER_FLOOR = 2; // the shaft column is narrow; two dwarves read as a full crew
const X_SLOTS = ['30%', '66%']; // spread across the shaft width
// Stable-but-varied swing phases so the whole shaft doesn't hammer in unison.
const PHASES = [0.12, 0.55, 0.31, 0.78, 0.05, 0.63, 0.44, 0.9];

export function ShaftWorkers({ floorsPx, overflow }: { floorsPx: number[]; overflow: number }) {
  if (overflow <= 0 || floorsPx.length === 0) return null;

  // Floors nearest the dig face first (largest y = deepest floor), filling up.
  const floors = [...floorsPx].sort((a, b) => b - a);
  const nodes: { key: number; y: number; x: string; phase: number; flip: boolean }[] = [];
  let placed = 0;
  for (let f = 0; f < floors.length && placed < overflow; f += 1) {
    for (let slot = 0; slot < PER_FLOOR && placed < overflow; slot += 1) {
      nodes.push({
        key: placed,
        y: floors[f],
        x: X_SLOTS[slot % X_SLOTS.length],
        phase: PHASES[placed % PHASES.length],
        flip: slot % 2 === 1,
      });
      placed += 1;
    }
  }

  return (
    <div className="shaft-workers" aria-hidden="true">
      {nodes.map((n) => (
        <div
          key={n.key}
          className={`shaft-worker ${n.flip ? 'flip' : ''}`}
          style={{ top: n.y, left: n.x, '--swing-phase': n.phase } as CSSProperties}
        >
          <MinerSprite />
        </div>
      ))}
    </div>
  );
}
