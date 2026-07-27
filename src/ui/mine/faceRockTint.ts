import { layerAtDepth } from '../../config/layers';

// Colour of the broken stone on the dig-face floor (spec 2026-07-27).
//
// The default is the layer's own band colour, so the debris always matches the
// rock being cut and a newly added layer needs no edit here. The table below
// holds ONLY the layers whose band colour fails as a rock read at the face.
//
// This lives in UI, not src/config: tint is art direction, not balance — same
// rule that puts the discovery emblem/mood map in ui/events/eventPresentation.
export const FACE_ROCK_TINT: Record<string, string> = {
  coal: '#6b635a', // band #4a443e vanishes against the dark shaft interior
  obsidian: '#4a3d5c', // band #241a2e is near-black on near-black
  gold: '#a8933f', // band #c9a227 reads as treasure rather than as spoil
};

export function faceRockTint(depth: number): string {
  const layer = layerAtDepth(depth);
  return FACE_ROCK_TINT[layer.id] ?? layer.color;
}
