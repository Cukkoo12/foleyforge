import { type FilterType } from '../schema/soundSchema.ts';
import { type Rng } from './rng.ts';

/** Filter and pitch sweeps are updated once per block; 32 samples is under 1 ms. */
export const CONTROL_BLOCK = 32;

/** Exponential ramp from `from` to `to`, holding `to` after `duration`. */
export function sweep(from: number, to: number, t: number, duration: number): number {
  return t >= duration ? to : from * Math.pow(to / from, t / duration);
}

/** RBJ biquad, transposed direct form II. */
export class Biquad {
  private b0 = 1;
  private b1 = 0;
  private b2 = 0;
  private a1 = 0;
  private a2 = 0;
  private z1 = 0;
  private z2 = 0;
  private readonly sampleRate: number;

  constructor(sampleRate: number) {
    this.sampleRate = sampleRate;
  }

  set(type: FilterType, freq: number, q: number): void {
    const w = (2 * Math.PI * Math.min(this.sampleRate * 0.45, Math.max(20, freq))) / this.sampleRate;
    const cos = Math.cos(w);
    // Low/high-pass Q is a resonance in dB, as in the Web Audio API; the others use plain Q.
    const resonance = type === 'lowpass' || type === 'highpass' ? Math.pow(10, q / 20) : Math.max(0.05, q);
    const alpha = Math.sin(w) / (2 * resonance);
    let b0: number, b1: number, b2: number;
    let a0 = 1 + alpha;
    let a2 = 1 - alpha;

    switch (type) {
      case 'lowpass':
        b1 = 1 - cos;
        b0 = b2 = b1 / 2;
        break;
      case 'highpass':
        b1 = -(1 + cos);
        b0 = b2 = -b1 / 2;
        break;
      case 'bandpass':
        b0 = alpha;
        b1 = 0;
        b2 = -alpha;
        break;
      case 'notch':
        b0 = b2 = 1;
        b1 = -2 * cos;
        break;
      case 'peaking': {
        const amp = Math.pow(10, PEAKING_GAIN_DB / 40);
        b0 = 1 + alpha * amp;
        b1 = -2 * cos;
        b2 = 1 - alpha * amp;
        a0 = 1 + alpha / amp;
        a2 = 1 - alpha / amp;
        break;
      }
    }

    this.b0 = b0 / a0;
    this.b1 = b1 / a0;
    this.b2 = b2 / a0;
    this.a1 = (-2 * cos) / a0;
    this.a2 = a2 / a0;
  }

  process(x: number): number {
    const y = this.b0 * x + this.z1;
    this.z1 = this.b1 * x - this.a1 * y + this.z2;
    this.z2 = this.b2 * x - this.a2 * y;
    return y;
  }
}

const PEAKING_GAIN_DB = 9;

export type NoiseColor = 'white_noise' | 'pink_noise' | 'brown_noise';

/** Returns a per-sample noise source; the colours are scaled to similar loudness. */
export function createNoise(color: NoiseColor, rng: Rng): () => number {
  if (color === 'white_noise') return () => rng() * 2 - 1;

  if (color === 'brown_noise') {
    let last = 0;
    return () => {
      last = (last + 0.02 * (rng() * 2 - 1)) / 1.02;
      return last * 3.2;
    };
  }

  let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
  return () => {
    const w = rng() * 2 - 1;
    b0 = 0.99886 * b0 + w * 0.0555179;
    b1 = 0.99332 * b1 + w * 0.0750759;
    b2 = 0.969 * b2 + w * 0.153852;
    b3 = 0.8665 * b3 + w * 0.3104856;
    b4 = 0.55 * b4 + w * 0.5329522;
    b5 = -0.7616 * b5 - w * 0.016898;
    const out = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.11;
    b6 = w * 0.115926;
    return out;
  };
}

/** Slowly wandering value in 0..1, used to make air and friction feel uneven. */
export function createDrift(rng: Rng, sampleRate: number, rateHz: number): () => number {
  const step = rateHz / sampleRate;
  let phase = 1;
  let from = rng();
  let to = from;
  return () => {
    phase += step;
    if (phase >= 1) {
      phase -= Math.floor(phase);
      from = to;
      to = rng();
    }
    const smooth = phase * phase * (3 - 2 * phase);
    return from + (to - from) * smooth;
  };
}

/** Linear attack, hold, exponential fall to silence. Times in seconds. */
export function percussiveEnvelope(t: number, attack: number, hold: number, fall: number): number {
  if (t < attack) return t / attack;
  const after = t - attack - hold;
  if (after <= 0) return 1;
  if (after >= fall) return 0;
  return Math.exp((-6.9 * after) / fall) * (1 - after / fall);
}

/** Sine from a phase in cycles. */
export const sine = (phase: number): number => Math.sin(2 * Math.PI * phase);

/** Residual that removes most aliasing from sawtooth and square steps. */
export function polyBlep(phase: number, step: number): number {
  if (phase < step) {
    const t = phase / step;
    return t + t - t * t - 1;
  }
  if (phase > 1 - step) {
    const t = (phase - 1) / step;
    return t * t + t + t + 1;
  }
  return 0;
}
