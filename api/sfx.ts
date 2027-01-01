import { join } from 'node:path';
import { generateSoundPatch } from '../src/api/geminiSfx.ts';
import { createRateLimit } from '../server/rateLimit.ts';
import { handleSfx } from '../server/sfx.ts';
import { textureLoader } from '../server/textures.ts';

const textures = textureLoader(join(process.cwd(), 'public/textures'));
const limit = createRateLimit(10, 60_000);

/** Vercel Function: keeps the Gemini key on the server. */
export default {
  fetch: (request: Request): Promise<Response> =>
    handleSfx(request, {
      apiKey: process.env.GEMINI_API_KEY ?? '',
      generate: generateSoundPatch,
      textures,
      limit,
    }),
};
