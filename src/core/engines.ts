import { type MaterialType, type SoundLayer } from '../schema/soundSchema.ts';
import {
  Biquad,
  CONTROL_BLOCK,
  createDrift,
  createNoise,
  percussiveEnvelope,
  polyBlep,
  sine,
  sweep,
} from './dsp.ts';
import { type Rng, between } from './rng.ts';
import { type TexturePool } from './textures.ts';

/** Partial ratios, how fast upper partials die, and how long the contact noise lasts. */
interface MaterialModel {
  ratios: number[];
  damping: number;
  contactSec: number;
  contactLevel: number;
}

const MATERIALS: Record<MaterialType, MaterialModel> = {
  metal: { ratios: [1, 1.58, 2.24, 2.76, 4.07, 5.43, 6.89, 8.21], damping: 0.22, contactSec: 0.006, contactLevel: 0.5 },
  glass: { ratios: [1, 2.32, 3.85, 4.25, 5.12, 6.91, 8.74], damping: 0.4, contactSec: 0.004, contactLevel: 0.6 },
  wood: { ratios: [1, 1.47, 2.09, 2.56, 2.91, 3.82, 4.95], damping: 1.5, contactSec: 0.012, contactLevel: 0.9 },
  stone: { ratios: [1, 1.31, 1.94, 2.67, 3.55, 4.41], damping: 2.4, contactSec: 0.01, contactLevel: 1.1 },
  hollow: { ratios: [1, 2.01, 3.04, 4.12, 5.28, 6.45], damping: 0.7, contactSec: 0.014, contactLevel: 0.7 },
};

const RINGING: readonly MaterialType[] = ['metal', 'glass', 'hollow'];

export interface LayerContext {
  layer: SoundLayer;
  rng: Rng;
  sampleRate: number;
  textures: TexturePool;
  /** Dry stereo bus. */
  left: Float32Array;
  right: Float32Array;
}

/** How long the layer sounds, in seconds from its own start. */
export function layerLength(layer: SoundLayer): number {
  const gesture = layer.attack + layer.hold + layer.decay + layer.release;
  // The last grain may start at the end of the span and still has to ring out.
  return layer.engine === 'granular' ? layer.hold + layer.decay + 0.35 : gesture;
}

/** Runs a mono generator through the layer's filter sweep and pan into the bus. */
function writeFiltered(ctx: LayerContext, generate: (t: number, i: number) => number, lfo = false): void {
  const { layer, sampleRate, left, right } = ctx;
  const start = Math.round(layer.startTime * sampleRate);
  const count = Math.min(Math.ceil(layerLength(layer) * sampleRate), left.length - start);
  const filter = new Biquad(sampleRate);
  const angle = ((layer.pan + 1) * Math.PI) / 4;
  const gainL = Math.cos(angle) * layer.gain;
  const gainR = Math.sin(angle) * layer.gain;
  const wobble = lfo ? layer.lfoDepth * 0.4 : 0;

  for (let i = 0; i < count; i++) {
    const t = i / sampleRate;
    if (i % CONTROL_BLOCK === 0) {
      const freq = sweep(layer.filterStartFreq, layer.filterEndFreq, t, layer.filterDecay);
      filter.set(layer.filterType, freq * (1 + wobble * sine(layer.lfoRate * t)), layer.filterQ);
    }
    const x = filter.process(generate(t, i));
    left[start + i] += x * gainL;
    right[start + i] += x * gainR;
  }
}

/** A struck object: damped inharmonic partials excited by a short burst of contact noise. */
function renderModal(ctx: LayerContext): void {
  const { layer, rng, sampleRate } = ctx;
  const model = MATERIALS[layer.material];
  const ring = Math.max(0.08, layer.decay + layer.release);
  const noise = createNoise(layer.material === 'wood' ? 'pink_noise' : 'white_noise', rng);

  const partials = model.ratios.flatMap((ratio, idx) => {
    const freq = ratio * between(rng, 0.985, 1.015);
    const amp = (0.34 * between(rng, 0.65, 1.15)) / Math.pow(idx + 1, 0.72);
    const life = ring / (1 + idx * model.damping);
    // Real plates and bottles have near-identical mode pairs; their slow beating
    // is what separates a ringing object from a plain sine.
    const split = RINGING.includes(layer.material) ? between(rng, 0.001, 0.004) : 0;
    const pair = [{ freq, amp, life, phase: rng() }];
    if (split) pair.push({ freq: freq * (1 + split), amp: amp * 0.6, life: life * 0.85, phase: rng() });
    return pair;
  });

  let glide = layer.pitchStart;
  writeFiltered(ctx, (t, i) => {
    if (i % CONTROL_BLOCK === 0) glide = sweep(layer.pitchStart, layer.pitchEnd, t, layer.pitchDecay);
    let out = 0;
    for (const p of partials) {
      const hz = glide * p.freq;
      if (t >= p.life || hz > 16000) continue;
      p.phase += hz / sampleRate;
      out += sine(p.phase) * p.amp * percussiveEnvelope(t, layer.attack, 0, p.life);
    }
    if (t < model.contactSec * 6) out += noise() * model.contactLevel * Math.exp(-t / model.contactSec);
    return out;
  });
}

/** A heavy hit: pitch-dropping body, noise mass and a sharp contact click. */
function renderImpact(ctx: LayerContext): void {
  const { layer, rng, sampleRate } = ctx;
  const fall = Math.max(0.06, layer.decay + layer.release);
  const low = Math.max(22, Math.min(layer.pitchStart, layer.pitchEnd));
  const attack = Math.min(0.008, layer.attack);
  const mass = createNoise('brown_noise', rng);
  const click = createNoise('white_noise', rng);
  const massFilter = new Biquad(sampleRate);
  const clickFilter = new Biquad(sampleRate);
  clickFilter.set('highpass', 1800, 0);
  const massStart = Math.max(250, layer.filterStartFreq * 0.7);
  let phase = 0;
  let hz = layer.pitchStart;

  writeFiltered(ctx, (t, i) => {
    if (i % CONTROL_BLOCK === 0) {
      hz = sweep(Math.max(40, layer.pitchStart), low, t, Math.max(0.02, layer.pitchDecay));
      massFilter.set('lowpass', sweep(massStart, 90, t, Math.max(0.05, fall * 0.7)), 0);
    }
    phase += hz / sampleRate;
    // Mild shaping adds the harmonics that keep the body audible on small speakers.
    const body = Math.tanh(1.8 * sine(phase)) * 0.85 * percussiveEnvelope(t, attack, layer.hold, fall);
    const thump = massFilter.process(mass()) * 1.3 * percussiveEnvelope(t, 0.003, layer.hold, fall * 0.85);
    const snap = t < 0.03 ? clickFilter.process(click()) * 0.45 * Math.exp(-t / 0.004) : 0;
    return body + thump + snap;
  });
}

/** Scattered fragments: many tiny hits that thin out and quieten over the gesture. */
function renderGranular(ctx: LayerContext): void {
  const { layer, rng, sampleRate, left, right } = ctx;
  const model = MATERIALS[layer.material];
  const ringing = RINGING.includes(layer.material);
  const span = Math.max(0.08, layer.hold + layer.decay);
  const level = (layer.gain * 1.1) / Math.sqrt(Math.min(layer.density, 10));

  for (let g = 0; g < layer.density; g++) {
    const progress = g / layer.density;
    const at = layer.startTime + Math.pow(progress, 1.35) * span + rng() * (span / layer.density) * 0.8;
    // Cubing the random part gives a few loud fragments among many quiet ones.
    const amp = level * (1 - progress * 0.65) * (0.25 + 0.75 * Math.pow(rng(), 3)) * (ringing ? 0.55 : 1);
    const angle = ((Math.max(-1, Math.min(1, layer.pan + between(rng, -0.65, 0.65))) + 1) * Math.PI) / 4;
    const gainL = Math.cos(angle) * amp;
    const gainR = Math.sin(angle) * amp;
    const dur = ringing
      ? 0.03 + rng() * Math.min(0.28, layer.release)
      : between(rng, 0.012, 0.055);

    const start = Math.round(at * sampleRate);
    const count = Math.min(Math.ceil(dur * sampleRate), left.length - start);
    const pitch = sweep(layer.pitchStart, layer.pitchEnd, progress * span, layer.pitchDecay);
    const base = Math.min(9000, Math.max(150, pitch * between(rng, 0.65, 2.05)));
    const modes = model.ratios.slice(0, 4).map((r) => ({ hz: base * r * between(rng, 0.98, 1.02), phase: rng() }));
    const noise = createNoise(rng() > 0.4 ? 'white_noise' : 'pink_noise', rng);
    const filter = new Biquad(sampleRate);
    const centre = sweep(layer.filterStartFreq, layer.filterEndFreq, progress * span, layer.filterDecay);
    filter.set('bandpass', Math.min(12000, Math.max(150, centre * between(rng, 0.5, 1.7))), between(rng, 0.8, 3));

    for (let i = 0; i < count; i++) {
      const t = i / sampleRate;
      let x = filter.process(noise()) * (ringing ? 0.8 * Math.exp(-t / 0.003) : 2.2);
      if (ringing) {
        modes.forEach((m, k) => {
          if (m.hz > 16000) return;
          m.phase += m.hz / sampleRate;
          x += (sine(m.phase) / (k + 1)) * Math.exp((-3 * k * t) / dur);
        });
      }
      x *= percussiveEnvelope(t, 0.0015, 0, dur);
      left[start + i] += x * gainL;
      right[start + i] += x * gainR;
    }
  }
}

/** Stick-slip: irregular tiny releases shake the body of the object being dragged. */
function renderFriction(ctx: LayerContext): void {
  const { layer, rng, sampleRate } = ctx;
  const model = MATERIALS[layer.material];
  const length = layerLength(layer);
  const hiss = createNoise('pink_noise', rng);
  const pressure = createDrift(rng, sampleRate, 11);
  const body = [1, model.ratios[1], model.ratios[2]].map((ratio) => ({ ratio, filter: new Biquad(sampleRate) }));
  let untilSlip = 0;
  let slip = 0;

  writeFiltered(
    ctx,
    (t, i) => {
      if (i % CONTROL_BLOCK === 0) {
        const centre = sweep(layer.filterStartFreq, layer.filterEndFreq, t, layer.filterDecay);
        for (const b of body) b.filter.set('bandpass', Math.min(14000, centre * b.ratio), Math.max(4, layer.filterQ * 1.6));
      }
      const push = pressure();
      if (--untilSlip <= 0) {
        const rate = sweep(layer.pitchStart, layer.pitchEnd, t, layer.pitchDecay) * 0.35;
        const wobble = 1 + layer.lfoDepth * 0.6 * sine(layer.lfoRate * t);
        untilSlip = (sampleRate / Math.max(12, rate * wobble)) * between(rng, 0.7, 1.35);
        slip = between(rng, 0.4, 1) * (rng() > 0.5 ? 1 : -1);
      }
      slip *= 0.9;
      const excite = slip * 1.6 + hiss() * 0.35;
      let out = excite * 0.12;
      for (const b of body) out += b.filter.process(excite) / b.ratio;
      const fadeIn = Math.min(1, t / layer.attack);
      const fadeOut = Math.min(1, Math.max(0, (length - t) / (layer.decay + layer.release)));
      return out * 1.6 * (0.45 + 0.55 * push) * fadeIn * fadeOut;
    },
    true
  );
}

/** Moving air, or a slow-attack riser when the attack is long. */
function renderWhoosh(ctx: LayerContext): void {
  const { layer, rng, sampleRate } = ctx;
  const color = layer.source === 'white_noise' || layer.source === 'brown_noise' ? layer.source : 'pink_noise';
  const noise = createNoise(color, rng);
  const turbulence = createDrift(rng, sampleRate, 9);
  const fall = layer.decay + layer.release;

  writeFiltered(
    ctx,
    (t) => {
      const swell = t < layer.attack ? Math.pow(t / layer.attack, 2) : percussiveFall(t - layer.attack - layer.hold, fall);
      return noise() * 1.5 * swell * (0.7 + 0.3 * turbulence());
    },
    true
  );
}

/** Slower than a struck object's fall, so air keeps some body before it fades. */
function percussiveFall(after: number, fall: number): number {
  if (after <= 0) return 1;
  return after >= fall ? 0 : Math.pow(1 - after / fall, 2.4);
}

function adsr(layer: SoundLayer, t: number): number {
  const { attack, hold, decay, sustain, release } = layer;
  if (t < attack) return t / attack;
  if (t < attack + hold) return 1;
  const inDecay = t - attack - hold;
  if (inDecay < decay) return sustain + (1 - sustain) * Math.pow(1 - inDecay / decay, 2);
  return sustain * Math.max(0, 1 - (inDecay - decay) / release);
}

/** Electronic tones: lasers, chimes, alarms. */
function renderSynth(ctx: LayerContext): void {
  const { layer, sampleRate } = ctx;
  const length = layerLength(layer);
  const isFm = layer.source === 'fm';
  const voices = isFm ? [1] : [0.992, 1.008];
  const phases = voices.map(() => 0);
  let modPhase = 0;
  let hz = layer.pitchStart;

  writeFiltered(ctx, (t, i) => {
    if (i % CONTROL_BLOCK === 0) hz = sweep(layer.pitchStart, layer.pitchEnd, t, layer.pitchDecay);
    let deviation = 0;
    if (isFm) {
      modPhase += (hz * layer.fmRatio) / sampleRate;
      deviation = sine(modPhase) * sweep(Math.max(1, layer.fmDepth), Math.max(1, layer.fmDepth * 0.15), t, length);
    }

    let out = 0;
    voices.forEach((detune, v) => {
      const step = (hz * detune + deviation) / sampleRate;
      phases[v] += step;
      phases[v] -= Math.floor(phases[v]);
      const p = phases[v];
      const half = (p + 0.5) % 1;
      switch (layer.source) {
        case 'sawtooth':
          out += 2 * p - 1 - polyBlep(p, step);
          break;
        case 'square':
          out += (p < 0.5 ? 1 : -1) + polyBlep(p, step) - polyBlep(half, step);
          break;
        case 'triangle':
          out += 1 - 4 * Math.abs(half - 0.5);
          break;
        default:
          out += sine(p);
      }
    });
    return (out / voices.length) * 0.65 * adsr(layer, t);
  });
}

/** Plays a recording at any speed, forwards or backwards, shaped like any other layer. */
function renderTexture(ctx: LayerContext): void {
  const { layer, textures, sampleRate } = ctx;
  const texture = textures.get(layer.texture);
  if (!texture) {
    renderGranular({ ...ctx, layer: { ...layer, engine: 'granular' } });
    return;
  }
  const { samples } = texture;
  const step = (layer.rate * texture.sampleRate) / sampleRate;
  const first = Math.floor(layer.offset * samples.length);
  const at = (n: number) => samples[layer.reverse ? samples.length - 1 - n : n] ?? 0;
  const fall = layer.decay + layer.release;
  // Recordings end abruptly when trimmed; fade the last few milliseconds.
  const edge = 0.004 * texture.sampleRate;

  writeFiltered(ctx, (t, i) => {
    const pos = first + i * step;
    const n = Math.floor(pos);
    const remaining = samples.length - 1 - pos;
    if (remaining <= 0) return 0;
    const f = pos - n;
    const a = at(n - 1), b = at(n), c = at(n + 1), d = at(n + 2);
    const cubic = b + 0.5 * f * (c - a + f * (2 * a - 5 * b + 4 * c - d + f * (3 * (b - c) + d - a)));
    const fadeIn = Math.min(1, t / layer.attack);
    return cubic * fadeIn * percussiveFall(t - layer.attack - layer.hold, fall) * Math.min(1, remaining / edge);
  });
}

export function renderLayer(ctx: LayerContext): void {
  switch (ctx.layer.engine) {
    case 'modal': return renderModal(ctx);
    case 'impact': return renderImpact(ctx);
    case 'granular': return renderGranular(ctx);
    case 'friction': return renderFriction(ctx);
    case 'whoosh': return renderWhoosh(ctx);
    case 'synth': return renderSynth(ctx);
    case 'texture': return renderTexture(ctx);
  }
}
