import { BALANCE } from '../../config/balance';
import { caveInChancePerSec, digSpeed } from '../economy';
import type { TickContext } from './context';

// Descent + cave-in risk (Bulk mining only — caveInChancePerSec is 0 for safe
// methods). The roll uses the time-step-safe exponential form:
// P(dt) = 1 - e^(-rate*dt), valid for both live ticks and offline chunks.
export function applyDigSystem(ctx: TickContext): TickContext {
  const s = ctx.prev;

  const ratePerSec = caveInChancePerSec(s);
  if (ratePerSec > 0 && s.caveInUntil <= ctx.now) {
    const chance = 1 - Math.exp(-ratePerSec * ctx.dt);
    if (ctx.rng() < chance) {
      ctx.caveInUntil = ctx.now + BALANCE.dig.caveIn.stunSec * 1000;
      ctx.resources.stone *= 1 - BALANCE.dig.caveIn.stoneLossRatio;
      ctx.caveInTriggered = true;
    }
  }

  // The starting shaft is blocked by rubble (spec 2026-07-21): descent waits
  // until a miner clears it. Clearing scales with morale (thirsty is slower).
  // A tick that finishes clearing spends its leftover dt descending, so no time
  // is lost at the boundary (matters for offline's coarse chunks).
  const clearSec = BALANCE.dig.rubbleClearSec;
  let digDt = ctx.dt;
  if (ctx.rubbleProgress < clearSec) {
    if (s.workers.miner < 1) return ctx; // nobody to break the rubble → nothing moves
    const workAvail = ctx.workMult * ctx.dt;
    const workNeeded = clearSec - ctx.rubbleProgress;
    if (workAvail <= workNeeded) {
      ctx.rubbleProgress += workAvail;
      return ctx; // still blocked this tick
    }
    ctx.rubbleProgress = clearSec;
    digDt = ctx.dt - workNeeded / ctx.workMult; // leftover real time descends below
  }

  ctx.depth = s.depth + digSpeed(s, ctx.now) * ctx.workMult * digDt;

  return ctx;
}
