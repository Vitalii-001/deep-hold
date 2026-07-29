import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { MineWorld } from '../MineWorld';
import { MineControls } from '../MineControls';
import { MineButton } from '../MineButton';
import { MineFaceHud } from '../mine/MineFaceHud';
import { useGame } from '../../game/store';
import { isStriking } from '../../game/economy';
import { isGoalComplete } from '../../game/charter';
import { CHARTER } from '../../config/charter';
import { useUi } from '../uiStore';
import { useMineCamera } from '../mineCamera';
import { ProclamationBanner } from '../events/ProclamationBanner';
import mineEntranceSprite from '../../assets/buildings/main-entrance_v1.svg';
import mineShaftSprite from '../../assets/buildings/deep-hold-mine-shaft-animated.svg';
import brewerySprite from '../../assets/buildings/brewery-animated_v1.svg';
import smelterSprite from '../../assets/buildings/smelter-animated_v1.svg';
import tradingPostSprite from '../../assets/buildings/trading-post-animated_v1.svg';
import noAleSprite from '../../assets/characters/no_ale_sprite.webp';

// Strike picketers: three miners leave the shaft and sit by the entrance.
// `frame` selects one 256px-wide frame from no_ale_sprite.webp.
const PICKETERS = [
  { x: -62, frame: 0 },
  { x: 0, frame: 1 },
  { x: 58, frame: 2 },
] as const;

// Flying bricks + wood chips for the mine-shaft construction burst.
const DEBRIS = [
  { dx: -26, dy: -24, rot: -150, kind: 'brick' },
  { dx: 24, dy: -30, rot: 160, kind: 'chip' },
  { dx: -36, dy: -10, rot: -90, kind: 'chip' },
  { dx: 34, dy: -14, rot: 130, kind: 'brick' },
  { dx: -14, dy: -36, rot: -210, kind: 'chip' },
  { dx: 16, dy: -38, rot: 190, kind: 'brick' },
  { dx: -6, dy: -30, rot: 70, kind: 'chip' },
  { dx: 10, dy: -22, rot: -70, kind: 'brick' },
  { dx: -40, dy: -18, rot: -170, kind: 'chip' },
  { dx: 32, dy: -24, rot: 210, kind: 'brick' },
] as const;

export function MineStage() {
  const striking = useGame(isStriking); // re-renders only when the strike state flips
  const mineShaft = useGame((s) => s.buildings.mineShaft);
  const brewery = useGame((s) => s.buildings.brewery);
  const smelter = useGame((s) => s.buildings.smelter);
  const tradingPost = useGame((s) => s.buildings.tradingPost);
  const pushToast = useUi((u) => u.pushToast);
  const openTradingPost = useUi((u) => u.openTradingPost);
  const followDepth = useMineCamera((c) => c.followDepth);
  const follow = useMineCamera((c) => c.follow);
  const jumpToSurface = useMineCamera((c) => c.jumpToSurface);

  // Fire the construction burst on an in-session build (not on a loaded save).
  const [buildKey, setBuildKey] = useState(0);
  const [breweryBuildKey, setBreweryBuildKey] = useState(0);
  const [smelterBuildKey, setSmelterBuildKey] = useState(0);
  const [tradingPostBuildKey, setTradingPostBuildKey] = useState(0);
  const prevShaft = useRef<number | null>(null);
  const prevBrewery = useRef<number | null>(null);
  const prevSmelter = useRef<number | null>(null);
  const prevTradingPost = useRef<number | null>(null);
  useEffect(() => {
    if (prevShaft.current === null) {
      prevShaft.current = mineShaft;
      return;
    }
    if (mineShaft > prevShaft.current) {
      setBuildKey((k) => k + 1);
      // First Shaft: surface the next royal decree so the player knows what's
      // next. Charter advances on the tick (not on build), so read the next
      // goal the player hasn't met yet — robust to that timing.
      if (prevShaft.current === 0) {
        const s = useGame.getState();
        const nextGoal = CHARTER.flatMap((c) => c.goals).find((g) => !isGoalComplete(s, g));
        if (nextGoal) pushToast(`Royal Charter: ${nextGoal.text}`);
      }
    }
    prevShaft.current = mineShaft;
  }, [mineShaft, pushToast]);

  useEffect(() => {
    if (prevBrewery.current === null) {
      prevBrewery.current = brewery;
      return;
    }
    if (brewery > prevBrewery.current) {
      setBreweryBuildKey((k) => k + 1);
    }
    prevBrewery.current = brewery;
  }, [brewery]);

  useEffect(() => {
    if (prevSmelter.current === null) {
      prevSmelter.current = smelter;
      return;
    }
    if (smelter > prevSmelter.current) {
      setSmelterBuildKey((k) => k + 1);
    }
    prevSmelter.current = smelter;
  }, [smelter]);

  useEffect(() => {
    if (prevTradingPost.current === null) {
      prevTradingPost.current = tradingPost;
      return;
    }
    if (tradingPost > prevTradingPost.current) {
      setTradingPostBuildKey((k) => k + 1);
    }
    prevTradingPost.current = tradingPost;
  }, [tradingPost]);

  return (
    <section className="mine-stage">
      <div className="surface-strip">
        {/* Proclamations live in the sky above the hold rather than floating
            over the whole viewport — they read as news arriving at the surface. */}
        <ProclamationBanner />

        {/* Clicking the entrance re-enables Follow Depth — "go see the diggers". */}
        <button
          type="button"
          className="surface-building mine-entrance-building"
          onClick={follow}
          title="Mine Entrance — follow the diggers"
        >
          <img src={mineEntranceSprite} alt="Mine Entrance" draggable={false} />
        </button>

        {/* Mine Shaft appears once built, just right of the entrance, with a
            brick-and-chip construction burst on the build. */}
        {mineShaft >= 1 && (
          <div className="surface-building mine-shaft-building" title="Mine Shaft">
            <img
              src={mineShaftSprite}
              alt="Mine Shaft"
              draggable={false}
              className={buildKey > 0 ? 'built-pop' : ''}
            />
            {buildKey > 0 && (
              <div className="build-burst" key={buildKey} aria-hidden="true">
                {DEBRIS.map((d, i) => (
                  <span
                    key={i}
                    className={`debris ${d.kind}`}
                    style={{ '--dx': `${d.dx}px`, '--dy': `${d.dy}px`, '--rot': `${d.rot}deg` } as unknown as CSSProperties}
                  />
                ))}
              </div>
            )}
          </div>
        )}

        {brewery >= 1 && (
          <div className="surface-building brewery-building" title="Brewery">
            <img
              src={brewerySprite}
              alt="Brewery"
              draggable={false}
              className={breweryBuildKey > 0 ? 'built-pop' : ''}
            />
            {breweryBuildKey > 0 && (
              <div className="build-burst" key={breweryBuildKey} aria-hidden="true">
                {DEBRIS.map((d, i) => (
                  <span
                    key={i}
                    className={`debris ${d.kind}`}
                    style={{ '--dx': `${d.dx}px`, '--dy': `${d.dy}px`, '--rot': `${d.rot}deg` } as unknown as CSSProperties}
                  />
                ))}
              </div>
            )}
          </div>
        )}

        {/* Smelter takes the left of the strip — the entrance, shaft and brewery
            all sit centre-right, so the surface reads as a settlement spreading
            out from the mine rather than a row pushed to one side. */}
        {smelter >= 1 && (
          <div className="surface-building smelter-building" title="Smelter">
            <img
              src={smelterSprite}
              alt="Smelter"
              draggable={false}
              className={smelterBuildKey > 0 ? 'built-pop' : ''}
            />
            {smelterBuildKey > 0 && (
              <div className="build-burst" key={smelterBuildKey} aria-hidden="true">
                {DEBRIS.map((d, i) => (
                  <span
                    key={i}
                    className={`debris ${d.kind}`}
                    style={{ '--dx': `${d.dx}px`, '--dy': `${d.dy}px`, '--rot': `${d.rot}deg` } as unknown as CSSProperties}
                  />
                ))}
              </div>
            )}
          </div>
        )}

        {/* Trading Post sits between the smelter and the mine entrance: the
            market belongs where the ore comes out and the ingots are made. */}
        {tradingPost >= 1 && (
          <button
            type="button"
            className="surface-building trading-post-building"
            title="Trading Post — contracts and caravans"
            onClick={() => openTradingPost()}
          >
            <img
              src={tradingPostSprite}
              alt="Trading Post"
              draggable={false}
              className={tradingPostBuildKey > 0 ? 'built-pop' : ''}
            />
            {tradingPostBuildKey > 0 && (
              <div className="build-burst" key={tradingPostBuildKey} aria-hidden="true">
                {DEBRIS.map((d, i) => (
                  <span
                    key={i}
                    className={`debris ${d.kind}`}
                    style={{ '--dx': `${d.dx}px`, '--dy': `${d.dy}px`, '--rot': `${d.rot}deg` } as unknown as CSSProperties}
                  />
                ))}
              </div>
            )}
          </button>
        )}

        {/* Future surface buildings will occupy these slots (see ART_CONTRACT.md). */}
        {brewery < 1 && <span className="surface-slot" aria-hidden="true" />}

        {/* Strike picket: always mounted so CSS transitions animate the crowd
            out of the entrance on strike and back into the shaft when ale returns. */}
        <div className={`picketers ${striking ? 'striking' : ''}`} aria-hidden="true">
          {PICKETERS.map((p, i) => (
            <div
              key={i}
              className="picketer"
              style={
                {
                  '--x': `${p.x}px`,
                  '--i': i,
                  '--frame-x': `${p.frame * -84}px`,
                  backgroundImage: `url(${noAleSprite})`,
                } as unknown as CSSProperties
              }
            />
          ))}
        </div>
      </div>

      <div className="mine-frame">
        <MineWorld />
        <MineFaceHud />
        <MineButton />
        <div className="camera-controls">
          <button className={!followDepth ? '' : 'active'} onClick={follow} title="Follow the dig face">
            ⛏ Follow
          </button>
          <button onClick={jumpToSurface} title="Jump to the surface">
            ⛰ Surface
          </button>
        </div>
      </div>

      <div className="mobile-mine-controls">
        <MineControls />
      </div>
    </section>
  );
}
