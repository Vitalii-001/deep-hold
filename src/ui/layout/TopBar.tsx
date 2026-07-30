import { useGame } from '../../game/store';
import { useUi } from '../uiStore';
import { ResourceBar } from '../ResourceBar';
import { MuteButton } from '../MuteButton';
import { TopNav } from './TopNav';
import { LAYERS, layerAtDepth } from '../../config/layers';
import { BALANCE } from '../../config/balance';
import { dailyNudgeReady } from '../../game/daily';
import { getMiningForecast } from '../../game/forecast';
import { layerFeatureConfig } from '../../game/layerFeatures';
import { formatDuration } from '../../game/format';
import { sfx } from '../sfx';
import kingsHallSprite from '../../assets/buildings/kings-hall_v1.svg';

// Feast (Phase 1.4, §6.3): ale sink in the old Hall-button slot. Hidden until
// the first brewery; shows cost when ready, remaining time while active or
// cooling down. Placeholder styling — design pass comes later.
function FeastButton() {
  const brewery = useGame((s) => s.buildings.brewery);
  const ale = useGame((s) => s.resources.ale);
  const playedSec = useGame((s) => s.playedSec);
  const feastUntilSec = useGame((s) => s.feastUntilSec);
  const feastCooldownUntilSec = useGame((s) => s.feastCooldownUntilSec);
  const holdFeast = useGame((s) => s.holdFeast);
  const pushToast = useUi((u) => u.pushToast);

  if (brewery < 1) return null;

  const active = playedSec < feastUntilSec;
  const cooling = !active && playedSec < feastCooldownUntilSec;
  const affordable = ale >= BALANCE.feast.aleCost;
  const label = active
    ? `🍻 Feasting ${formatDuration(feastUntilSec - playedSec)}`
    : cooling
      ? `🍻 ${formatDuration(feastCooldownUntilSec - playedSec)}`
      : `🍻 Feast (${BALANCE.feast.aleCost}🍺)`;

  return (
    <button
      className={`feast-btn ${active ? 'active' : ''}`}
      disabled={active || cooling || !affordable}
      title={`Hold a feast: ${BALANCE.feast.aleCost} ale for +${Math.round((BALANCE.feast.productionMult - 1) * 100)}% production (${Math.round(BALANCE.feast.durationSec / 60)} min)`}
      onClick={() => {
        holdFeast();
        pushToast('🍻 The Hold feasts! Production surges.');
        sfx.burp();
      }}
    >
      {label}
    </button>
  );
}

export function TopBar() {
  const depth = useGame((s) => s.depth);
  const introSeen = useGame((s) => s.onboarding.introSeen);
  const miningMethod = useGame((s) => s.miningMethod);
  const newAwardsCount = useGame((s) => s.newAwards.length);
  const lastDailyClaimMs = useGame((s) => s.lastDailyClaimMs);
  const setActivePanel = useUi((u) => u.setActivePanel);
  const setCreditsOpen = useUi((u) => u.setCreditsOpen);
  const setSettingsOpen = useUi((u) => u.setSettingsOpen);
  const openKingsHall = useUi((u) => u.openKingsHall);
  const layer = layerAtDepth(depth);
  const next = LAYERS.find((l) => l.depth > depth);
  // Labels only, read off the current state — this component already re-renders
  // on every depth change, so a fresh read costs nothing extra here.
  const forecast = getMiningForecast(useGame.getState());
  const layerFeature = layerFeatureConfig(layer.id);
  const methodLabel = miningMethod === 'bulk' ? 'Bulk Rush' : forecast.method.name;
  // dailyNudgeReady, not dailyStatus().claimable: the grant is claimable from
  // the first frame of a new game, but badging it there fights the tutorial.
  // See the note in game/daily.ts.
  const dailyReady = introSeen && dailyNudgeReady(useGame.getState(), Date.now());
  void lastDailyClaimMs;
  const progress = next
    ? Math.min(100, ((depth - layer.depth) / (next.depth - layer.depth)) * 100)
    : 100;
  return (
    <header className="topbar">
      <button
        type="button"
        data-hint="king-hall"
        className="topbar-brand"
        onClick={() => openKingsHall()}
        title="Open King's Hall"
        aria-label="Open King's Hall"
      >
        <span className="king-portrait" aria-hidden="true">
          <img src={kingsHallSprite} alt="" draggable={false} />
        </span>
        <span className="topbar-brand-copy">
          <span className="topbar-brand-title">King's Hall</span>
          {(newAwardsCount > 0 || dailyReady) && (
            <span
              className="topbar-hall-badges"
              aria-label="Open King's Hall Office notifications"
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                openKingsHall('office');
              }}
            >
              {newAwardsCount > 0 && <span className="new-award-badge">New {newAwardsCount}</span>}
              {dailyReady && <span className="daily-ready-badge" title="Daily Crown Grant ready">📜</span>}
            </span>
          )}
          <span
            className="depth-progress"
            title={next ? `Next: ${next.name} at ${next.depth} m` : 'Deepest layer reached'}
          >
            <span className="depth-progress-label">
              {Math.floor(depth)} m · {layer.name}
            </span>
            {/* Absorbed from the old mine-frame chip. That chip repeated the
                layer name and the next-layer bar this block already showed;
                only the method, the hardness and the layer's signature tag were
                unique to it, so only those moved. */}
            <span className="depth-face-meta">
              {methodLabel} · Hardness: {forecast.hardnessLabel}
            </span>
            {layerFeature && (
              <span className="depth-face-feature" title={layerFeature.tagLabel}>
                {layerFeature.tagIcon} {layerFeature.tagLabel}
              </span>
            )}
            <span className="depth-progress-track">
              <span className="depth-progress-fill" style={{ width: `${progress}%` }} />
            </span>
          </span>
        </span>
      </button>
      <div className="topbar-main">
        <div className="topbar-row">
          <ResourceBar />
          <div className="topbar-actions">
            <FeastButton />
            {/* "Boosts", not "Shop": this opens the Ad Boosts panel, and with a
                real Trading Post now standing on the surface, two things called
                a shop is a trap. */}
            <button
              className="shop-btn"
              title="Ad Boosts — watch an ad for a temporary boost"
              onClick={() => setActivePanel('adBoosts')}
            >
              📺 Boosts
            </button>
            <button className="credits-link" onClick={() => setCreditsOpen(true)}>
              Credits
            </button>
            <button className="settings-btn" onClick={() => setSettingsOpen(true)} title="Settings">
              ⚙
            </button>
            <MuteButton />
          </div>
        </div>
        <TopNav />
      </div>
    </header>
  );
}
