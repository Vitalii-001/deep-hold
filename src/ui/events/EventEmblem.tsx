import type { EmblemKind } from './eventPresentation';

// Drawn event emblems (spec 2026-07-21). Inline SVG in the RockChunkIcon /
// FindIcon house style: one heavy outline color, cartoon fills, viewBox 40×40.
// Size is CSS-driven (.event-emblem { width/height: 100% }); the wrapper sets px.
// The mood glow is applied by CSS around the wrapper, not here.
const O = '#26170a';

export function EventEmblem({ kind }: { kind: EmblemKind }) {
  switch (kind) {
    case 'spring':
      // Blue water welling from grey rock, with a glint.
      return (
        <svg viewBox="0 0 40 40" className="event-emblem" aria-hidden="true">
          <path d="M4 30 L10 20 L18 26 L26 18 L34 26 L36 34 L4 34 Z" fill="#8a8178" stroke={O} strokeWidth="2" strokeLinejoin="round" />
          <path d="M20 6 q7 10 7 15 a7 7 0 0 1 -14 0 q0 -5 7 -15 z" fill="#5b86c9" stroke={O} strokeWidth="2.2" strokeLinejoin="round" />
          <path d="M17 20 q-1 4 2 6" stroke="#bcd6f2" strokeWidth="2" fill="none" strokeLinecap="round" />
        </svg>
      );
    case 'mushroom':
      // Glowing green cap on a pale stalk.
      return (
        <svg viewBox="0 0 40 40" className="event-emblem" aria-hidden="true">
          <rect x="16" y="20" width="8" height="15" rx="3" fill="#efe6cf" stroke={O} strokeWidth="2" />
          <path d="M6 21 q14 -18 28 0 q-14 7 -28 0 z" fill="#7fb355" stroke={O} strokeWidth="2.2" strokeLinejoin="round" />
          <circle cx="14" cy="15" r="2" fill="#d6f0b0" />
          <circle cx="24" cy="13" r="2.4" fill="#d6f0b0" />
          <circle cx="30" cy="17" r="1.6" fill="#d6f0b0" />
        </svg>
      );
    case 'shrine':
      // Standing stone carved with a hammer.
      return (
        <svg viewBox="0 0 40 40" className="event-emblem" aria-hidden="true">
          <path d="M11 36 L11 12 q9 -8 18 0 L29 36 Z" fill="#9c968c" stroke={O} strokeWidth="2.2" strokeLinejoin="round" />
          <rect x="18.5" y="18" width="3" height="13" rx="1.2" fill="#5a4632" stroke={O} strokeWidth="1.4" />
          <rect x="14" y="14" width="12" height="5" rx="1.6" fill="#6e6a62" stroke={O} strokeWidth="1.6" />
        </svg>
      );
    case 'banner':
      // Torn purple clan banner on a wooden pole, with a crown mark.
      return (
        <svg viewBox="0 0 40 40" className="event-emblem" aria-hidden="true">
          <line x1="11" y1="4" x2="11" y2="37" stroke="#7a4b2a" strokeWidth="3.2" strokeLinecap="round" />
          <path d="M11 6 L31 8 L31 26 L24 22 L27 30 L20 26 L11 30 Z" fill="#6C3FA3" stroke={O} strokeWidth="2" strokeLinejoin="round" />
          <path d="M16 14 l2 -3 2 3 2 -3 2 3 v3 h-8 z" fill="#F3B72B" stroke={O} strokeWidth="1.2" strokeLinejoin="round" />
        </svg>
      );
    case 'door':
      // Golden double-door with a bright light slit.
      return (
        <svg viewBox="0 0 40 40" className="event-emblem" aria-hidden="true">
          <path d="M8 36 L8 12 q12 -8 24 0 L32 36 Z" fill="#B86F16" stroke={O} strokeWidth="2.2" strokeLinejoin="round" />
          <path d="M11 34 L11 14 q9 -5 9 -5 L20 34 Z" fill="#F3B72B" stroke={O} strokeWidth="1.4" strokeLinejoin="round" />
          <path d="M29 34 L29 14 q-9 -5 -9 -5 L20 34 Z" fill="#e0a52a" stroke={O} strokeWidth="1.4" strokeLinejoin="round" />
          <rect x="19" y="10" width="2" height="24" fill="#fff4b0" />
          <circle cx="16" cy="23" r="1.4" fill={O} />
          <circle cx="24" cy="23" r="1.4" fill={O} />
        </svg>
      );
    case 'crystal':
      // Cluster of singing purple crystals with note ticks.
      return (
        <svg viewBox="0 0 40 40" className="event-emblem" aria-hidden="true">
          <polygon points="9,34 5,22 12,14 16,24" fill="#8A55C7" stroke={O} strokeWidth="1.8" strokeLinejoin="round" />
          <polygon points="30,34 34,20 27,13 24,24" fill="#8A55C7" stroke={O} strokeWidth="1.8" strokeLinejoin="round" />
          <polygon points="20,36 14,20 20,6 26,20" fill="#9a6cc4" stroke={O} strokeWidth="2.2" strokeLinejoin="round" />
          <polygon points="20,6 23,20 20,36 17,20" fill="#b78fe0" />
          <path d="M30 8 q4 1 4 5 M33 4 q5 1 5 7" stroke="#b78fe0" strokeWidth="1.6" fill="none" strokeLinecap="round" />
        </svg>
      );
    case 'gate':
      // Massive sealed stone gate arch with a rune lock.
      return (
        <svg viewBox="0 0 40 40" className="event-emblem" aria-hidden="true">
          <path d="M6 36 L6 16 a14 14 0 0 1 28 0 L34 36 Z" fill="#57524a" stroke={O} strokeWidth="2.2" strokeLinejoin="round" />
          <path d="M12 36 L12 16 a8 8 0 0 1 16 0 L28 36 Z" fill="#3b281d" stroke={O} strokeWidth="1.8" strokeLinejoin="round" />
          <circle cx="20" cy="22" r="5" fill="#6e6a62" stroke={O} strokeWidth="1.8" />
          <path d="M20 19 v6 M17.5 22 h5" stroke="#d5b5f4" strokeWidth="1.6" strokeLinecap="round" />
        </svg>
      );
    case 'vision':
      // Strange glowing eye / spore.
      return (
        <svg viewBox="0 0 40 40" className="event-emblem" aria-hidden="true">
          <circle cx="20" cy="20" r="15" fill="none" stroke="#d5b5f4" strokeWidth="2" opacity="0.7" />
          <path d="M6 20 q14 -12 28 0 q-14 12 -28 0 z" fill="#efe6cf" stroke={O} strokeWidth="2.2" strokeLinejoin="round" />
          <circle cx="20" cy="20" r="5.5" fill="#8A55C7" stroke={O} strokeWidth="1.8" />
          <circle cx="20" cy="20" r="2" fill={O} />
          <circle cx="20" cy="3" r="1.3" fill="#d5b5f4" />
          <circle cx="37" cy="20" r="1.3" fill="#d5b5f4" />
        </svg>
      );
    case 'decree':
    default:
      // Rolled scroll with a wax seal — the royal decree.
      return (
        <svg viewBox="0 0 40 40" className="event-emblem" aria-hidden="true">
          <rect x="9" y="7" width="22" height="24" rx="2" fill="#FFF8E8" stroke={O} strokeWidth="2" />
          <path d="M13 14 h14 M13 18 h14 M13 22 h10" stroke="#b8a67e" strokeWidth="1.6" strokeLinecap="round" />
          <rect x="6" y="6" width="4" height="26" rx="2" fill="#e8cfa2" stroke={O} strokeWidth="1.8" />
          <rect x="30" y="6" width="4" height="26" rx="2" fill="#e8cfa2" stroke={O} strokeWidth="1.8" />
          <circle cx="20" cy="31" r="5" fill="#C44832" stroke={O} strokeWidth="1.8" />
          <path d="M20 28.5 l1.5 1.6 -1.5 1.6 -1.5 -1.6 z" fill="#F3B72B" />
        </svg>
      );
  }
}
