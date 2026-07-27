import { expect, test } from 'vitest';
import { FACE_ROCK_TINT, faceRockTint } from './faceRockTint';
import { LAYERS, layerAtDepth } from '../../config/layers';

test('overridden layers use the art-direction tint, not the band colour', () => {
  expect(faceRockTint(130)).toBe(FACE_ROCK_TINT.coal);
  expect(faceRockTint(210)).toBe(FACE_ROCK_TINT.gold);
  expect(faceRockTint(720)).toBe(FACE_ROCK_TINT.obsidian);
  // the whole point of an override is that it differs from the band colour
  expect(faceRockTint(130)).not.toBe(layerAtDepth(130).color);
  expect(faceRockTint(720)).not.toBe(layerAtDepth(720).color);
});

test('layers without an override fall through to the band colour', () => {
  expect(faceRockTint(20)).toBe(layerAtDepth(20).color); // Topsoil
  expect(faceRockTint(30)).toBe(layerAtDepth(30).color); // Stone
  expect(faceRockTint(80)).toBe(layerAtDepth(80).color); // Iron Veins
  expect(faceRockTint(460)).toBe(layerAtDepth(460).color); // Gem Hollows
});

test('every layer resolves to a usable hex colour', () => {
  // A layer added to config later must work here with no edit — that is the
  // reason the table holds overrides only, not a full mapping.
  for (const layer of LAYERS) {
    expect(faceRockTint(layer.depth)).toMatch(/^#[0-9a-f]{6}$/i);
  }
});

test('every override key names a real layer', () => {
  const ids = new Set(LAYERS.map((l) => l.id));
  for (const id of Object.keys(FACE_ROCK_TINT)) {
    expect(ids.has(id)).toBe(true); // a typo'd key would silently never apply
  }
});
