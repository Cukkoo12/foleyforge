import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createRateLimit } from '../server/rateLimit.ts';
import { handleSfx, type SfxDependencies } from '../server/sfx.ts';
import { textureLoader } from '../server/textures.ts';
import { GenerationError, type GenerateSfxOptions } from '../src/api/geminiSfx.ts';
import { decodeWav } from '../src/core/wav.ts';
import { STARTER_PRESETS } from '../src/presets/starterPresets.ts';

const [preset] = STARTER_PRESETS;

function setup(overrides: Partial<SfxDependencies> = {}) {
  const calls: GenerateSfxOptions[] = [];
  const deps: SfxDependencies = {
    apiKey: 'secret-key',
    generate: async (options) => {
      calls.push(options);
      return { patch: options.refine ?? preset, model: options.model, elapsedMs: 5 };
    },
    textures: textureLoader('public/textures'),
    limit: () => 0,
    ...overrides,
  };
  const post = (body: unknown) =>
    handleSfx(
      new Request('http://test/api/sfx', { method: 'POST', body: typeof body === 'string' ? body : JSON.stringify(body) }),
      deps
    );
  return { calls, deps, post };
}

test('a prompt returns a recipe and passes the options on', async () => {
  const { calls, post } = setup();
  const response = await post({ prompt: ' door slam ', duration: 1.5, style: 'muffled' });
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('access-control-allow-origin'), '*');
  assert.deepEqual(((await response.json()) as { patch: unknown }).patch, preset);
  assert.equal(calls[0].prompt, 'door slam');
  assert.equal(calls[0].seconds, 1.5);
  assert.equal(calls[0].style, 'muffled');
});

test('format wav returns playable audio', async () => {
  const response = await setup().post({ prompt: 'door slam', format: 'wav' });
  assert.equal(response.headers.get('content-type'), 'audio/wav');
  assert.equal(response.headers.get('x-foleyforge-seed'), String(preset.seed));
  assert.ok(decodeWav(new Uint8Array(await response.arrayBuffer())).samples.length > 10000);
});

test('a patch alone is rendered without Gemini and without using the limit', async () => {
  const { calls, post } = setup({ limit: () => 30 });
  const response = await post({ patch: preset, format: 'wav' });
  assert.equal(response.status, 200);
  assert.equal(calls.length, 0);
});

test('a patch with a prompt is a refinement', async () => {
  const { calls, post } = setup();
  await post({ patch: preset, prompt: 'heavier' });
  assert.deepEqual(calls[0].refine, preset);
});

test('bad requests are explained', async () => {
  const { calls, post } = setup();
  const cases: [unknown, number, RegExp][] = [
    ['{oops', 400, /must be JSON/],
    [{}, 400, /Send a "prompt"/],
    [{ prompt: '   ' }, 400, /^prompt/],
    [{ prompt: 'x'.repeat(501) }, 400, /^prompt/],
    [{ prompt: 'x', duration: 99 }, 400, /^duration/],
    [{ prompt: 'x', model: 'other-model' }, 400, /^model/],
    [{ patch: { layers: [] } }, 400, /^patch.layers/],
    ['x'.repeat(70000), 413, /too large/],
  ];
  for (const [body, status, message] of cases) {
    const response = await post(body);
    assert.equal(response.status, status);
    assert.match(((await response.json()) as { error: string }).error, message);
  }
  assert.equal(calls.length, 0);
});

test('Gemini failures keep their status and never show the key', async () => {
  const { post } = setup({
    generate: async () => {
      throw new GenerationError('No Gemini model answered.', 503);
    },
  });
  const response = await post({ prompt: 'x' });
  assert.equal(response.status, 503);
  assert.doesNotMatch(await response.text(), /secret-key/);
});

test('callers over the limit are told when to retry', async () => {
  const { calls, post } = setup({ limit: () => 12 });
  const response = await post({ prompt: 'x' });
  assert.equal(response.status, 429);
  assert.equal(response.headers.get('retry-after'), '12');
  assert.equal(calls.length, 0);
});

test('the limit counts per caller and frees up over time', () => {
  let now = 0;
  const limit = createRateLimit(2, 60_000, () => now);
  assert.equal(limit('a'), 0);
  now = 10_000;
  assert.equal(limit('a'), 0);
  assert.equal(limit('a'), 50);
  assert.equal(limit('b'), 0);
  now = 60_001;
  assert.equal(limit('a'), 0);
});

test('other methods get help, CORS or a refusal', async () => {
  const { deps } = setup();
  const send = (method: string) => handleSfx(new Request('http://test/api/sfx', { method }), deps);
  assert.match(((await (await send('GET')).json()) as { usage: string }).usage, /POST/);
  assert.equal((await send('OPTIONS')).status, 204);
  assert.equal((await send('DELETE')).status, 405);
});
