import { useCallback, useEffect, useState } from 'react';
import { ARTIFACTS, DISPLAYED_ARTIFACT_LIMIT } from '../../config/artifacts';
import { BREW_MODE_LIST } from '../../config/brewModes';
import { DISCOVERIES } from '../../config/discoveries';
import { LAYERS, layerAtDepth, nextLayer } from '../../config/layers';
import { FINDS, LAYER_SET_BONUSES } from '../../config/finds';
import { completedLayerSetBonuses, findsOfLayer } from '../../game/finds';
import { FindIcon } from '../mine/FindIcon';
import { MARKET_PERKS, SELLABLES } from '../../config/market';
import { sellPrice } from '../../game/market';
import { MINING_METHODS } from '../../config/miningMethods';
import { SURVEY_BONUSES } from '../../config/survey';
import { TROPHIES } from '../../config/trophies';
import { getCharterProgress } from '../../game/charter';
import { aleStorage, productionRates, surveySpeedMult, totalWorkers } from '../../game/economy';
import { getAleForecast, getBottlenecks, getNextBestActions } from '../../game/forecast';
import { dailyStatus } from '../../game/daily';
import { awardLabel, formatAwardCounts } from '../../game/awardLabels';
import { formatDuration, formatNumber } from '../../game/format';
import { useGame } from '../../game/store';
import type { AwardType, GameState, ResourceId } from '../../game/types';
import { Icon } from '../Icon';
import { sfx } from '../sfx';
import { useUi } from '../uiStore';
import { useMineCamera } from '../mineCamera';

type HallTab =
  | 'office'
  | 'cellar'
  | 'ledger'
  | 'discoveries'
  | 'collection'
  | 'market'
  | 'artifacts'
  | 'trophies'
  | 'records';

// `available` hides a room entry until its gate is met (Market needs the Trading Post).
const TABS: { id: HallTab; label: string; clears?: AwardType; available?: (s: GameState) => boolean }[] = [
  { id: 'office', label: 'Office' },
  { id: 'cellar', label: 'Cellar' },
  { id: 'ledger', label: 'Ledger' },
  { id: 'discoveries', label: 'Discoveries' },
  { id: 'collection', label: 'Collection', clears: 'find' },
  { id: 'market', label: 'Market', available: (s) => s.buildings.tradingPost >= 1 },
  { id: 'artifacts', label: 'Artifacts', clears: 'artifact' },
  { id: 'trophies', label: 'Trophies', clears: 'trophy' },
  { id: 'records', label: 'Records', clears: 'record' },
];

const ROOM_ICON_TABS: HallTab[] = [
  'office',
  'cellar',
  'ledger',
  'discoveries',
  'collection',
  'artifacts',
  'trophies',
  'records',
];

function isRoomIconTab(tab: HallTab) {
  return ROOM_ICON_TABS.includes(tab);
}

function unreadRecordIds() {
  return useGame.getState().newAwards.filter((award) => award.type === 'record').map((award) => award.id);
}

function HallTabContent({ tab, recordHighlights = [] }: { tab: HallTab; recordHighlights?: string[] }) {
  return (
    <>
      {tab === 'office' && <OfficeTab />}
      {tab === 'cellar' && <CellarTab />}
      {tab === 'ledger' && <LedgerTab />}
      {tab === 'discoveries' && <DiscoveriesTab />}
      {tab === 'collection' && <CollectionTab />}
      {tab === 'market' && <MarketTab />}
      {tab === 'artifacts' && <ArtifactsTab />}
      {tab === 'trophies' && <TrophiesTab />}
      {tab === 'records' && <RecordsTab highlightIds={recordHighlights} />}
    </>
  );
}

function unreadCountForTab(tab: HallTab, awards: GameState['newAwards']) {
  const awardTypeByTab: Partial<Record<HallTab, AwardType>> = {
    collection: 'find',
    artifacts: 'artifact',
    trophies: 'trophy',
    records: 'record',
  };
  const awardType = awardTypeByTab[tab];
  return awardType ? awards.filter((award) => award.type === awardType).length : 0;
}

function resourceReport(gained: Partial<Record<ResourceId, number>>): string {
  const entries = Object.entries(gained)
    .filter(([, value]) => (value ?? 0) >= 1)
    .map(([id, value]) => `+${formatNumber(value ?? 0)} ${id}`)
    .slice(0, 3);
  return entries.length > 0 ? entries.join(', ') : 'No major resource gain.';
}

function OfficeTab() {
  const s = useGame();
  const latestOfflineSummary = useUi((u) => u.latestOfflineSummary);
  const pushToast = useUi((u) => u.pushToast);
  const charter = getCharterProgress(s);
  const current = charter.current;
  const newAwards = s.newAwards;
  const actions = getNextBestActions(s, Date.now());
  const awardsNewestFirst = [...newAwards].reverse();
  const latestAward = awardsNewestFirst[0];
  const latestTrophy = awardsNewestFirst.find((a) => a.type === 'trophy');
  const latestRecord = awardsNewestFirst.find((a) => a.type === 'record');
  const daily = dailyStatus(s, Date.now());

  const claimDaily = () => {
    const reward = useGame.getState().claimDaily();
    if (reward > 0) {
      pushToast(`\uD83D\uDCDC Daily Crown Grant: +${formatNumber(reward)} Crowns`);
      sfx.coin();
    }
  };

  return (
    <div className="hall-tab-body office-grid">
      <div className="hall-card office-card">
        <p className="eyebrow">Current Decree</p>
        {current ? (
          <>
            <strong>{current.chapter.title}</strong>
            <span>{current.goal.text}</span>
            <p className="desc">
              {formatNumber(Math.min(current.current, current.target))} / {formatNumber(current.target)}
            </p>
          </>
        ) : (
          <>
            <strong>Royal Charter Complete</strong>
            <p className="desc">Every decree in the current charter has been honored.</p>
          </>
        )}
      </div>

      <div className="hall-card office-card">
        <p className="eyebrow">Latest Report</p>
        {latestOfflineSummary ? (
          <>
            <strong>{formatDuration(latestOfflineSummary.elapsedSec)} away</strong>
            <span>{resourceReport(latestOfflineSummary.gained)}</span>
            <p className="desc">Dug {formatNumber(Math.max(0, latestOfflineSummary.metersDug))} m deeper.</p>
          </>
        ) : (
          <>
            <strong>No offline report yet</strong>
            <p className="desc">Close the game long enough for the night shift to report back.</p>
          </>
        )}
      </div>

      <div className={`hall-card office-card office-inbox-card ${newAwards.length > 0 ? 'new office-inbox-card--new' : ''}`}>
        <div className="office-card-heading">
          <p className="eyebrow">Royal Inbox</p>
          {newAwards.length > 0 && <span className="office-inbox-badge">New</span>}
        </div>
        {newAwards.length > 0 ? (
          <>
            <strong>Unread Honors</strong>
            <span>{formatAwardCounts(newAwards)} await review.</span>
            {latestTrophy && <p className="desc">Latest Trophy: {awardLabel(latestTrophy)}</p>}
            {latestRecord && <p className="desc">Latest Record: {awardLabel(latestRecord)}</p>}
            {!latestTrophy && !latestRecord && latestAward && (
              <p className="desc">Latest Honor: {awardLabel(latestAward)}</p>
            )}
          </>
        ) : (
          <>
            <strong>No new awards</strong>
            <p className="desc">Keep mining, brewing and reporting records to fill the hall.</p>
          </>
        )}
      </div>

      <div className="hall-card office-card">
        <p className="eyebrow">Recommended Ambition</p>
        <div className="hall-list">
          {actions.map((action) => (
            <div key={action.id} className="milestone-row">
              <span className="milestone-mark">{'->'}</span>
              <div className="row-main">
                <strong>{action.title}</strong>
                <p className="desc">{action.detail}</p>
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className={`hall-card office-card daily-card ${daily.claimable ? 'ready' : ''}`}>
        <p className="eyebrow">Daily Crown Grant</p>
        <strong>
          🔥 Streak {daily.streak} · +{formatNumber(daily.reward)} <Icon id="crown" />
        </strong>
        <span className="desc">A Crown for every day the King returns to the hold.</span>
        <button
          type="button"
          className="mini-action daily-claim"
          disabled={!daily.claimable}
          onClick={claimDaily}
        >
          {daily.claimable ? 'Claim' : `Next in ${formatDuration(daily.nextClaimInMs / 1000)}`}
        </button>
      </div>
    </div>
  );
}

function CellarTab() {
  const s = useGame();
  const forecast = getAleForecast(s, Date.now());
  const timeLine =
    forecast.timeToDry !== null
      ? `Dry in ${formatDuration(forecast.timeToDry)}`
      : forecast.timeToFull !== null
        ? `Full in ${formatDuration(forecast.timeToFull)}`
        : 'Stable cellar';

  return (
    <div className="hall-tab-body">
      <div className="hall-section-title">
        <strong>Ale Cellar</strong>
        <span className="desc">Storage {formatNumber(s.resources.ale)} / {formatNumber(forecast.storage)}</span>
      </div>

      <div className="artifact-shelf">
        {BREW_MODE_LIST.map((mode) => (
          <div key={mode.id} className={`hall-card ${s.brewMode === mode.id ? 'active' : ''}`}>
            <strong>{mode.name}</strong>
            <span className="desc">{mode.description}</span>
            <span className="desc">Brew rate x{mode.brewRateMult}</span>
          </div>
        ))}
      </div>

      <div className="stat-grid">
        <div className="stat-row">
          <span>Net Ale</span>
          <strong>{forecast.netAle >= 0 ? '+' : ''}{formatNumber(forecast.netAle)}/s</strong>
        </div>
        <div className="stat-row">
          <span>Forecast</span>
          <strong>{timeLine}</strong>
        </div>
        <div className="stat-row">
          <span>Morale</span>
          <strong>{forecast.moraleState} x{forecast.moraleMult.toFixed(2)}</strong>
        </div>
        <div className="stat-row">
          <span>Feast History</span>
          <strong>{formatNumber(s.records.feastsHeld)} held</strong>
        </div>
        <div className="stat-row">
          <span>Total Brewed</span>
          <strong>{formatNumber(s.records.totalAleBrewed)}</strong>
        </div>
        <div className="stat-row">
          <span>Longest Merry Shift</span>
          <strong>{formatDuration(s.records.longestMerryShiftSec)}</strong>
        </div>
      </div>
    </div>
  );
}

function LedgerTab() {
  const s = useGame();
  const now = Date.now();
  const layer = layerAtDepth(s.depth);
  const next = nextLayer(s.depth);
  const method = MINING_METHODS[s.miningMethod];
  const rates = productionRates(s, now);
  const bottleneck = getBottlenecks(s, now)[0];
  const bonusId = s.surveyBonuses[layer.id];
  const bonus = SURVEY_BONUSES.find((b) => b.id === bonusId);

  return (
    <div className="hall-tab-body">
      <div className="hall-card">
        <p className="eyebrow">Current Bottleneck</p>
        <strong>{bottleneck?.label ?? 'None'}</strong>
        <span className="desc">{bottleneck?.hint ?? 'The hold is balanced for now.'}</span>
      </div>

      <div className="stat-grid">
        <div className="stat-row">
          <span>Layer</span>
          <strong>{layer.name}</strong>
        </div>
        <div className="stat-row">
          <span>Next Deposit</span>
          <strong>{next ? `${next.name} at ${formatNumber(next.depth)} m` : 'Sealed Gate'}</strong>
        </div>
        <div className="stat-row">
          <span>Method</span>
          <strong>{method.name}</strong>
        </div>
        <div className="stat-row">
          <span>Best Vein</span>
          <strong>{bonus?.name ?? 'No surveyed bonus here'}</strong>
        </div>
        <div className="stat-row">
          <span>Stone Rate</span>
          <strong>{formatNumber(rates.mining)}/s</strong>
        </div>
        <div className="stat-row">
          <span>Ore Rate</span>
          <strong>{formatNumber(rates.secondary.ore ?? 0)}/s</strong>
        </div>
        <div className="stat-row">
          <span>Gold Rate</span>
          <strong>{formatNumber(rates.secondary.gold ?? 0)}/s</strong>
        </div>
        <div className="stat-row">
          <span>Smelt Rate</span>
          <strong>{formatNumber(rates.smelt)}/s</strong>
        </div>
        <div className="stat-row">
          <span>Dig Speed</span>
          <strong>{formatNumber(rates.dig)} m/s</strong>
        </div>
        <div className="stat-row">
          <span>Survey Speed</span>
          <strong>x{surveySpeedMult(s).toFixed(2)}</strong>
        </div>
      </div>
    </div>
  );
}

function DiscoveriesTab() {
  const discoveriesSeen = useGame((s) => s.discoveriesSeen);
  const discoveryChoices = useGame((s) => s.discoveryChoices);
  return (
    <div className="hall-tab-body">
      <p className="desc">Found {discoveriesSeen.length}/{DISCOVERIES.length}. Discoveries are unearthed deeper in the mountain.</p>
      <div className="discovery-shelf">
        {DISCOVERIES.map((d) => {
          const seen = discoveriesSeen.includes(d.id);
          const choice = d.options.find((o) => o.id === discoveryChoices[d.id]);
          return (
            <div key={d.id} className={`hall-card ${seen ? '' : 'locked'}`}>
              <strong>{seen ? d.name : '???'}</strong>
              <span className="desc">
                {seen && choice ? `${d.depth} m - ${choice.label}` : 'Found deeper in the mountain.'}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function MarketTab() {
  const s = useGame();
  const sell = useGame((st) => st.sellResource);
  const buy = useGame((st) => st.buyMarketPerk);

  return (
    <div className="hall-tab-body">
      <div className="hall-section-title">
        <strong>Trading Post</strong>
        <span className="desc"><Icon id="crown" /> {formatNumber(s.crowns)} Crowns</span>
      </div>

      <p className="eyebrow">Sell Surplus</p>
      <div className="market-sell">
        {SELLABLES.map((sc) => {
          const have = s.resources[sc.resource];
          const price = sellPrice(s, sc.resource);
          return (
            <div key={sc.resource} className="market-row">
              <span className="market-row-res">
                <Icon id={sc.resource} /> {formatNumber(have)}
              </span>
              <span className="desc">@ {price.toFixed(2)} <Icon id="crown" /></span>
              <span className="market-row-actions">
                <button type="button" className="mini-action" disabled={have < 10} onClick={() => sell(sc.resource, 10)}>
                  Sell 10
                </button>
                <button type="button" className="mini-action" disabled={have < 1} onClick={() => sell(sc.resource, have)}>
                  Sell all
                </button>
              </span>
            </div>
          );
        })}
      </div>

      <p className="eyebrow">Royal Perks</p>
      <div className="artifact-shelf">
        {MARKET_PERKS.map((perk) => {
          const owned = s.marketPerks.includes(perk.id);
          const affordable = s.crowns >= perk.costCrowns;
          return (
            <div key={perk.id} className={`hall-card ${owned ? 'displayed' : ''}`}>
              <strong>{perk.name}</strong>
              <span className="desc">{perk.description}</span>
              {owned ? (
                <span className="desc">Owned</span>
              ) : (
                <button type="button" className="mini-action" disabled={!affordable} onClick={() => buy(perk.id)}>
                  {perk.costCrowns} <Icon id="crown" />
                </button>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

function CollectionTab() {
  const findsCollected = useGame((s) => s.findsCollected);
  const collected = new Set(findsCollected);
  const completedSets = new Set(completedLayerSetBonuses(findsCollected).map((b) => b.layerId));
  const layersWithFinds = LAYERS.filter((l) => findsOfLayer(l.id).length > 0);

  return (
    <div className="hall-tab-body">
      <div className="hall-section-title">
        <strong>Collection</strong>
        <span className="desc">{collected.size}/{FINDS.length} finds unearthed</span>
      </div>
      <p className="desc">Finds are dug up from rock chunks in the shaft. Complete a layer's set for a permanent bonus.</p>

      {layersWithFinds.map((layer) => {
        const items = findsOfLayer(layer.id);
        const got = items.filter((f) => collected.has(f.id)).length;
        const bonus = LAYER_SET_BONUSES.find((b) => b.layerId === layer.id);
        const setDone = completedSets.has(layer.id);
        return (
          <div key={layer.id} className="find-layer-group">
            <div className="find-layer-head">
              <strong style={{ color: layer.color }}>{layer.name}</strong>
              <span className="desc">{got}/{items.length}</span>
              {bonus && (
                <span className={`find-set-badge ${setDone ? 'done' : ''}`} title={bonus.description}>
                  {setDone ? `✓ ${bonus.name} · ${bonus.description}` : `Set: ${bonus.description}`}
                </span>
              )}
            </div>
            <div className="find-shelf">
              {items.map((f) => {
                const has = collected.has(f.id);
                return (
                  <div key={f.id} className={`hall-card find-card rarity-${f.rarity} ${has ? '' : 'locked'}`}>
                    <span className="find-card-icon" aria-hidden="true">
                      {has ? (
                        <FindIcon category={f.category} rarity={f.rarity} />
                      ) : (
                        <span className="find-locked">?</span>
                      )}
                    </span>
                    <strong>{has ? f.name : '???'}</strong>
                    <span className="desc">{has ? f.description : 'Undiscovered — dig this layer.'}</span>
                    {has && <span className="find-flavor">{f.flavor}</span>}
                  </div>
                );
              })}
            </div>
          </div>
        );
      })}
    </div>
  );
}

function ArtifactsTab() {
  const artifactsFound = useGame((s) => s.artifactsFound);
  const displayedArtifacts = useGame((s) => s.displayedArtifacts);
  const toggleDisplayedArtifact = useGame((s) => s.toggleDisplayedArtifact);
  const slotsLeft = DISPLAYED_ARTIFACT_LIMIT - displayedArtifacts.length;

  return (
    <div className="hall-tab-body">
      <div className="artifact-shelf">
        {ARTIFACTS.map((artifact) => {
          const found = artifactsFound.includes(artifact.id);
          const displayed = displayedArtifacts.includes(artifact.id);
          const canDisplay = found && (displayed || slotsLeft > 0);
          return (
            <div key={artifact.id} id={`hall-artifact-${artifact.id}`} className={`hall-card artifact-card ${found ? '' : 'locked'} ${displayed ? 'displayed' : ''}`}>
              <span className="artifact-icon" aria-hidden="true">{found ? artifact.icon : 'LOCK'}</span>
              <strong>{found ? artifact.title : '???'}</strong>
              {displayed && <span className="artifact-display-badge">Displayed</span>}
              <span className="desc">{found ? artifact.description : artifact.lockedHint}</span>
              <span className="desc">{found ? artifact.effectDescription : 'Locked'}</span>
              {found && (
                <button type="button" className="mini-action" disabled={!canDisplay} onClick={() => toggleDisplayedArtifact(artifact.id)}>
                  {displayed ? 'Remove' : slotsLeft > 0 ? 'Display' : 'Slots full'}
                </button>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

const TROPHY_SPRITE_CLASS_BY_ID: Partial<Record<string, string>> = {
  firstCask: 'trophy-icon--first-cask',
  noDryShift: 'trophy-icon--no-dry-shift',
  masterBrewer: 'trophy-icon--master-brewer',
  strikebreaker: 'trophy-icon--strikebreaker',
  cleanHaulage: 'trophy-icon--clean-haulage',
};

function TrophiesTab() {
  const trophiesEarned = useGame((s) => s.trophiesEarned);
  const newAwards = useGame((s) => s.newAwards);
  const unread = new Set(newAwards.filter((a) => a.type === 'trophy').map((a) => a.id));

  return (
    <div className="hall-tab-body">
      <p className="desc">Trophies mark Ale mastery and value-over-volume mining records.</p>
      <div className="trophy-wall">
        {TROPHIES.map((trophy) => {
          const won = trophiesEarned.includes(trophy.id);
          const spriteClass = won ? TROPHY_SPRITE_CLASS_BY_ID[trophy.id] : undefined;
          return (
            <div key={trophy.id} id={`hall-trophy-${trophy.id}`} className={`hall-card trophy trophy--${trophy.id} ${won ? '' : 'locked'} ${unread.has(trophy.id) ? 'new' : ''}`}>
              <span className={`trophy-icon ${spriteClass ?? ''}`} aria-hidden="true">
                {spriteClass ? '' : won ? trophy.icon : 'LOCK'}
              </span>
              <strong>{won ? trophy.title : '???'}</strong>
              <span className="desc">{won ? trophy.description : trophy.lockedHint}</span>
              <span className={`trophy-category trophy-category--${trophy.category}`}>
                {trophy.category === 'ale' ? 'Ale Trophy' : 'Mining Trophy'}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function RecordsTab({ highlightIds = [] }: { highlightIds?: string[] }) {
  const s = useGame();
  const highlighted = new Set(highlightIds);
  const buildingsBuilt = Object.values(s.buildings).reduce((n, lv) => n + lv, 0);
  const bestOffline = Object.entries(s.records.bestOfflineYield)
    .filter(([, value]) => (value ?? 0) > 0)
    .map(([id, value]) => `${formatNumber(value ?? 0)} ${id}`)
    .join(', ');
  const records: { id: string; label: string; value: string }[] = [
    { id: 'currentDepth', label: 'Current Depth', value: `${formatNumber(s.depth)} m` },
    { id: 'currentLayer', label: 'Current Layer', value: layerAtDepth(s.depth).name },
    { id: 'workersHired', label: 'Workers Hired', value: String(totalWorkers(s)) },
    { id: 'buildingsBuilt', label: 'Buildings Built', value: String(buildingsBuilt) },
    { id: 'upgradesOwned', label: 'Upgrades Owned', value: String(s.upgrades.length) },
    { id: 'aleStorage', label: 'Ale Storage', value: formatNumber(aleStorage(s)) },
    { id: 'totalAleBrewed', label: 'Total Ale Brewed', value: formatNumber(s.records.totalAleBrewed) },
    { id: 'totalAleConsumed', label: 'Total Ale Consumed', value: formatNumber(s.records.totalAleConsumed) },
    { id: 'longestMerryShiftSec', label: 'Longest Merry Shift', value: formatDuration(s.records.longestMerryShiftSec) },
    { id: 'caveInsSurvived', label: 'Cave-ins Survived', value: formatNumber(s.records.caveInsSurvived) },
    { id: 'totalOreMined', label: 'Ore Mined', value: formatNumber(s.records.totalOreMined) },
    { id: 'totalGoldMined', label: 'Gold Mined', value: formatNumber(s.records.totalGoldMined) },
    { id: 'totalIngotsSmelted', label: 'Ingots Smelted', value: formatNumber(s.records.totalIngotsSmelted) },
    { id: 'bestOfflineYield', label: 'Best Offline Yield', value: bestOffline || 'None yet' },
  ];
  return (
    <div className="hall-tab-body">
      <div className="stat-grid">
        {records.map(({ id, label, value }) => {
          const isNew = highlighted.has(id);
          return (
            <div key={id} className={`stat-row record-row ${isNew ? 'record-row--new' : ''}`}>
              <span className="record-label">
                {label}
                {isNew && <em className="record-new-badge">New</em>}
              </span>
              <strong>{value}</strong>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function KingsHallModal() {
  const open = useUi((u) => u.kingsHallOpen);
  const closeKingsHall = useUi((u) => u.closeKingsHall);
  const requestedTab = useUi((u) => u.kingsHallTab);
  const requestedAnchor = useUi((u) => u.kingsHallAnchor);
  const consumeKingsHallNav = useUi((u) => u.consumeKingsHallNav);
  const clearNewAwards = useGame((s) => s.clearNewAwards);
  const newAwards = useGame((s) => s.newAwards);
  const newAwardsCount = newAwards.length;
  const displayedArtifactCount = useGame((s) => s.displayedArtifacts.length);
  const dailyReady = useGame((s) => dailyStatus(s, Date.now()).claimable && s.onboarding.introSeen);
  const [activeTab, setActiveTab] = useState<HallTab>('market');
  const [popupTab, setPopupTab] = useState<HallTab | null>(null);
  const [recordHighlights, setRecordHighlights] = useState<string[]>([]);
  const popupConfig = popupTab ? TABS.find((t) => t.id === popupTab) : null;

  const captureHighlightsForTab = useCallback((tab: HallTab) => {
    setRecordHighlights(tab === 'records' ? unreadRecordIds() : []);
  }, []);

  const clearOfficeUnread = useCallback(() => {
    if (useGame.getState().newAwards.length > 0) clearNewAwards();
  }, [clearNewAwards]);

  // Deep-link from a proclamation: jump to the requested tab and scroll its
  // card into view. Consume the request so it fires exactly once.
  useEffect(() => {
    if (!open || !requestedTab) return;
    const valid = TABS.find((t) => t.id === requestedTab && (!t.available || t.available(useGame.getState())));
    if (valid) {
      captureHighlightsForTab(valid.id);
      if (isRoomIconTab(valid.id)) {
        setPopupTab(valid.id);
      } else {
        setActiveTab(valid.id);
        setPopupTab(null);
      }
      if (valid.clears) clearNewAwards(valid.clears);
    }
    const anchor = requestedAnchor;
    consumeKingsHallNav();
    if (anchor) {
      const h = setTimeout(() => {
        document.getElementById(anchor)?.scrollIntoView({ block: 'center', behavior: 'smooth' });
      }, 70);
      return () => clearTimeout(h);
    }
  }, [open, requestedTab, requestedAnchor, clearNewAwards, consumeKingsHallNav, captureHighlightsForTab]);

  if (!open) return null;

  const closeHall = () => {
    if (popupTab === 'office') clearOfficeUnread();
    setPopupTab(null);
    setRecordHighlights([]);
    closeKingsHall();
  };

  const goToSurface = () => {
    if (popupTab === 'office') clearOfficeUnread();
    setPopupTab(null);
    setRecordHighlights([]);
    closeKingsHall();
    useMineCamera.getState().jumpToSurface();
  };

  const closeHallPopup = () => {
    if (popupTab === 'office') clearOfficeUnread();
    setPopupTab(null);
    setRecordHighlights([]);
  };

  const openHallPopup = (nextTab: HallTab) => {
    captureHighlightsForTab(nextTab);
    setPopupTab(nextTab);
    const clears = TABS.find((t) => t.id === nextTab)?.clears;
    if (clears) clearNewAwards(clears);
  };

  const openHallTab = (nextTab: HallTab) => {
    captureHighlightsForTab(nextTab);
    setActiveTab(nextTab);
    setPopupTab(null);
    const clears = TABS.find((t) => t.id === nextTab)?.clears;
    if (clears) clearNewAwards(clears);
  };

  const availableTabs = TABS.filter((tab) => !tab.available || tab.available(useGame.getState()));
  const remainingTabs = availableTabs.filter((tab) => !isRoomIconTab(tab.id));
  const selectedTab = remainingTabs.find((tab) => tab.id === activeTab) ?? remainingTabs[0];

  return (
    <div className="modal-backdrop kings-hall-backdrop" onClick={closeHall}>
      <div className="modal kings-hall-modal" onClick={(e) => e.stopPropagation()}>
        <button
          type="button"
          className="hall-title-plate hall-title-plate--records"
          onClick={() => openHallPopup('records')}
          aria-label={`Open Records${unreadCountForTab('records', newAwards) > 0 ? `, ${unreadCountForTab('records', newAwards)} new records` : ''}`}
        >
          Records
          {unreadCountForTab('records', newAwards) > 0 && (
            <span className="hall-title-plate-count">{unreadCountForTab('records', newAwards)}</span>
          )}
        </button>
        <button className="hall-close hall-surface-exit" onClick={goToSurface} aria-label="Go To Surface">
          Go To Surface
        </button>

        <div className="hall-scene">
          <button
            type="button"
            className={`hall-room-icon hall-room-icon--office ${popupTab === 'office' ? 'active' : ''}`}
            onClick={() => openHallPopup('office')}
            aria-label={`Open Office${newAwardsCount > 0 ? `, ${newAwardsCount} new honors` : ''}`}
          >
            <span className="hall-room-icon-frame">
              <span className="hall-room-icon-art hall-room-icon-art--office" aria-hidden="true" />
              {newAwardsCount > 0 && <span className="hall-room-icon-count">{newAwardsCount}</span>}
              {dailyReady && <span className="hall-room-icon-daily" title="Daily Crown Grant ready">{'\uD83D\uDCDC'}</span>}
            </span>
            <span className="hall-room-icon-label">Office</span>
          </button>

          <button
            type="button"
            className={`hall-room-icon hall-room-icon--cellar ${popupTab === 'cellar' ? 'active' : ''}`}
            onClick={() => openHallPopup('cellar')}
            aria-label="Open Cellar"
          >
            <span className="hall-room-icon-frame">
              <span className="hall-room-icon-art hall-room-icon-art--cellar" aria-hidden="true" />
            </span>
            <span className="hall-room-icon-label">Cellar</span>
          </button>

          <button
            type="button"
            className={`hall-room-icon hall-room-icon--ledger ${popupTab === 'ledger' ? 'active' : ''}`}
            onClick={() => openHallPopup('ledger')}
            aria-label="Open Ledger"
          >
            <span className="hall-room-icon-frame">
              <span className="hall-room-icon-art hall-room-icon-art--ledger" aria-hidden="true" />
            </span>
            <span className="hall-room-icon-label">Ledger</span>
          </button>

          <button
            type="button"
            className={`hall-room-icon hall-room-icon--discoveries ${popupTab === 'discoveries' ? 'active' : ''}`}
            onClick={() => openHallPopup('discoveries')}
            aria-label="Open Discoveries"
          >
            <span className="hall-room-icon-frame">
              <span className="hall-room-icon-art hall-room-icon-art--discoveries" aria-hidden="true" />
            </span>
            <span className="hall-room-icon-label">Discoveries</span>
          </button>

          <button
            type="button"
            className={`hall-room-icon hall-room-icon--collection ${popupTab === 'collection' ? 'active' : ''}`}
            onClick={() => openHallPopup('collection')}
            aria-label={`Open Collection${unreadCountForTab('collection', newAwards) > 0 ? `, ${unreadCountForTab('collection', newAwards)} new finds` : ''}`}
          >
            <span className="hall-room-icon-frame">
              <span className="hall-room-icon-art hall-room-icon-art--collection" aria-hidden="true" />
              {unreadCountForTab('collection', newAwards) > 0 && (
                <span className="hall-room-icon-count">{unreadCountForTab('collection', newAwards)}</span>
              )}
            </span>
            <span className="hall-room-icon-label">Collection</span>
          </button>

          <button
            type="button"
            className={`hall-room-icon hall-room-icon--artifacts ${popupTab === 'artifacts' ? 'active' : ''}`}
            onClick={() => openHallPopup('artifacts')}
            aria-label={`Open Artifacts${unreadCountForTab('artifacts', newAwards) > 0 ? `, ${unreadCountForTab('artifacts', newAwards)} new artifacts` : ''}`}
          >
            <span className="hall-room-icon-frame">
              <span className="hall-room-icon-art hall-room-icon-art--artifacts" aria-hidden="true" />
              {unreadCountForTab('artifacts', newAwards) > 0 && (
                <span className="hall-room-icon-count">{unreadCountForTab('artifacts', newAwards)}</span>
              )}
            </span>
            <span className="hall-room-icon-label">Artifacts</span>
          </button>

          <button
            type="button"
            className={`hall-room-icon hall-room-icon--trophies ${popupTab === 'trophies' ? 'active' : ''}`}
            onClick={() => openHallPopup('trophies')}
            aria-label={`Open Trophies${unreadCountForTab('trophies', newAwards) > 0 ? `, ${unreadCountForTab('trophies', newAwards)} new trophies` : ''}`}
          >
            <span className="hall-room-icon-frame">
              <span className="hall-room-icon-art hall-room-icon-art--trophies" aria-hidden="true" />
              {unreadCountForTab('trophies', newAwards) > 0 && (
                <span className="hall-room-icon-count">{unreadCountForTab('trophies', newAwards)}</span>
              )}
            </span>
            <span className="hall-room-icon-label">Trophies</span>
          </button>
        </div>

        {selectedTab && (
          <div className="kings-hall-panel">
            <div className="kings-hall-tabs" role="tablist" aria-label="King's Hall sections">
              {remainingTabs.map((tab) => {
                const unreadCount = unreadCountForTab(tab.id, newAwards);
                return (
                  <button
                    key={tab.id}
                    type="button"
                    className={tab.id === selectedTab.id ? 'active' : ''}
                    onClick={() => openHallTab(tab.id)}
                    role="tab"
                    aria-selected={tab.id === selectedTab.id}
                  >
                    <span className="tab-label">{tab.label}</span>
                    {unreadCount > 0 && <span className="tab-new-badge">{unreadCount}</span>}
                  </button>
                );
              })}
            </div>
            <div className="kings-hall-content" role="tabpanel">
              <HallTabContent tab={selectedTab.id} recordHighlights={recordHighlights} />
            </div>
          </div>
        )}

        {popupTab && popupConfig && (
          <div className="hall-room-popup-backdrop" onClick={closeHallPopup}>
            <div className="hall-room-popup" onClick={(e) => e.stopPropagation()}>
              <div className="hall-room-popup-head">
                <div className="hall-room-popup-title">
                  <strong>{popupConfig.label}</strong>
                  {popupTab === 'artifacts' && (
                    <span className="artifact-slots-badge">
                      Displayed {displayedArtifactCount}/{DISPLAYED_ARTIFACT_LIMIT} active
                    </span>
                  )}
                </div>
                <button type="button" className="hall-room-popup-close" onClick={closeHallPopup} aria-label="Close section">
                  X
                </button>
              </div>
              <div className="kings-hall-content hall-room-popup-content">
                <HallTabContent tab={popupTab} recordHighlights={recordHighlights} />
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
