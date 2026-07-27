import type { AwardType, NewAward } from './types';
import { TROPHY_MAP } from '../config/trophies';
import { ARTIFACT_MAP } from '../config/artifacts';
import { FIND_MAP } from '../config/finds';

// Human-readable name for a King's Hall award (§4 celebration + Office tab).

export function awardLabel(award: NewAward): string {
  if (award.type === 'trophy') return TROPHY_MAP[award.id]?.title ?? award.id;
  if (award.type === 'artifact') return ARTIFACT_MAP[award.id]?.title ?? award.id;
  if (award.type === 'find') return FIND_MAP[award.id]?.name ?? award.id;
  if (award.id === 'bestOfflineYield') return 'Best Offline Yield';
  return award.id;
}

const KIND: Record<AwardType, string> = {
  trophy: 'Trophy',
  artifact: 'Artifact',
  find: 'Find',
  record: 'Record',
};

export function awardKindLabel(type: AwardType): string {
  return KIND[type];
}
