import { type SoundPatch } from '../schema/soundSchema';
import { type GenerateSfxOptions, type GenerateSfxResult } from './geminiSfx';

/**
 * Uses the visitor's own key straight from the browser when there is one, and the
 * server's key through /api/sfx otherwise.
 */
export async function requestSound(options: GenerateSfxOptions): Promise<GenerateSfxResult> {
  if (options.apiKey.trim()) {
    const { generateSoundPatch } = await import('./geminiSfx');
    return generateSoundPatch(options);
  }

  const { model, prompt, refine, signal, onStatus } = options;
  onStatus?.('Designing layers…');
  const response = await fetch('/api/sfx', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ prompt, model, patch: refine }),
    signal,
  });
  const body = (await response.json().catch(() => null)) as
    | { patch: SoundPatch; model: string; elapsedMs: number; error?: undefined }
    | { error: string }
    | null;
  if (!body) throw new Error(`The sound server is not available (${response.status}).`);
  if (body.error !== undefined) throw new Error(body.error);
  return body;
}
