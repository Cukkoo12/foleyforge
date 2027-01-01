import { TEXTURES } from '../core/textures.ts';
import { randomSeed } from '../core/rng.ts';

export type EngineType = 'modal' | 'impact' | 'granular' | 'friction' | 'whoosh' | 'synth' | 'texture';
export type MaterialType = 'metal' | 'wood' | 'glass' | 'stone' | 'hollow';
export type SourceType =
  | 'sine'
  | 'triangle'
  | 'sawtooth'
  | 'square'
  | 'fm'
  | 'white_noise'
  | 'pink_noise'
  | 'brown_noise';
export type FilterType = 'lowpass' | 'highpass' | 'bandpass' | 'notch' | 'peaking';

export interface SoundLayer {
  id: string;
  name: string;
  muted?: boolean;
  engine: EngineType;
  material: MaterialType;
  source: SourceType;
  startTime: number;
  gain: number;
  pan: number;

  pitchStart: number;
  pitchEnd: number;
  pitchDecay: number;
  fmRatio: number;
  fmDepth: number;

  attack: number;
  hold: number;
  decay: number;
  sustain: number;
  release: number;

  filterType: FilterType;
  filterStartFreq: number;
  filterEndFreq: number;
  filterDecay: number;
  filterQ: number;

  density: number;   // granular fragments (3-28)
  lfoRate: number;   // Hz (0-30)
  lfoDepth: number;  // 0.0-1.0

  // Used by the 'texture' engine only.
  texture: string;   // id from TEXTURES
  rate: number;      // playback speed (0.25-4); lower is deeper and longer
  reverse: boolean;
  offset: number;    // where in the recording to start (0-0.95)
}

export interface MasterSection {
  gain: number;
  drive: number;
  sub: number;
  reverbMix: number;
  reverbDecay: number;
}

export interface SoundPatch {
  name: string;
  description: string;
  /** Fixes every random choice in the render: same patch, same samples. */
  seed: number;
  master: MasterSection;
  layers: SoundLayer[];
}

/** A recipe as written by Gemini or by hand: anything may be missing. */
export type RawPatch = Partial<Omit<SoundPatch, 'master' | 'layers'>> & {
  master?: Partial<MasterSection>;
  layers?: Partial<SoundLayer>[];
};

const clamp = (v: number | undefined, min: number, max: number, fb: number): number => {
  if (typeof v !== 'number' || Number.isNaN(v) || !Number.isFinite(v)) return fb;
  return Math.min(max, Math.max(min, v));
};

const ENGINES: EngineType[] = ['modal', 'impact', 'granular', 'friction', 'whoosh', 'synth', 'texture'];
const MATERIALS: MaterialType[] = ['metal', 'wood', 'glass', 'stone', 'hollow'];
const SOURCES: SourceType[] = [
  'sine', 'triangle', 'sawtooth', 'square', 'fm', 'white_noise', 'pink_noise', 'brown_noise',
];
const FILTERS: FilterType[] = ['lowpass', 'highpass', 'bandpass', 'notch', 'peaking'];

export function isSeed(v: unknown): v is number {
  return typeof v === 'number' && Number.isInteger(v) && v >= 0 && v <= 0xffffffff;
}

export function sanitizePatch(raw: RawPatch): SoundPatch {
  const layersRaw = Array.isArray(raw.layers) ? raw.layers.slice(0, 8) : [];
  const layers: SoundLayer[] = layersRaw.map((l, idx) => {
    const texture = TEXTURES.find((t) => t.id === l.texture)?.id ?? '';
    return {
      id: l.id || `layer-${idx + 1}-${Math.random().toString(36).slice(2, 6)}`,
      name: typeof l.name === 'string' && l.name.trim() ? l.name.trim() : `Layer ${idx + 1}`,
      muted: Boolean(l.muted),
      engine: ENGINES.includes(l.engine as EngineType) ? (l.engine as EngineType) : 'impact',
      material: MATERIALS.includes(l.material as MaterialType) ? (l.material as MaterialType) : 'wood',
      source: SOURCES.includes(l.source as SourceType) ? (l.source as SourceType) : 'pink_noise',
      startTime: clamp(l.startTime, 0, 3.0, 0),
      gain: clamp(l.gain, 0, 1.0, 0.6),
      pan: clamp(l.pan, -1, 1, 0),
      pitchStart: clamp(l.pitchStart, 25, 10000, 240),
      pitchEnd: clamp(l.pitchEnd, 20, 10000, 90),
      pitchDecay: clamp(l.pitchDecay, 0.01, 4.0, 0.25),
      fmRatio: clamp(l.fmRatio, 0.2, 12.0, 2.31),
      fmDepth: clamp(l.fmDepth, 0, 4000, 400),
      attack: clamp(l.attack, 0.001, 2.0, 0.004),
      hold: clamp(l.hold, 0, 2.0, 0.02),
      decay: clamp(l.decay, 0.01, 4.0, 0.35),
      sustain: clamp(l.sustain, 0, 1.0, 0.0),
      release: clamp(l.release, 0.01, 3.0, 0.18),
      filterType: FILTERS.includes(l.filterType as FilterType) ? (l.filterType as FilterType) : 'lowpass',
      filterStartFreq: clamp(l.filterStartFreq, 60, 18000, 3600),
      filterEndFreq: clamp(l.filterEndFreq, 60, 18000, 900),
      filterDecay: clamp(l.filterDecay, 0.01, 4.0, 0.35),
      filterQ: clamp(l.filterQ, 0.2, 18.0, 1.4),
      density: Math.round(clamp(l.density, 3, 28, 12)),
      lfoRate: clamp(l.lfoRate, 0, 30, 6),
      lfoDepth: clamp(l.lfoDepth, 0, 1, 0.25),
      texture,
      rate: clamp(l.rate, 0.25, 4, 1),
      reverse: Boolean(l.reverse),
      offset: clamp(l.offset, 0, 0.95, 0),
    };
  });

  const reverbDecay = clamp(raw.master?.reverbDecay, 0.1, 4.0, 0.85);
  const reverbMix = clamp(raw.master?.reverbMix, 0, 0.8, 0.2);

  return {
    name: typeof raw.name === 'string' && raw.name.trim() ? raw.name.trim() : 'Untitled SFX',
    description: typeof raw.description === 'string' ? raw.description.trim() : '',
    seed: isSeed(raw.seed) ? raw.seed : randomSeed(),
    master: {
      gain: clamp(raw.master?.gain, 0.2, 1.3, 0.9),
      drive: clamp(raw.master?.drive, 0, 1.0, 0.15),
      sub: clamp(raw.master?.sub, 0, 1.0, 0),
      reverbMix,
      reverbDecay,
    },
    layers,
  };
}
