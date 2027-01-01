import { type MaterialType } from '../schema/soundSchema.ts';
import { type MonoAudio } from './wav.ts';

export interface TextureInfo {
  id: string;
  /** Shown to Gemini and to agents, so it says what the recording sounds like. */
  description: string;
  /** Closest synth material, used when the recording cannot be loaded. */
  material: MaterialType;
  seconds: number;
}

/** Recordings in `public/textures/<id>.wav`; sources are listed in ASSETS_LICENSE.md. */
export { TEXTURES } from './textureCatalog.ts';

export type TexturePool = ReadonlyMap<string, MonoAudio>;

export const EMPTY_POOL: TexturePool = new Map();
