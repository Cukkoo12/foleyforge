import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { TEXTURES, type TexturePool } from '../src/core/textures.ts';
import { decodeWav } from '../src/core/wav.ts';

/** Reads the recordings on first use and keeps them for the life of the process. */
export function textureLoader(folder: string): () => TexturePool {
  let pool: TexturePool | undefined;
  return () =>
    (pool ??= new Map(TEXTURES.map(({ id }) => [id, decodeWav(readFileSync(join(folder, `${id}.wav`)))])));
}
