import { useEffect, useMemo, useState } from 'react';
import { FIND_MAP } from '../../config/finds';
import { LAYERS } from '../../config/layers';
import {
  collectionProgress,
  layerCollections,
  lockedTotals,
  mostRecentFind,
  type LayerCollection,
} from '../../game/collection';
import { useGame } from '../../game/store';
import { FindIcon } from '../mine/FindIcon';
import { useMineCamera } from '../mineCamera';
import { useUi } from '../uiStore';

// The Collection, promoted out of a King's Hall tab into its own wide screen
// (2026-07-30): a layer rail on the left, the shelves in the middle, progress
// and the featured keepsake on the right. Icons are FindIcon placeholders until
// the per-find art lands.

const LAYER_COLOR: Record<string, string> = Object.fromEntries(LAYERS.map((l) => [l.id, l.color]));

// A colour chip stands in for the layer glyph — same placeholder the Ledger
// already uses, so the two screens agree until real layer icons exist.
function LayerGlyph({ layerId }: { layerId: string }) {
  return <span className="layer-swatch" style={{ background: LAYER_COLOR[layerId] }} aria-hidden="true" />;
}

function ProgressBar({ collected, total }: { collected: number; total: number }) {
  const pct = total > 0 ? (collected / total) * 100 : 0;
  return (
    <div className="collection-bar" aria-hidden="true">
      <span style={{ width: `${pct}%` }} />
    </div>
  );
}

function LayerSection({
  row,
  collected,
  onFeature,
}: {
  row: LayerCollection;
  collected: Set<string>;
  onFeature: (id: string) => void;
}) {
  return (
    <section className="collection-section">
      <header className="collection-section-head">
        <LayerGlyph layerId={row.layerId} />
        <strong style={{ color: LAYER_COLOR[row.layerId] }}>{row.name}</strong>
        <span className="desc">
          {row.collected} / {row.total}
        </span>
        {row.complete && <span className="collection-complete">✓ Complete!</span>}
      </header>

      <div className="collection-find-grid">
        {row.finds.map((find) => {
          const has = collected.has(find.id);
          if (!has) {
            return (
              <div key={find.id} className="collection-find unknown">
                <span className="collection-find-icon" aria-hidden="true">
                  ?
                </span>
                <strong>???</strong>
                <span className="desc">Undiscovered — dig this layer</span>
              </div>
            );
          }
          return (
            <button
              key={find.id}
              className={`collection-find collected rarity-${find.rarity}`}
              onClick={() => onFeature(find.id)}
              aria-label={`Feature ${find.name}`}
            >
              <span className="collection-find-icon" aria-hidden="true">
                <FindIcon category={find.category} rarity={find.rarity} />
              </span>
              <span className="collection-find-check" aria-hidden="true">
                ✓
              </span>
              <strong>{find.name}</strong>
              <span className="desc">{find.description}</span>
              <span className="find-flavor">{find.flavor}</span>
            </button>
          );
        })}
      </div>

      {row.bonus && (
        <div className={`collection-bonus ${row.complete ? 'active' : ''}`}>
          <span className="eyebrow">
            Set Bonus ({row.collected} / {row.total})
          </span>
          <strong>{row.bonus.name}</strong>
          <span className="desc">{row.bonus.description}</span>
          {row.complete && <span className="collection-bonus-badge">✓ Bonus Active</span>}
        </div>
      )}
    </section>
  );
}

export function CollectionModal() {
  const close = useUi((u) => u.closeCollection);
  const findsCollected = useGame((s) => s.findsCollected);
  const depth = useGame((s) => s.depth);
  const [selected, setSelected] = useState('all');
  const [featuredId, setFeaturedId] = useState<string | null>(null);

  // The Hall tab used to clear these; the screen that replaced it has to, or the
  // New badge on the Collection room stays lit forever.
  useEffect(() => {
    useGame.getState().clearNewAwards('find');
  }, []);

  // The selectors want the whole state, but only these two fields can change
  // what they return — subscribing to the store wholesale would rebuild every
  // card on every tick.
  const rows = useMemo(() => layerCollections(useGame.getState()), [findsCollected, depth]);
  const progress = useMemo(() => collectionProgress(useGame.getState()), [findsCollected]);
  const locked = useMemo(() => lockedTotals(useGame.getState()), [findsCollected, depth]);
  const recent = useMemo(() => mostRecentFind(useGame.getState()), [findsCollected]);
  const collected = useMemo(() => new Set(findsCollected), [findsCollected]);

  const unlocked = rows.filter((r) => !r.locked);
  const current = rows.find((r) => r.layerId === selected);
  const inScope = current ? [current] : unlocked;
  const featured = (featuredId !== null ? FIND_MAP[featuredId] : undefined) ?? recent;

  return (
    <div className="modal-backdrop" onClick={close}>
      <div className="modal collection-modal" onClick={(e) => e.stopPropagation()}>
        <div className="collection-head">
          <div>
            <p className="eyebrow">King's Hall</p>
            <h2>
              <span className="collection-head-icon" aria-hidden="true">
                🏺
              </span>{' '}
              Collection
            </h2>
          </div>
          <button className="mini-action" onClick={close} aria-label="Close">
            ✕
          </button>
        </div>

        <div className="collection-body">
          <nav className="collection-rail" aria-label="Layers">
            <button
              className={`collection-rail-item ${selected === 'all' ? 'active' : ''}`}
              onClick={() => setSelected('all')}
            >
              <span className="collection-rail-name">All Finds</span>
              <span className="desc">
                {progress.collected} / {progress.total}
              </span>
            </button>

            {rows.map((row) =>
              row.locked ? (
                /* Locked layers show no count on purpose: "this layer holds 3
                   finds" is information the player has not dug for yet. The
                   overall total still includes them, and the right rail's Other
                   Layers row is where they are accounted for. */
                <div key={row.layerId} className="collection-rail-item locked">
                  <span className="collection-rail-name">
                    <span aria-hidden="true">🔒</span> {row.name}
                  </span>
                  <span className="desc">Locked</span>
                </div>
              ) : (
                <button
                  key={row.layerId}
                  className={`collection-rail-item ${selected === row.layerId ? 'active' : ''}`}
                  onClick={() => setSelected(row.layerId)}
                >
                  <span className="collection-rail-name">
                    <LayerGlyph layerId={row.layerId} /> {row.name}
                  </span>
                  <span className="desc">
                    {row.collected} / {row.total}
                  </span>
                  <span className={`collection-rail-dot ${row.complete ? 'done' : ''}`} aria-hidden="true" />
                </button>
              ),
            )}
          </nav>

          <div className="collection-main">
            <div className="collection-header-card">
              <h3>{current ? current.name : 'All Finds'}</h3>
              <p className="desc">
                {current
                  ? current.flavor
                  : "Finds are dug up from rock chunks in the shaft. Complete a layer's set for a permanent bonus."}
              </p>
              <ProgressBar
                collected={current ? current.collected : progress.collected}
                total={current ? current.total : progress.total}
              />
              <p className="desc">
                {current ? current.collected : progress.collected} / {current ? current.total : progress.total} finds
                unearthed
              </p>
            </div>

            {inScope.length === 0 ? (
              <p className="desc">Nothing unearthed yet. Break a rock chunk in the shaft.</p>
            ) : (
              inScope.map((row) => (
                <LayerSection key={row.layerId} row={row} collected={collected} onFeature={setFeaturedId} />
              ))
            )}
          </div>

          <aside className="collection-side">
            <div className="collection-side-card">
              <span className="eyebrow">Collection Progress</span>
              <div className="collection-ring" style={{ '--pct': progress.pct } as React.CSSProperties}>
                <span className="collection-ring-value">
                  {progress.collected} / {progress.total}
                </span>
              </div>
              <span className="desc">{Math.round(progress.pct)}% unearthed</span>
            </div>

            <div className="collection-side-card">
              <span className="eyebrow">Featured Find</span>
              {featured ? (
                <>
                  <span className="collection-featured-icon" aria-hidden="true">
                    <FindIcon category={featured.category} rarity={featured.rarity} />
                  </span>
                  <strong>{featured.name}</strong>
                  <span className="desc">
                    {LAYERS.find((l) => l.id === featured.layerId)?.name ?? featured.layerId} • {featured.rarity}
                  </span>
                </>
              ) : (
                <span className="desc">Dig a rock chunk to unearth your first find.</span>
              )}
            </div>

            <div className="collection-side-card">
              <span className="eyebrow">Totals</span>
              <ul className="collection-totals">
                {unlocked.map((row) => (
                  <li key={row.layerId}>
                    <LayerGlyph layerId={row.layerId} />
                    <span>{row.name}</span>
                    <span className="desc">
                      {row.collected} / {row.total}
                    </span>
                  </li>
                ))}
                {locked.total > 0 && (
                  <li className="locked">
                    <span aria-hidden="true">🔒</span>
                    <span>Other Layers</span>
                    <span className="desc">
                      {locked.collected} / {locked.total}
                    </span>
                  </li>
                )}
              </ul>
            </div>
          </aside>
        </div>

        <div className="collection-foot">
          <span className="desc">
            Tip: every rock chunk you break can shake a keepsake loose. Deeper layers hide the rare ones.
          </span>
          <button
            className="mini-action"
            onClick={() => {
              useMineCamera.getState().jumpToSurface();
              close();
            }}
          >
            Go To Surface
          </button>
        </div>
      </div>
    </div>
  );
}
