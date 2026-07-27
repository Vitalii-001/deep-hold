import { useGame } from '../../game/store';
import { getMiningForecast } from '../../game/forecast';
import { layerFeatureConfig } from '../../game/layerFeatures';

// Compact active-face readout, pinned to the top-left of the mine frame (spec
// 2026-07-21 relocation) — out of the shaft centre where it used to overlap the
// crew and rubble. Mirrors the Follow/Surface controls on the top-right.
export function MineFaceHud() {
  const depthQ = useGame((s) => Math.floor(s.depth * 2) / 2);
  const methodId = useGame((s) => s.miningMethod);
  const forecast = getMiningForecast(useGame.getState()); // labels only; deps covered by depthQ/methodId
  const layerFeature = layerFeatureConfig(forecast.layer.id);
  const methodLabel = methodId === 'bulk' ? 'Bulk Rush' : forecast.method.name;
  const nextLayerProgress = forecast.nextLayer
    ? Math.min(
        100,
        ((depthQ - forecast.layer.depth) / (forecast.nextLayer.depth - forecast.layer.depth)) * 100,
      )
    : 100;

  return (
    <div className="mine-face-hud">
      <span className="face-title">Active Face · {forecast.layer.name}</span>
      <span className="face-meta">
        {methodLabel} · Hardness: {forecast.hardnessLabel}
      </span>
      {layerFeature && (
        <span className="face-feature" title={layerFeature.tagLabel}>
          {layerFeature.tagIcon} {layerFeature.tagLabel}
        </span>
      )}
      <div className="face-progress">
        <div className="face-progress-fill" style={{ width: `${nextLayerProgress}%` }} />
      </div>
    </div>
  );
}
