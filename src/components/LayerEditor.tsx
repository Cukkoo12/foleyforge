import { Volume2, VolumeX } from 'lucide-react';
import {
  type EngineType,
  type FilterType,
  type MaterialType,
  type SoundLayer,
  type SourceType,
} from '../schema/soundSchema';
import { TEXTURES } from '../core/textures';

interface LayerEditorProps {
  layer: SoundLayer;
  index: number;
  onChange: (updated: SoundLayer) => void;
}

const ENGINES: EngineType[] = ['modal', 'impact', 'granular', 'friction', 'whoosh', 'synth'];
if (TEXTURES.length > 0) ENGINES.push('texture');
const MATERIALS: MaterialType[] = ['metal', 'wood', 'glass', 'stone', 'hollow'];
const SOURCES: SourceType[] = [
  'sine', 'triangle', 'sawtooth', 'square', 'fm', 'white_noise', 'pink_noise', 'brown_noise',
];
const FILTERS: FilterType[] = ['lowpass', 'highpass', 'bandpass', 'notch', 'peaking'];

export function LayerEditor({ layer, index, onChange }: LayerEditorProps) {
  const update = <K extends keyof SoundLayer>(key: K, value: SoundLayer[K]) => {
    onChange({ ...layer, [key]: value });
  };

  return (
    <div className={`layer-card ${layer.muted ? 'muted' : ''}`}>
      <div className="layer-header">
        <div className="layer-title-group">
          <span className="layer-index">L{index + 1}</span>
          <strong>{layer.name}</strong>
          <select
            className="mini-select"
            value={layer.engine}
            onChange={(e) => update('engine', e.target.value as EngineType)}
          >
            {ENGINES.map((eng) => (
              <option key={eng} value={eng}>{eng}</option>
            ))}
          </select>
          {(layer.engine === 'modal' || layer.engine === 'granular') && (
            <select
              className="mini-select"
              value={layer.material}
              onChange={(e) => update('material', e.target.value as MaterialType)}
            >
              {MATERIALS.map((mat) => (
                <option key={mat} value={mat}>{mat}</option>
              ))}
            </select>
          )}
          {layer.engine === 'texture' && (
            <select
              className="mini-select"
              value={layer.texture}
              onChange={(e) => update('texture', e.target.value)}
            >
              {layer.texture === '' && <option value="">choose a recording</option>}
              {TEXTURES.map((t) => (
                <option key={t.id} value={t.id}>{t.id.replace(/-/g, ' ')}</option>
              ))}
            </select>
          )}
          {layer.engine === 'texture' && (
            <button
              type="button"
              className="mini-select"
              aria-pressed={layer.reverse}
              onClick={() => update('reverse', !layer.reverse)}
            >
              {layer.reverse ? 'reversed' : 'forward'}
            </button>
          )}
          {(layer.engine === 'synth' || layer.engine === 'whoosh') && (
            <select
              className="mini-select"
              value={layer.source}
              onChange={(e) => update('source', e.target.value as SourceType)}
            >
              {SOURCES.map((s) => (
                <option key={s} value={s}>{s.replace('_', ' ')}</option>
              ))}
            </select>
          )}
        </div>

        <button
          type="button"
          className={`icon-btn ${layer.muted ? 'active-danger' : ''}`}
          onClick={() => update('muted', !layer.muted)}
          title={layer.muted ? 'Unmute layer' : 'Mute layer'}
        >
          {layer.muted ? <VolumeX size={15} /> : <Volume2 size={15} />}
        </button>
      </div>

      <div className="slider-grid">
        <label className="slider-item">
          <span>Gain <em>{Math.round(layer.gain * 100)}%</em></span>
          <input type="range" min={0} max={1} step={0.01} value={layer.gain} onChange={(e) => update('gain', Number(e.target.value))} />
        </label>

        <label className="slider-item">
          <span>Start <em>{layer.startTime.toFixed(2)}s</em></span>
          <input type="range" min={0} max={1.5} step={0.01} value={layer.startTime} onChange={(e) => update('startTime', Number(e.target.value))} />
        </label>

        {layer.engine === 'texture' ? (
          <label className="slider-item">
            <span>Speed <em>{layer.rate.toFixed(2)}x</em></span>
            <input type="range" min={0.25} max={4} step={0.01} value={layer.rate} onChange={(e) => update('rate', Number(e.target.value))} />
          </label>
        ) : (
          <label className="slider-item">
            <span>Pitch Start <em>{Math.round(layer.pitchStart)} Hz</em></span>
            <input type="range" min={30} max={4500} step={5} value={layer.pitchStart} onChange={(e) => update('pitchStart', Number(e.target.value))} />
          </label>
        )}

        <label className="slider-item">
          <span>Decay <em>{layer.decay.toFixed(2)}s</em></span>
          <input type="range" min={0.02} max={2.5} step={0.01} value={layer.decay} onChange={(e) => update('decay', Number(e.target.value))} />
        </label>

        {layer.engine === 'granular' && (
          <label className="slider-item">
            <span>Particles <em>{layer.density}</em></span>
            <input type="range" min={4} max={28} step={1} value={layer.density} onChange={(e) => update('density', Number(e.target.value))} />
          </label>
        )}

        {(layer.engine === 'friction' || layer.engine === 'whoosh') && (
          <label className="slider-item">
            <span>Wobble LFO <em>{Math.round(layer.lfoDepth * 100)}%</em></span>
            <input type="range" min={0} max={1} step={0.02} value={layer.lfoDepth} onChange={(e) => update('lfoDepth', Number(e.target.value))} />
          </label>
        )}

        <label className="slider-item">
          <span>
            Filter{' '}
            <select className="inline-select" value={layer.filterType} onChange={(e) => update('filterType', e.target.value as FilterType)}>
              {FILTERS.map((f) => <option key={f} value={f}>{f}</option>)}
            </select>
          </span>
          <input type="range" min={80} max={12000} step={20} value={layer.filterStartFreq} onChange={(e) => update('filterStartFreq', Number(e.target.value))} />
        </label>

        <label className="slider-item">
          <span>Filter Q <em>{layer.filterQ.toFixed(1)}</em></span>
          <input type="range" min={0.3} max={14} step={0.1} value={layer.filterQ} onChange={(e) => update('filterQ', Number(e.target.value))} />
        </label>
      </div>
    </div>
  );
}