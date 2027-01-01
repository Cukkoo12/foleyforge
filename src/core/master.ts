import { type MasterSection } from '../schema/soundSchema.ts';
import { Biquad, sine } from './dsp.ts';

/** -1 dBFS: loud, with room for the overshoot that lossy encoders add. */
export const CEILING = 0.891;

const SUB_HZ = 46;
const LIMITER_LOOKAHEAD_SEC = 0.003;
const LIMITER_RELEASE_SEC = 0.08;

const COMB_MS = [29.7, 34.1, 37.3, 41.1, 43.7, 47.9];
const ALLPASS_MS = [5.0, 1.7, 0.7];
const STEREO_OFFSET_MS = 0.9;

export function peakOf(left: Float32Array, right: Float32Array): number {
  let peak = 0;
  for (let i = 0; i < left.length; i++) peak = Math.max(peak, Math.abs(left[i]), Math.abs(right[i]));
  return peak;
}

function scale(left: Float32Array, right: Float32Array, factor: number): void {
  for (let i = 0; i < left.length; i++) {
    left[i] *= factor;
    right[i] *= factor;
  }
}

/** Adds a deep sine that follows the energy already present in the low end. */
function addSub(left: Float32Array, right: Float32Array, amount: number, sampleRate: number): void {
  const band = new Biquad(sampleRate);
  band.set('lowpass', 170, 0);
  const rise = 1 - Math.exp(-1 / (0.002 * sampleRate));
  const fall = 1 - Math.exp(-1 / (0.09 * sampleRate));
  let level = 0;
  for (let i = 0; i < left.length; i++) {
    const low = Math.abs(band.process((left[i] + right[i]) * 0.5));
    level += (low - level) * (low > level ? rise : fall);
    const sub = sine((i * SUB_HZ) / sampleRate) * level * amount * 1.4;
    left[i] += sub;
    right[i] += sub;
  }
}

/** One reverb channel: parallel damped combs into series allpasses. */
function reverbChannel(input: Float32Array, decaySec: number, offsetMs: number, sampleRate: number): Float32Array {
  const out = new Float32Array(input.length);
  const lengthOf = (ms: number) => Math.round(((ms + offsetMs) / 1000) * sampleRate);

  for (const ms of COMB_MS) {
    const line = new Float32Array(lengthOf(ms));
    const feedback = Math.pow(10, (-3 * line.length) / sampleRate / decaySec);
    let pos = 0;
    let damped = 0;
    for (let i = 0; i < input.length; i++) {
      const delayed = line[pos];
      // Air and walls absorb highs first.
      damped = delayed * 0.72 + damped * 0.28;
      line[pos] = input[i] + damped * feedback;
      pos = pos + 1 === line.length ? 0 : pos + 1;
      out[i] += delayed / COMB_MS.length;
    }
  }

  for (const ms of ALLPASS_MS) {
    const line = new Float32Array(lengthOf(ms));
    let pos = 0;
    for (let i = 0; i < out.length; i++) {
      const delayed = line[pos];
      const fed = out[i] + delayed * 0.6;
      line[pos] = fed;
      out[i] = delayed - fed * 0.6;
      pos = pos + 1 === line.length ? 0 : pos + 1;
    }
  }
  return out;
}

function addReverb(left: Float32Array, right: Float32Array, master: MasterSection, sampleRate: number): void {
  const mono = new Float32Array(left.length);
  const lowCut = new Biquad(sampleRate);
  lowCut.set('highpass', 140, 0);
  for (let i = 0; i < mono.length; i++) mono[i] = lowCut.process((left[i] + right[i]) * 0.5);

  const wetL = reverbChannel(mono, master.reverbDecay, 0, sampleRate);
  const wetR = reverbChannel(mono, master.reverbDecay, STEREO_OFFSET_MS, sampleRate);
  const wet = master.reverbMix * 1.5;
  const dry = 1 - master.reverbMix * 0.4;
  for (let i = 0; i < left.length; i++) {
    left[i] = left[i] * dry + wetL[i] * wet;
    right[i] = right[i] * dry + wetR[i] * wet;
  }
}

/** Soft saturation on a bus already normalised to 1, so drive behaves the same at any level. */
function saturate(left: Float32Array, right: Float32Array, drive: number): void {
  const k = drive * 5;
  const norm = 1 / Math.tanh(k);
  for (let i = 0; i < left.length; i++) {
    left[i] = Math.tanh(left[i] * k) * norm;
    right[i] = Math.tanh(right[i] * k) * norm;
  }
}

/** Look-ahead limiter: nothing leaves the engine above the ceiling. */
function limit(left: Float32Array, right: Float32Array, sampleRate: number): void {
  const look = Math.max(1, Math.round(LIMITER_LOOKAHEAD_SEC * sampleRate));
  const release = 1 - Math.exp(-1 / (LIMITER_RELEASE_SEC * sampleRate));
  const count = left.length;
  const target = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    target[i] = Math.min(1, CEILING / Math.max(1e-9, Math.abs(left[i]), Math.abs(right[i])));
  }
  // Walk backwards so gain is already down when the peak arrives.
  for (let i = count - 2; i >= 0; i--) target[i] = Math.min(target[i], target[i + 1] + 1 / look);

  let gain = 1;
  for (let i = 0; i < count; i++) {
    gain = Math.min(target[i], gain + (1 - gain) * release);
    left[i] *= gain;
    right[i] *= gain;
  }
}

/** Sub → reverb → drive → level → limiter, in place. */
export function applyMaster(left: Float32Array, right: Float32Array, master: MasterSection, sampleRate: number): void {
  if (peakOf(left, right) < 1e-6) return;
  if (master.sub > 0.01) addSub(left, right, master.sub, sampleRate);
  if (master.reverbMix > 0.01) addReverb(left, right, master, sampleRate);
  scale(left, right, 1 / peakOf(left, right));
  if (master.drive > 0.01) saturate(left, right, master.drive);
  // Gain 1 fills the headroom exactly; above it the limiter adds density.
  scale(left, right, CEILING * master.gain);
  limit(left, right, sampleRate);
}
