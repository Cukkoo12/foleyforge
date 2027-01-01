import { useState } from 'react';
import { Check, Copy } from 'lucide-react';
import { type MasterSection, type SoundPatch } from '../schema/soundSchema';
import { LayerEditor } from './LayerEditor';

interface AdvancedMixerProps {
  title: string;
  patch: SoundPatch;
  onChange: (patch: SoundPatch) => void;
}

const percent = (v: number) => `${Math.round(v * 100)}%`;
const seconds = (v: number) => `${v.toFixed(2)}s`;

// Ranges match the limits in sanitizePatch, so every slider position is audible.
const MASTER_SLIDERS: {
  key: keyof MasterSection;
  label: string;
  min: number;
  max: number;
  step: number;
  format: (v: number) => string;
}[] = [
  { key: 'gain', label: 'Master Gain', min: 0.2, max: 1.3, step: 0.02, format: percent },
  { key: 'drive', label: 'Drive / Grit', min: 0, max: 1, step: 0.02, format: percent },
  { key: 'sub', label: 'Sub Bass', min: 0, max: 1, step: 0.02, format: percent },
  { key: 'reverbMix', label: 'Reverb Mix', min: 0, max: 0.8, step: 0.02, format: percent },
  { key: 'reverbDecay', label: 'Reverb Decay', min: 0.1, max: 4, step: 0.05, format: seconds },
];

export function AdvancedMixer({ title, patch, onChange }: AdvancedMixerProps) {
  const [showJson, setShowJson] = useState(false);
  const [copied, setCopied] = useState(false);

  const copyJson = async () => {
    await navigator.clipboard.writeText(JSON.stringify(patch, null, 2));
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1500);
  };

  return (
    <details className="mixer">
      <summary>Advanced Mixer · {title}</summary>

      <section className="master-strip">
        {MASTER_SLIDERS.map(({ key, label, min, max, step, format }) => (
          <label key={key} className="slider-item">
            <span>{label} <em>{format(patch.master[key])}</em></span>
            <input
              type="range"
              min={min}
              max={max}
              step={step}
              value={patch.master[key]}
              onChange={(e) =>
                onChange({ ...patch, master: { ...patch.master, [key]: Number(e.target.value) } })
              }
            />
          </label>
        ))}
      </section>

      <div className="layers-grid">
        {patch.layers.map((layer, idx) => (
          <LayerEditor
            key={layer.id}
            layer={layer}
            index={idx}
            onChange={(updated) =>
              onChange({ ...patch, layers: patch.layers.map((l, i) => (i === idx ? updated : l)) })
            }
          />
        ))}
      </div>

      <div className="json-actions">
        <button type="button" className="btn" aria-expanded={showJson} onClick={() => setShowJson((v) => !v)}>
          {showJson ? 'Hide JSON' : 'View JSON'}
        </button>
        <button type="button" className="btn" onClick={() => void copyJson()}>
          {copied ? <Check size={15} /> : <Copy size={15} />} {copied ? 'Copied' : 'Copy JSON'}
        </button>
      </div>
      {showJson && (
        <section className="json-panel">
          <pre>{JSON.stringify(patch, null, 2)}</pre>
        </section>
      )}
    </details>
  );
}
