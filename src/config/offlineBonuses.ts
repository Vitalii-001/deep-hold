// Offline yield bonuses (spec 2026-07-24-offline-rate-clamp-design.md). Keys are
// upgrade ids (state: `upgrades`) and modifier ids (state: `permanentBonuses`).
// Values are ADDITIVE fractions on top of BALANCE.offline.baseRate — never
// multipliers. They sum to exactly the headroom between baseRate and maxRate, so
// a full set lands on the ceiling with no purchase wasted; config.test.ts guards
// that property.
export const OFFLINE_BONUSES: Record<string, number> = {
  nightShift: 0.15,
  ancestralOverseers: 0.2,
  mastersLedger: 0.1,
  nightShiftPact: 0.05,
};
