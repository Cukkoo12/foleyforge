import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { CEILING, peakOf } from '../src/core/master.ts';
import { renderPatch } from '../src/core/render.ts';
import { TEXTURES, type TexturePool } from '../src/core/textures.ts';
import { decodeWav, encodeWav, type StereoAudio } from '../src/core/wav.ts';
import { createTakes } from '../src/engine/variation.ts';
import { STARTER_PRESETS } from '../src/presets/starterPresets.ts';
import { type EngineType, type SoundLayer, type SoundPatch, sanitizePatch } from '../src/schema/soundSchema.ts';

const patchOf = (layers: Partial<SoundLayer>[], master: Partial<SoundPatch['master']> = {}): SoundPatch =>
  sanitizePatch({
    seed: 42,
    layers,
    master: { gain: 1, drive: 0, sub: 0, reverbMix: 0, reverbDecay: 0.5, ...master },
  });

const POOL: TexturePool = new Map(
  TEXTURES.map(({ id }) => [id, decodeWav(readFileSync(`public/textures/${id}.wav`))])
);

const rms = (x: Float32Array, from = 0, to = x.length) => {
  let sum = 0;
  for (let i = from; i < to; i++) sum += x[i] * x[i];
  return Math.sqrt(sum / Math.max(1, to - from));
};

const assertClean = (audio: StereoAudio, label: string) => {
  assert.ok(audio.left.every(Number.isFinite) && audio.right.every(Number.isFinite), `${label}: NaN or infinity`);
  const peak = peakOf(audio.left, audio.right);
  assert.ok(peak <= CEILING + 1e-4, `${label}: peak ${peak} is over the ceiling`);
  assert.ok(peak > 0.15, `${label}: peak ${peak} is too quiet`);
  const last = audio.left.length - 1;
  assert.ok(Math.abs(audio.left[last]) < 1e-3, `${label}: ends with a click`);
};

const ENGINES: EngineType[] = ['modal', 'impact', 'granular', 'friction', 'whoosh', 'synth', 'texture'];

test('the same patch always gives the same samples', () => {
  for (const preset of STARTER_PRESETS) {
    assert.deepEqual(encodeWav(renderPatch(preset)), encodeWav(renderPatch(structuredClone(preset))));
  }
});

test('a different seed gives a different sound', () => {
  const [preset] = STARTER_PRESETS;
  assert.notDeepEqual(renderPatch(preset).left, renderPatch({ ...preset, seed: preset.seed + 1 }).left);
});

test('takes are repeatable and differ from each other', () => {
  const [a, b, c] = createTakes(STARTER_PRESETS[0]);
  assert.deepEqual(createTakes(STARTER_PRESETS[0])[1].patch, b.patch);
  assert.notDeepEqual(renderPatch(a.patch).left, renderPatch(b.patch).left);
  assert.notDeepEqual(renderPatch(b.patch).left, renderPatch(c.patch).left);
});

test('presets and their takes are clean and loud enough', () => {
  for (const preset of STARTER_PRESETS) {
    for (const take of createTakes(preset)) assertClean(renderPatch(take.patch, POOL), `${preset.name} / ${take.label}`);
  }
});

test('every engine survives its extreme settings', () => {
  const lows = { startTime: 0, gain: 1, pitchStart: 1, pitchEnd: 1, pitchDecay: 0, attack: 0, hold: 0, decay: 0, release: 0, filterStartFreq: 1, filterEndFreq: 1, filterQ: 0, density: 0, lfoRate: 0, lfoDepth: 0, fmRatio: 0, fmDepth: 0 };
  const highs = { startTime: 3, gain: 1, pitchStart: 1e6, pitchEnd: 1e6, pitchDecay: 9, attack: 9, hold: 9, decay: 9, sustain: 1, release: 9, filterStartFreq: 1e6, filterEndFreq: 1e6, filterQ: 99, density: 99, lfoRate: 99, lfoDepth: 9, fmRatio: 99, fmDepth: 1e6 };
  for (const engine of ENGINES) {
    for (const extreme of [lows, highs]) {
      const audio = renderPatch(patchOf([{ engine, source: 'fm', ...extreme }], { gain: 1.3, drive: 1, sub: 1, reverbMix: 0.8, reverbDecay: 4 }));
      assert.ok(audio.left.every(Number.isFinite), `${engine}: NaN or infinity`);
      assert.ok(peakOf(audio.left, audio.right) <= CEILING + 1e-4, `${engine}: over the ceiling`);
    }
  }
});

test('pan moves a layer to the chosen side', () => {
  const left = renderPatch(patchOf([{ engine: 'impact', pan: -1 }]));
  assert.ok(rms(left.left) > 100 * rms(left.right));
});

test('muting every layer gives silence', () => {
  const audio = renderPatch(patchOf([{ engine: 'impact', muted: true }]));
  assert.equal(peakOf(audio.left, audio.right), 0);
});

test('editing one layer does not change the noise of another', () => {
  const solo = patchOf([{ engine: 'whoosh' }, { engine: 'impact', muted: true }]);
  const edited = patchOf([{ engine: 'whoosh' }, { engine: 'modal', pitchStart: 900, muted: true }]);
  assert.deepEqual(renderPatch(solo).left, renderPatch(edited).left);
});

test('sub adds low end and reverb adds a tail', () => {
  const hit: Partial<SoundLayer>[] = [{ engine: 'impact', pitchStart: 120, pitchEnd: 60, decay: 0.2 }];
  const dry = renderPatch(patchOf(hit));
  const wet = renderPatch(patchOf(hit, { reverbMix: 0.5, reverbDecay: 1.5 }));
  assert.ok(wet.left.length > dry.left.length + 0.5 * dry.sampleRate);
  assert.notDeepEqual(renderPatch(patchOf(hit, { sub: 1 })).left, dry.left);
});

test('texture layers honour speed, direction and filter', () => {
  const sampleRate = 22050;
  // A tone that gets louder, so direction can be read from the energy.
  const samples = Float32Array.from({ length: sampleRate }, (_, i) => (i / sampleRate) * Math.sin((2 * Math.PI * 500 * i) / sampleRate));
  const pool: TexturePool = new Map([['ramp', { samples, sampleRate }]]);
  const layer: Partial<SoundLayer> = { engine: 'texture', attack: 0.001, hold: 2, decay: 0.1, release: 0.1, filterType: 'lowpass', filterStartFreq: 18000, filterEndFreq: 18000 };
  const play = (extra: Partial<SoundLayer>) => {
    const patch = patchOf([{ ...layer, ...extra }]);
    patch.layers[0].texture = 'ramp';
    return renderPatch(patch, pool);
  };

  const forward = play({});
  const half = Math.floor(forward.left.length / 2);
  assert.ok(Math.abs(forward.left.length / 44100 - 1) < 0.05);
  assert.ok(rms(forward.left, half) > 1.5 * rms(forward.left, 0, half));

  const reversed = play({ reverse: true });
  assert.ok(rms(reversed.left, 0, half) > 1.5 * rms(reversed.left, half));
  assert.ok(Math.abs(play({ rate: 2 }).left.length / 44100 - 0.5) < 0.05);
});

test('WAV files have a valid header and survive a round trip', () => {
  const audio = renderPatch(STARTER_PRESETS[1]);
  const bytes = encodeWav(audio);
  const decoded = decodeWav(bytes);
  assert.equal(bytes.length, 44 + audio.left.length * 4);
  assert.equal(decoded.sampleRate, 44100);
  const worst = decoded.samples.reduce((w, x, i) => Math.max(w, Math.abs(x - (audio.left[i] + audio.right[i]) / 2)), 0);
  assert.ok(worst < 1 / 16384, `worst error ${worst}`);
  assert.throws(() => decodeWav(new Uint8Array(100)), /Not a WAV/);
});

test('invalid recipes are repaired', () => {
  const patch = sanitizePatch({ seed: -1, layers: [{ engine: 'nope', texture: 'missing', gain: NaN }] } as never);
  assert.equal(patch.layers[0].engine, 'impact');
  assert.equal(patch.layers[0].texture, '');
  assert.ok(Number.isInteger(patch.seed) && patch.seed >= 0);
});

test('the texture catalog, files and licence list agree', () => {
  const ids = TEXTURES.map((t) => t.id).sort();
  assert.ok(ids.length > 0);
  assert.deepEqual(readdirSync('public/textures').map((f) => f.replace('.wav', '')).sort(), ids);
  const licence = readFileSync('ASSETS_LICENSE.md', 'utf8');
  for (const { id, seconds } of TEXTURES) {
    assert.ok(licence.includes(`public/textures/${id}.wav`), `${id} has no licence entry`);
    const { samples, sampleRate } = POOL.get(id)!;
    assert.ok(Math.abs(samples.length / sampleRate - seconds) < 0.01, `${id}: wrong length in the catalog`);
  }
});

test('texture layers in the presets point at real recordings', () => {
  for (const preset of STARTER_PRESETS) {
    for (const layer of preset.layers.filter((l) => l.engine === 'texture')) {
      assert.ok(POOL.has(layer.texture), `${preset.name} / ${layer.name}`);
    }
  }
});
