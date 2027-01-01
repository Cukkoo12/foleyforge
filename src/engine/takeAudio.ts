import { type SoundPatch } from '../schema/soundSchema.ts';
import { renderPatch } from '../core/render.ts';
import { TEXTURES, type TexturePool } from '../core/textures.ts';
import { type MonoAudio, type StereoAudio, decodeWav, encodeWav } from '../core/wav.ts';

let pool: Promise<TexturePool> | null = null;

/** Fetches the recordings once. A missing file only costs its layer the real texture. */
function loadTextures(): Promise<TexturePool> {
  pool ??= Promise.all(
    TEXTURES.map(async ({ id }): Promise<[string, MonoAudio] | null> => {
      try {
        const response = await fetch(`${import.meta.env.BASE_URL}textures/${id}.wav`);
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        return [id, decodeWav(new Uint8Array(await response.arrayBuffer()))];
      } catch (err) {
        console.warn(`[FoleyForge] Texture ${id} did not load:`, err);
        return null;
      }
    })
  ).then((entries) => new Map(entries.filter((e) => e !== null)));
  return pool;
}

const cache = new WeakMap<SoundPatch, Promise<StereoAudio>>();

/** Renders a take once; preview, waveform and download all share the result. */
export function renderTake(patch: SoundPatch): Promise<StereoAudio> {
  let audio = cache.get(patch);
  if (!audio) {
    audio = loadTextures().then((textures) => renderPatch(patch, textures));
    cache.set(patch, audio);
  }
  return audio;
}

export function toAudioBuffer({ left, right, sampleRate }: StereoAudio): AudioBuffer {
  const buffer = new AudioBuffer({ length: left.length, numberOfChannels: 2, sampleRate });
  buffer.copyToChannel(left, 0);
  buffer.copyToChannel(right, 1);
  return buffer;
}

export async function downloadPatchAsWav(patch: SoundPatch, label = ''): Promise<void> {
  const blob = new Blob([encodeWav(await renderTake(patch))], { type: 'audio/wav' });
  const url = URL.createObjectURL(blob);
  const slug = `${patch.name} ${label}`
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '') || 'foleyforge-sfx';

  const a = document.createElement('a');
  a.href = url;
  a.download = `${slug}.wav`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
