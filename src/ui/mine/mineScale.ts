// World scale shared by MineWorld and MineActivityLayer (1 m = 6 px).
// Lives in its own module so the activity layer doesn't import MineWorld
// (which mounts the activity layer — that would be a cycle).
export const PX_PER_M = 6;

// Geometry of the tiled shaft background, src/assets/layers/mine_bg_v2.png.
// The tile repeats vertically at `background-size: 100% auto`, so its rendered
// height is the shaft width x TILE_RATIO, and the painted cross-beams sit at
// fixed fractions of that height. Shaft workers stand on those y values.
//
// TILE_W/TILE_H MUST match the real file: mineScale.test.ts reads the PNG
// header and fails if they drift. They already drifted once — the art was
// swapped from a 1536-tall tile to this 1360-tall one and these numbers were
// left behind, which floated every dwarf off its beam.
//
// BEAM_ROWS_PX were measured off the artwork (rows where timber-coloured
// pixels span the shaft); re-measure with scripts/find-beams if the art changes.
export const TILE_W = 1024;
export const TILE_H = 1360;
export const BG_TILE_RATIO = TILE_H / TILE_W;
export const BEAM_ROWS_PX = [175, 411, 633, 861, 1093, 1321];
export const BEAM_FRACTIONS = BEAM_ROWS_PX.map((y) => y / TILE_H);
