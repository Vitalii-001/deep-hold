import { layerAtDepth } from '../../config/layers';

// Presentation-only mapping for special-moment surfaces (spec
// 2026-07-21-special-moments-design.md). Lives in UI, NOT config: emblem/mood
// are art direction, not balance.
export type MoodId = 'spring' | 'fungus' | 'iron' | 'clan' | 'gold' | 'crystal' | 'gate' | 'strange' | 'royal';
export type EmblemKind = 'spring' | 'mushroom' | 'shrine' | 'banner' | 'door' | 'crystal' | 'gate' | 'vision' | 'decree';

interface EventPresentation {
  emblem: EmblemKind;
  mood: MoodId;
}

export const DISCOVERY_PRESENTATION: Record<string, EventPresentation> = {
  coldSpring: { emblem: 'spring', mood: 'spring' },
  mushroomNook: { emblem: 'mushroom', mood: 'fungus' },
  ironShrine: { emblem: 'shrine', mood: 'iron' },
  clanBanner: { emblem: 'banner', mood: 'clan' },
  goldenDoor: { emblem: 'door', mood: 'gold' },
  crystalChoir: { emblem: 'crystal', mood: 'crystal' },
  sealedGate: { emblem: 'gate', mood: 'gate' },
  singingMold: { emblem: 'vision', mood: 'strange' },
  blueVisions: { emblem: 'vision', mood: 'strange' },
};

// MoodId -> CSS glow color, all from the palette tokens.
export const MOOD_COLOR: Record<MoodId, string> = {
  spring: 'var(--rare)',
  fungus: 'var(--grass)',
  iron: 'var(--warning)',
  clan: 'var(--royal)',
  gold: 'var(--gold)',
  crystal: 'var(--crystal)',
  gate: 'var(--danger)',
  strange: 'var(--quest-glow)',
  royal: 'var(--royal)',
};

// Fallback for any discovery id not in the map: a plain decree emblem, mood
// picked loosely by depth (deeper = rarer feel). Keeps the modal robust if a
// new discovery is added to config without a presentation entry.
export function discoveryPresentation(id: string, depth: number): EventPresentation {
  const known = DISCOVERY_PRESENTATION[id];
  if (known) return known;
  const layer = layerAtDepth(depth);
  const mood: MoodId = layer.baseYield.gem ? 'crystal' : layer.baseYield.gold ? 'gold' : 'strange';
  return { emblem: 'decree', mood };
}
