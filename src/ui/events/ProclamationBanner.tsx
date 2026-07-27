import { useEffect, type CSSProperties } from 'react';
import { useUi } from '../uiStore';
import { EventEmblem } from './EventEmblem';
import { AssistantPortrait } from '../AssistantPortrait';
import { Icon } from '../Icon';
import { MOOD_COLOR } from './eventPresentation';

// Non-blocking royal proclamation for honor-tier moments (spec 2026-07-21).
// Shows the head of the queue; auto-dismisses after a minimum dwell; the next
// unfurls after. A close button lets the player dismiss it early.
const SHOW_MS = 5000;

export function ProclamationBanner() {
  const current = useUi((u) => u.proclamations[0] ?? null);
  const dismiss = useUi((u) => u.dismissProclamation);
  const openKingsHall = useUi((u) => u.openKingsHall);

  useEffect(() => {
    if (!current) return;
    const h = setTimeout(() => dismiss(current.id), SHOW_MS);
    return () => clearTimeout(h);
  }, [current, dismiss]);

  if (!current) return null;

  // Click the banner → open the King's Hall at the linked tab/card, then dismiss.
  const open = () => {
    if (current.link) openKingsHall(current.link.tab, current.link.anchorId);
    dismiss(current.id);
  };

  return (
    <div className="proclamation-layer" aria-live="polite">
      <div
        key={current.id}
        className={`proclamation mood-${current.mood} ${current.link ? 'clickable' : ''}`}
        style={{ '--mood': MOOD_COLOR[current.mood] } as CSSProperties}
        role={current.link ? 'button' : 'status'}
        onClick={current.link ? open : undefined}
      >
        <span className="proclamation-emblem" aria-hidden="true">
          {current.icon ? <Icon id={current.icon} /> : <EventEmblem kind={current.emblem} />}
        </span>
        <div className="proclamation-body">
          <p className="eyebrow">Royal Proclamation</p>
          <strong className="proclamation-title">{current.title}</strong>
          {current.detail && <span className="proclamation-detail">{current.detail}</span>}
        </div>
        <AssistantPortrait className="proclamation-steward" />
        <button
          type="button"
          className="proclamation-close"
          aria-label="Dismiss"
          onClick={(e) => {
            e.stopPropagation();
            dismiss(current.id);
          }}
        >
          ✕
        </button>
      </div>
    </div>
  );
}
