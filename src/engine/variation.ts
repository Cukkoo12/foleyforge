import { type SoundPatch, sanitizePatch } from '../schema/soundSchema.ts';
import { between, createRng } from '../core/rng.ts';

/** Nudges a patch around its recipe. The new seed decides every change, so it can be repeated. */
export function createVariation(base: SoundPatch, seed: number, intensity = 0.14): SoundPatch {
  const rng = createRng(seed);
  const jitter = (value: number, pct: number) => value * (1 + between(rng, -pct, pct));
  return sanitizePatch({
    ...base,
    seed,
    master: { ...base.master, drive: base.master.drive + between(rng, -0.05, 0.05) },
    layers: base.layers.map((layer) => ({
      ...layer,
      pitchStart: jitter(layer.pitchStart, intensity),
      pitchEnd: jitter(layer.pitchEnd, intensity),
      pitchDecay: jitter(layer.pitchDecay, intensity * 0.8),
      fmRatio: layer.source === 'fm' ? jitter(layer.fmRatio, intensity * 0.35) : layer.fmRatio,
      fmDepth: layer.source === 'fm' ? jitter(layer.fmDepth, intensity) : layer.fmDepth,
      filterStartFreq: jitter(layer.filterStartFreq, intensity * 1.1),
      filterEndFreq: jitter(layer.filterEndFreq, intensity * 1.1),
      decay: jitter(layer.decay, intensity * 0.7),
      release: jitter(layer.release, intensity * 0.7),
      rate: jitter(layer.rate, intensity * 0.6),
      pan: layer.pan + between(rng, -0.12, 0.12),
    })),
  });
}

export interface Take {
  id: string;
  label: string;
  patch: SoundPatch;
}

const nextSeed = (seed: number, step: number) => (seed + step) >>> 0;

function heavyAndClose(base: SoundPatch): SoundPatch {
  const p = createVariation(base, nextSeed(base.seed, 1), 0.08);
  return sanitizePatch({
    ...p,
    master: {
      ...p.master,
      drive: p.master.drive + 0.14,
      sub: p.master.sub + 0.35,
      reverbMix: p.master.reverbMix * 0.35,
      reverbDecay: p.master.reverbDecay * 0.6,
    },
    layers: p.layers.map((l) => ({
      ...l,
      gain: l.engine === 'impact' ? l.gain * 1.1 : l.gain,
      pan: l.pan * 0.35,
      pitchStart: l.pitchStart * 0.72,
      pitchEnd: l.pitchEnd * 0.72,
      rate: l.rate * 0.78,
      filterStartFreq: l.filterStartFreq * 0.7,
      filterEndFreq: l.filterEndFreq * 0.7,
      decay: l.decay * 1.12,
    })),
  });
}

function wideAndAiry(base: SoundPatch): SoundPatch {
  const p = createVariation(base, nextSeed(base.seed, 2), 0.08);
  return sanitizePatch({
    ...p,
    master: {
      ...p.master,
      drive: p.master.drive * 0.5,
      sub: p.master.sub * 0.5,
      reverbMix: p.master.reverbMix + 0.24,
      reverbDecay: p.master.reverbDecay * 1.6 + 0.3,
    },
    layers: p.layers.map((l, i) => ({
      ...l,
      gain: l.engine === 'impact' ? l.gain * 0.85 : l.gain,
      // Keep low impacts centred; spread everything else to alternating sides.
      pan: l.engine === 'impact' ? l.pan : l.pan + (i % 2 === 0 ? -0.4 : 0.4),
      pitchStart: l.pitchStart * 1.14,
      pitchEnd: l.pitchEnd * 1.14,
      rate: l.rate * 1.1,
      filterStartFreq: l.filterStartFreq * 1.3,
      filterEndFreq: l.filterEndFreq * 1.3,
      release: l.release * 1.35,
    })),
  });
}

/** Turns one recipe into the three result cards without further API calls. */
export function createTakes(base: SoundPatch): Take[] {
  return [
    { id: 'original', label: 'Original Seed', patch: base },
    { id: 'heavy', label: 'Heavy & Close', patch: heavyAndClose(base) },
    { id: 'wide', label: 'Wide & Airy', patch: wideAndAiry(base) },
  ];
}
