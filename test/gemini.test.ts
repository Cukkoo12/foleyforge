import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { GenerationError, generateSoundPatch } from '../src/api/geminiSfx.ts';
import { STARTER_PRESETS } from '../src/presets/starterPresets.ts';

type Reply = { status: number; text?: string; message?: string } | 'hang';

// Each test uses its own key, so the fake can tell concurrent tests apart.
const scripts = new Map<string, { reply: (model: string, attempt: number) => Reply; models: string[]; bodies: string[] }>();
const realFetch = globalThis.fetch;
const realWarn = console.warn;

before(() => {
  console.warn = () => {};
  globalThis.fetch = async (input, init) => {
    const url = String(input instanceof Request ? input.url : input);
    const key = new Headers(init?.headers).get('x-goog-api-key') ?? '';
    const script = scripts.get(key);
    if (!script) throw new Error(`Unexpected request to ${url}`);
    const model = /models\/([^:]+)/.exec(url)![1];
    script.models.push(model);
    script.bodies.push(String(init?.body));
    const reply = script.reply(model, script.models.filter((m) => m === model).length);
    if (reply === 'hang') {
      return new Promise((_, reject) => {
        init?.signal?.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError')));
      });
    }
    const body =
      reply.status === 200
        ? { candidates: [{ content: { parts: [{ text: reply.text }] } }] }
        : { error: { code: reply.status, message: reply.message ?? 'failed' } };
    return Response.json(body, { status: reply.status });
  };
});
after(() => {
  globalThis.fetch = realFetch;
  console.warn = realWarn;
});

const good: Reply = { status: 200, text: '```json\n{"name":"Thud","layers":[{"engine":"impact"}]}\n```' };
const busy: Reply = { status: 503, message: 'high demand' };
const LITE = 'gemini-3.5-flash-lite';

function run(key: string, reply: (model: string, attempt: number) => Reply, extra = {}) {
  const script = { reply, models: [] as string[], bodies: [] as string[] };
  scripts.set(key, script);
  return { script, result: generateSoundPatch({ apiKey: key, model: LITE, prompt: 'thud', ...extra }) };
}

test('gemini client', { concurrency: true }, async (t) => {
  await Promise.all([
    t.test('uses the preferred model when it answers', async () => {
      const { script, result } = run('ok', () => good);
      const { patch, model } = await result;
      assert.equal(model, LITE);
      assert.equal(patch.name, 'Thud');
      assert.deepEqual(script.models, [LITE]);
    }),
    t.test('moves on when a model is busy, missing or answers nonsense', async () => {
      const replies: Record<string, Reply> = {
        [LITE]: { status: 404 },
        'gemini-4-helium': { status: 200, text: '{oops' },
        'gemini-3.5-flash': good,
      };
      const { model } = await run('fallback', (m) => replies[m]).result;
      assert.equal(model, 'gemini-3.5-flash');
    }),
    t.test('does not wait for a model that hangs', async () => {
      const started = performance.now();
      const { model } = await run('slow', (m) => (m === LITE ? 'hang' : good)).result;
      assert.equal(model, 'gemini-4-helium');
      assert.ok(performance.now() - started < 7000);
    }),
    t.test('gives the preferred model a second chance', async () => {
      const { script, result } = run('retry', (m, attempt) => (m === LITE && attempt === 2 ? good : busy));
      assert.equal((await result).model, LITE);
      assert.equal(script.models.length, 4);
    }),
    t.test('reports every failure when nothing answers', async () => {
      await assert.rejects(run('down', () => busy).result, (err: GenerationError) => {
        assert.equal(err.status, 503);
        assert.match(err.message, /flash-lite overloaded; gemini-4-helium overloaded/);
        return true;
      });
    }),
    t.test('stops at once when the key is wrong', async () => {
      const { script, result } = run('badkey', () => ({ status: 400, message: 'API key not valid' }));
      await assert.rejects(result, /API key was rejected/);
      assert.equal(script.models.length, 1);
    }),
    t.test('can be cancelled', async () => {
      const abort = new AbortController();
      const { script, result } = run('cancel', () => 'hang', { signal: abort.signal });
      setTimeout(() => abort.abort(), 50);
      await assert.rejects(result, { name: 'AbortError' });
      assert.equal(script.models.length, 1);
    }),
    t.test('a refinement keeps the seed and sends the recipe', async () => {
      const [refine] = STARTER_PRESETS;
      const { script, result } = run('refine', () => good, { refine, style: 'muffled', seconds: 2 });
      assert.equal((await result).patch.seed, refine.seed);
      assert.match(script.bodies[0], /Wooden Door Slam/);
      assert.match(script.bodies[0], /Style: muffled/);
      assert.match(script.bodies[0], /Target length: 2 seconds/);
    }),
  ]);
});
