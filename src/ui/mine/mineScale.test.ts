import { expect, test } from 'vitest';
import { BEAM_FRACTIONS, BEAM_ROWS_PX, BG_TILE_RATIO, TILE_H, TILE_W } from './mineScale';

// These constants describe an image, so the strongest guard would read the PNG
// header and compare. That needs node:fs, which does not typecheck here (no
// @types/node), and Vite's ?inline choked on a 2.3 MB tile. What is left is the
// self-consistency check; the file-size match is enforced by re-running
// scripts/find-beams.ps1 when the art changes, per the note in mineScale.ts.

test('tile geometry is internally consistent', () => {
  expect(TILE_W).toBeGreaterThan(0);
  expect(TILE_H).toBeGreaterThan(0);
  expect(BG_TILE_RATIO).toBeCloseTo(TILE_H / TILE_W, 10);
});

test('beam anchors are ordered, inside the tile, and evenly spaced', () => {
  for (const row of BEAM_ROWS_PX) {
    expect(row).toBeGreaterThan(0);
    expect(row).toBeLessThan(TILE_H);
  }
  const gaps: number[] = [];
  for (let i = 1; i < BEAM_ROWS_PX.length; i++) {
    expect(BEAM_ROWS_PX[i]).toBeGreaterThan(BEAM_ROWS_PX[i - 1]);
    gaps.push(BEAM_ROWS_PX[i] - BEAM_ROWS_PX[i - 1]);
  }
  // The painted beams are a regular ladder (~228 px apart). A row measured off
  // the wrong image, or a typo'd digit, breaks that regularity long before it
  // becomes visible as a floating dwarf.
  const avg = gaps.reduce((a, b) => a + b, 0) / gaps.length;
  for (const g of gaps) expect(Math.abs(g - avg)).toBeLessThan(avg * 0.1);

  expect(BEAM_FRACTIONS).toHaveLength(BEAM_ROWS_PX.length);
  for (const f of BEAM_FRACTIONS) {
    expect(f).toBeGreaterThan(0);
    expect(f).toBeLessThan(1);
  }
});
