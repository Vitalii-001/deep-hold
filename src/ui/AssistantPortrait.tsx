import portraitUrl from '../assets/characters/assistang-icon.webp';

// The Royal Steward — the King's advisor who guides the player. Shown wherever
// he speaks (intro, offline welcome-back, tutorial hints). `className` tunes the
// size/shape per surface.
export function AssistantPortrait({ className = '' }: { className?: string }) {
  return (
    <img
      src={portraitUrl}
      alt="Royal Steward"
      className={`assistant-portrait ${className}`.trim()}
      draggable={false}
    />
  );
}
