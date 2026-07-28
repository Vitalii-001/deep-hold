import { formatAwardCounts } from '../game/awardLabels';
import { formatDuration, formatNumber } from '../game/format';
import { AssistantPortrait } from './AssistantPortrait';
import { Icon } from './Icon';
import { useUi } from './uiStore';
import { useUiSettings } from './uiSettings';

export function OfflineModal() {
  const summary = useUi((u) => u.offlineSummary);
  const setOfflineSummary = useUi((u) => u.setOfflineSummary);
  const openKingsHall = useUi((u) => u.openKingsHall);
  const setSkipOfflineSummary = useUiSettings((s) => s.setSkipOfflineSummary);

  if (!summary) return null;

  const entries = Object.entries(summary.gained).filter(([, v]) => v >= 1);
  const close = () => setOfflineSummary(null);
  const skipFuture = () => {
    setSkipOfflineSummary(true);
    setOfflineSummary(null);
  };
  const viewKingsHall = () => {
    setOfflineSummary(null);
    openKingsHall();
  };

  return (
    <div className="modal-backdrop" onClick={close}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-greeting">
          <AssistantPortrait className="greeting-portrait" />
          <div>
            <h2>Welcome back, my King!</h2>
            <p className="desc">
              While you were away ({formatDuration(summary.elapsedSec)}), the dwarves kept the hold moving:
            </p>
            <p className="desc">
              {summary.rate >= 1
                ? 'The hold worked at full pace (100%).'
                : `The hold worked at ${Math.round(summary.rate * 100)}% pace while you were away.`}
            </p>
          </div>
        </div>

        {summary.events.length > 0 && (
          <ul>
            {summary.events.map((event) => (
              <li key={event}>{event}</li>
            ))}
          </ul>
        )}

        <ul>
          {entries.map(([k, v]) => (
            <li key={k}>
              <Icon id={k} /> +{formatNumber(v)}
            </li>
          ))}
          {summary.metersDug >= 1 && <li>Dug {formatNumber(summary.metersDug)} m deeper</li>}
        </ul>

        {summary.awards.length > 0 && (
          <div className="offline-honors">
            <strong>New Royal Honors</strong>
            <span>{formatAwardCounts(summary.awards)} await in King's Hall.</span>
          </div>
        )}

        <button className="offline-skip-btn" onClick={skipFuture}>
          Skip and don't show it next time
        </button>

        {summary.awards.length > 0 ? (
          <div className="modal-actions">
            <button onClick={close}>To work!</button>
            <button onClick={viewKingsHall}>View in King's Hall</button>
          </div>
        ) : (
          <button onClick={close}>To work!</button>
        )}
      </div>
    </div>
  );
}
