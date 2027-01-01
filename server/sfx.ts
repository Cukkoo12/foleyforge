import { z } from 'zod';
import { GenerationError, type generateSoundPatch } from '../src/api/geminiSfx.ts';
import { renderPatch } from '../src/core/render.ts';
import { type TexturePool } from '../src/core/textures.ts';
import { encodeWav } from '../src/core/wav.ts';
import { DEFAULT_MODEL, MODELS } from '../src/models.ts';
import { type RawPatch, type SoundPatch, sanitizePatch } from '../src/schema/soundSchema.ts';

const MAX_BODY = 64 * 1024;

const Body = z
  .object({
    prompt: z.string().trim().min(1).max(500).optional(),
    patch: z.looseObject({ layers: z.array(z.looseObject({})).min(1) }).optional(),
    style: z.string().trim().max(200).optional(),
    duration: z.number().min(0.1).max(8).optional(),
    model: z.enum(MODELS).default(DEFAULT_MODEL),
    format: z.enum(['json', 'wav']).default('json'),
  })
  .refine((b) => b.prompt || b.patch, { message: 'Send a "prompt", a "patch" to render, or both to refine.' });

export interface SfxDependencies {
  apiKey: string;
  generate: typeof generateSoundPatch;
  textures: () => TexturePool;
  /** Returns the seconds a caller must wait, or 0. Only Gemini calls are counted. */
  limit: (caller: string) => number;
}

// Any site or agent may call the API; it holds no user data and sets no cookies.
const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
  'Access-Control-Expose-Headers': 'X-FoleyForge-Seed, X-FoleyForge-Model, Retry-After',
};

const json = (body: unknown, status = 200, headers: Record<string, string> = {}) =>
  Response.json(body, { status, headers: { ...CORS, ...headers } });

const USAGE = {
  name: 'FoleyForge SFX API',
  usage: 'POST {"prompt": "heavy wooden door slam", "format": "wav"} to this address.',
  guide: '/llms.txt',
};

export async function handleSfx(request: Request, deps: SfxDependencies): Promise<Response> {
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
  if (request.method === 'GET') return json(USAGE);
  if (request.method !== 'POST') return json({ error: 'Use POST.' }, 405, { Allow: 'GET, POST, OPTIONS' });

  const text = await request.text();
  if (text.length > MAX_BODY) return json({ error: 'The request is too large.' }, 413);
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return json({ error: 'The request body must be JSON.' }, 400);
  }
  const parsed = Body.safeParse(raw);
  if (!parsed.success) {
    const { path, message } = parsed.error.issues[0];
    return json({ error: path.length ? `${path.join('.')}: ${message}` : message }, 400);
  }

  const { prompt, style, duration, model, format } = parsed.data;
  let patch: SoundPatch | undefined = parsed.data.patch && sanitizePatch(parsed.data.patch as RawPatch);
  let usedModel: string | undefined;
  let elapsedMs: number | undefined;

  if (prompt) {
    // The hosting platform sets this header itself, so callers cannot choose it.
    const caller = request.headers.get('x-real-ip') ?? 'unknown';
    const wait = deps.limit(caller);
    if (wait > 0) {
      return json({ error: `Too many sounds at once. Try again in ${wait} s.` }, 429, { 'Retry-After': String(wait) });
    }
    try {
      const result = await deps.generate({
        apiKey: deps.apiKey,
        model,
        prompt,
        refine: patch,
        style,
        seconds: duration,
        signal: request.signal,
      });
      ({ patch, model: usedModel, elapsedMs } = result);
    } catch (err) {
      if (err instanceof GenerationError) return json({ error: err.message }, err.status);
      throw err;
    }
  }

  if (format === 'json') return json({ patch, model: usedModel, elapsedMs });

  const wav = encodeWav(renderPatch(patch!, deps.textures()));
  return new Response(wav, {
    headers: {
      ...CORS,
      'Content-Type': 'audio/wav',
      'X-FoleyForge-Seed': String(patch!.seed),
      ...(usedModel && { 'X-FoleyForge-Model': usedModel }),
    },
  });
}
