import { type SoundPatch } from '../schema/soundSchema.ts';
import { layerLength, renderLayer } from './engines.ts';
import { applyMaster } from './master.ts';
import { createRng, deriveSeed } from './rng.ts';
import { EMPTY_POOL, type TexturePool } from './textures.ts';
import { type StereoAudio } from './wav.ts';

export const SAMPLE_RATE = 44100;
const MAX_SECONDS = 10;
const SILENCE = 0.0005;
const FADE_SEC = 0.012;

/** Drops the inaudible end of the reverb tail and fades into the cut. */
function trimTail({ left, right, sampleRate }: StereoAudio): StereoAudio {
  const fade = Math.round(FADE_SEC * sampleRate);
  let end = left.length;
  while (end > fade && Math.abs(left[end - 1]) < SILENCE && Math.abs(right[end - 1]) < SILENCE) end--;
  end = Math.min(left.length, end + fade);
  const out = { left: left.slice(0, end), right: right.slice(0, end), sampleRate };
  for (let i = 0; i < fade && i < end; i++) {
    out.left[end - 1 - i] *= i / fade;
    out.right[end - 1 - i] *= i / fade;
  }
  return out;
}

/**
 * Turns a recipe into audio. Pure TypeScript with seeded randomness, so the browser,
 * the API and the MCP server produce the same samples from the same patch.
 */
export function renderPatch(patch: SoundPatch, textures: TexturePool = EMPTY_POOL): StereoAudio {
  const audible = patch.layers.map((layer, index) => ({ layer, index })).filter(({ layer }) => !layer.muted);
  const dryEnd = audible.reduce((end, { layer }) => Math.max(end, layer.startTime + layerLength(layer)), 0.1);
  const tail = patch.master.reverbMix > 0.01 ? patch.master.reverbDecay : 0;
  const frames = Math.ceil(Math.min(MAX_SECONDS, dryEnd + tail + 0.05) * SAMPLE_RATE);
  const left = new Float32Array(frames);
  const right = new Float32Array(frames);

  for (const { layer, index } of audible) {
    renderLayer({ layer, rng: createRng(deriveSeed(patch.seed, index)), sampleRate: SAMPLE_RATE, textures, left, right });
  }
  applyMaster(left, right, patch.master, SAMPLE_RATE);
  return trimTail({ left, right, sampleRate: SAMPLE_RATE });
}
