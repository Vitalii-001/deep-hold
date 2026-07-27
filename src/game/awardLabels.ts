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

export function awardKey(award: NewAward): string {
  return `${award.type}:${award.id}`;
}

export function formatAwardCounts(awards: NewAward[]): string {
  const counts = awards.reduce(
    (acc, award) => ({ ...acc, [award.type]: (acc[award.type] ?? 0) + 1 }),
    {} as Partial<Record<AwardType, number>>,
  );

  return (Object.keys(KIND) as AwardType[])
    .filter((type) => (counts[type] ?? 0) > 0)
    .map((type) => {
      const count = counts[type] ?? 0;
      return `${count} ${KIND[type]}${count === 1 ? '' : 's'}`;
    })
    .join(', ');
}

export function formatRoyalHonorToast(awards: NewAward[]): string {
  if (awards.length === 0) return '';
  if (awards.length === 1) {
    const award = awards[0];
    return `Royal Hall: New ${awardKindLabel(award.type)} - ${awardLabel(award)}`;
  }
  return `Royal Hall: ${awards.length} new honors await`;
}
