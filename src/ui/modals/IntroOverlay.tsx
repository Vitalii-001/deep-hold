import { useEffect, useState } from 'react';
import { useGame } from '../../game/store';
import { useUi } from '../uiStore';
import { getCurrentGoal } from '../../game/charter';
import { INTRO_BEATS, INTRO_CTA, INTRO_SPEAKER } from '../../config/intro';
import { AssistantPortrait } from '../AssistantPortrait';
import { sfx } from '../sfx';

// First-run prologue (spec 2026-07-20-intro-overlay-design.md). Auto-shows on
// first load, reveals the three pillars in 3 beats, then drops the player into
// the mine with the first Royal Charter decree. Skippable at every beat;
// `onboarding.introSeen` persists so it never re-blocks.
export function IntroOverlay() {
  const introSeen = useGame((s) => s.onboarding.introSeen);
  const completeIntro = useGame((s) => s.completeIntro);
  const setActivePanel = useUi((u) => u.setActivePanel);
  const pushToast = useUi((u) => u.pushToast);
  const [beat, setBeat] = useState(0);

  // Restart at the first beat whenever the intro (re)opens — the component
  // stays mounted while hidden, so "Replay Intro" must rewind it.
  useEffect(() => {
    if (!introSeen) setBeat(0);
  }, [introSeen]);

  // On the ale beat, spotlight the real ale meter THROUGH the dim overlay so
  // the player learns where to watch morale. (Its ancestors create no stacking
  // context, so a raised z-index lifts it above the backdrop.)
  useEffect(() => {
    const el = document.querySelector('[data-hint="ale-status"]');
    if (!el) return;
    const on = !introSeen && INTRO_BEATS[beat]?.id === 'ale';
    el.classList.toggle('intro-highlight', on);
    return () => el.classList.remove('intro-highlight');
  }, [beat, introSeen]);

  if (introSeen) return null;

  const current = INTRO_BEATS[beat];
  const isLast = beat === INTRO_BEATS.length - 1;

  // Leave the prologue: mark it seen, surface the first decree, land on Overview.
  const finish = () => {
    completeIntro();
    setActivePanel('overview'); // the Charter card with the first decree lives here
    const decree = getCurrentGoal(useGame.getState());
    if (decree) pushToast(`Royal Charter: ${decree.goal.text}`);
    sfx.coin();
  };

  const next = () => (isLast ? finish() : setBeat((b) => b + 1));

  return (
    <div className="modal-backdrop intro-backdrop">
      <div className="intro-overlay" role="dialog" aria-label="Introduction">
        <button className="intro-skip-corner" onClick={finish}>
          Skip
        </button>

        <span className="intro-beat-icon">
          <AssistantPortrait className="intro-portrait" />
          <span className="intro-topic-badge" aria-hidden="true">{current.icon}</span>
        </span>
        <p className="eyebrow intro-speaker">{INTRO_SPEAKER}</p>
        <h2 className="intro-beat-title">{current.title}</h2>
        <p className="intro-beat-body">{current.body}</p>

        <div className="intro-dots" aria-hidden="true">
          {INTRO_BEATS.map((b, i) => (
            <span key={b.id} className={`intro-dot ${i === beat ? 'active' : ''}`} />
          ))}
        </div>

        <button className={`intro-next ${isLast ? 'intro-primary' : ''}`} onClick={next}>
          {isLast ? `⛏ ${INTRO_CTA}` : 'Next'}
        </button>
      </div>
    </div>
  );
}
