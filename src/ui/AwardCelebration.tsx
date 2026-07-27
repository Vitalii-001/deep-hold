import { useEffect, useRef } from 'react';
import { useGame } from '../game/store';
import { useUi } from './uiStore';
import { awardKindLabel, awardLabel } from '../game/awardLabels';
import { sfx } from './sfx';

// Celebrates King's Hall awards as they're earned (NEW_FEATURES.md §4). Watches
// newAwards and toasts each one the first time it appears — awards already on
// the save at load are seeded silently so a reload doesn't re-celebrate them.
export function AwardCelebration() {
  const newAwards = useGame((s) => s.newAwards);
  const pushToast = useUi((u) => u.pushToast);
  const seen = useRef<Set<string>>(new Set());
  const seeded = useRef(false);

  useEffect(() => {
    if (!seeded.current) {
      for (const a of newAwards) seen.current.add(`${a.type}:${a.id}`);
      seeded.current = true;
      return;
    }
    let celebrated = false;
    for (const a of newAwards) {
      const key = `${a.type}:${a.id}`;
      if (seen.current.has(key)) continue;
      seen.current.add(key);
      pushToast(`⭐ ${awardKindLabel(a.type)}: ${awardLabel(a)}`);
      celebrated = true;
    }
    if (celebrated) sfx.coin();
  }, [newAwards, pushToast]);

  return null;
}
