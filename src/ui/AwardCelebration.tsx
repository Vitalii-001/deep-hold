import { useEffect, useRef } from 'react';
import { awardKey, awardLabel, awardKindLabel } from '../game/awardLabels';
import { useGame } from '../game/store';
import type { NewAward } from '../game/types';
import { sfx } from './sfx';
import { useUi } from './uiStore';

// King's Hall award signal (spec 2026-07-21): each fresh award becomes a royal
// proclamation. Awards already present on load are seeded silently; awards
// earned while an offline summary is open wait until it closes.
export function AwardCelebration() {
  const newAwards = useGame((s) => s.newAwards);
  const offlineSummary = useUi((u) => u.offlineSummary);
  const pushProclamation = useUi((u) => u.pushProclamation);
  const seen = useRef<Set<string>>(new Set());
  const seeded = useRef(false);
  const pendingAfterOffline = useRef<NewAward[]>([]);

  const proclaim = (awards: NewAward[]) => {
    for (const award of awards) {
      // Click-through: open the King's Hall tab that owns this award and scroll
      // to the exact card (trophies/artifacts have per-id anchors).
      const link =
        award.type === 'trophy'
          ? { tab: 'trophies', anchorId: `hall-trophy-${award.id}` }
          : award.type === 'artifact'
            ? { tab: 'artifacts', anchorId: `hall-artifact-${award.id}` }
            : { tab: 'records' };
      pushProclamation({
        title: `New ${awardKindLabel(award.type)}`,
        detail: awardLabel(award),
        emblem: 'decree',
        mood: 'royal',
        icon: award.type === 'trophy' ? 'trophies' : award.type === 'artifact' ? 'artifacts' : undefined,
        link,
      });
    }
    sfx.coin();
  };

  useEffect(() => {
    if (!seeded.current) {
      for (const award of newAwards) seen.current.add(awardKey(award));
      seeded.current = true;
      return;
    }

    const fresh: NewAward[] = [];
    for (const award of newAwards) {
      const key = awardKey(award);
      if (seen.current.has(key)) continue;
      seen.current.add(key);
      fresh.push(award);
    }

    if (fresh.length === 0) return;

    if (offlineSummary) {
      pendingAfterOffline.current = [...pendingAfterOffline.current, ...fresh];
      return;
    }

    proclaim(fresh);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [newAwards, offlineSummary]);

  useEffect(() => {
    if (offlineSummary || pendingAfterOffline.current.length === 0) return;
    const pending = pendingAfterOffline.current;
    pendingAfterOffline.current = [];
    proclaim(pending);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [offlineSummary]);

  return null;
}
