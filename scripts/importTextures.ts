/**
 * Turns downloaded recordings into the texture pool:
 *
 *   node scripts/importTextures.ts <folder with the downloaded files>
 *
 * Writes public/textures/*.wav, src/core/textureCatalog.ts and ASSETS_LICENSE.md.
 * Needs ffmpeg on the PATH. The downloads themselves are only read.
 */
import { execFileSync } from 'node:child_process';
import { mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { basename, extname, join } from 'node:path';
import { decodeWav, encodeMonoWav } from '../src/core/wav.ts';
import { type MaterialType } from '../src/schema/soundSchema.ts';

interface Source {
  id: string;
  /** BigSoundBank number and title; either may appear in the file name. */
  number: string;
  title: string;
  material: MaterialType;
  /** The part to keep, in seconds, chosen by looking at each recording's waveform. */
  from: number;
  to: number;
  description: string;
}

const SOURCES: Source[] = [
  { id: 'chain-rattle', number: '0359', title: 'Heavy chain', material: 'metal', from: 2.0, to: 4.1, description: 'heavy iron chain moving and rattling' },
  { id: 'metal-bars-fall', number: '1776', title: '2 sheet metal bars falling #1', material: 'metal', from: 0.05, to: 1.5, description: 'two thin steel bars clattering on the ground' },
  { id: 'iron-bar-drop', number: '0235', title: 'Iron bar falls #2', material: 'metal', from: 0, to: 1.05, description: 'solid iron bar dropped on the ground, short ring' },
  { id: 'gate-squeak', number: '0303', title: 'Squeaky metal gate #1', material: 'metal', from: 0.05, to: 1.15, description: 'rusty metal gate hinge squeaking' },
  { id: 'gate-slam', number: '2358', title: 'Metal gate: closing #1', material: 'metal', from: 1.8, to: 3.4, description: 'large metal barrier slamming shut' },
  { id: 'glass-shatter', number: '0148', title: 'Glass shattering', material: 'glass', from: 0, to: 1.8, description: 'drinking glass exploding on a hard floor' },
  { id: 'glass-debris', number: '0771', title: 'Broken glass', material: 'glass', from: 1.95, to: 2.9, description: 'a handful of glass shards dropping' },
  { id: 'twig-snap', number: '1299', title: 'Breaking twigs #1', material: 'wood', from: 3.74, to: 3.94, description: 'one dry twig snapping; slow it down for breaking planks and bones' },
  { id: 'floor-creak', number: '3053', title: 'Squeaky hardwood floor #3', material: 'wood', from: 0.25, to: 0.9, description: 'old oak floorboard creaking' },
  { id: 'wood-knock', number: '1588', title: 'Gavel, 1 blow', material: 'wood', from: 0.02, to: 0.32, description: 'single hard knock of a wooden gavel' },
  { id: 'rocks-fall', number: '1022', title: 'Falling rock', material: 'stone', from: 14.95, to: 18, description: 'heavy stones tumbling onto a pile' },
  { id: 'stone-slide', number: '0580', title: 'Tombstone opening', material: 'stone', from: 10.8, to: 13.6, description: 'heavy stone slab dragged over stone' },
  { id: 'gravel-step', number: '0085', title: 'Heavy footsteps on gravel', material: 'stone', from: 5.6, to: 6.12, description: 'one heavy footstep crunching on gravel' },
  { id: 'splash-big', number: '1519', title: 'Splash, Big #1', material: 'hollow', from: 0.24, to: 2.6, description: 'big stone plunging into deep water' },
  { id: 'splash-small', number: '1529', title: 'Splash, Small #1', material: 'hollow', from: 0.06, to: 2, description: 'small stone plopping into a pond' },
  { id: 'fire-ignite', number: '1340', title: 'Gasoline catching fire #1', material: 'hollow', from: 0, to: 1.65, description: 'fuel igniting with a soft whoomp, then crackling flames' },
  { id: 'cloth-rub', number: '1104', title: 'Rubbing a synthetic coat', material: 'stone', from: 5.85, to: 7.05, description: 'synthetic coat fabric rubbing and rustling' },
  { id: 'cloth-rip', number: '0013', title: 'Fabric ripping', material: 'stone', from: 4.65, to: 5.95, description: 'cloth being torn' },
  { id: 'wind-howl', number: '0155', title: 'Whistling wind #2', material: 'hollow', from: 18.85, to: 21.85, description: 'wind howling through a chimney' },
  { id: 'rope-swing', number: '1796', title: 'Whoosh #4', material: 'hollow', from: 0.12, to: 0.6, description: 'long rope swung through the air' },
];

const SAMPLE_RATE = 44100;

/** Strips the differences between a title and the file name a browser saves it under. */
const normalize = (text: string) => text.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

function findFile(files: string[], { number, title }: Source): string | undefined {
  const byNumber = new RegExp(`(^|\\D)${number}(\\D|$)`);
  return (
    files.find((f) => byNumber.test(basename(f, extname(f)))) ??
    files.find((f) => normalize(basename(f, extname(f))) === normalize(title))
  );
}

function decode(path: string): Float32Array {
  const wav = execFileSync(
    'ffmpeg',
    ['-v', 'error', '-i', path, '-vn', '-ac', '1', '-ar', String(SAMPLE_RATE), '-c:a', 'pcm_s16le', '-f', 'wav', '-'],
    { maxBuffer: 256 * 1024 * 1024 }
  );
  return decodeWav(wav).samples;
}

function cut(samples: Float32Array, { from, to }: Source): Float32Array {
  const out = samples.slice(Math.round(from * SAMPLE_RATE), Math.round(to * SAMPLE_RATE));
  const peak = out.reduce((p, x) => Math.max(p, Math.abs(x)), 0);
  if (peak === 0) throw new Error(`nothing to hear between ${from} and ${to} s`);
  const fadeIn = 0.002 * SAMPLE_RATE;
  const fadeOut = 0.04 * SAMPLE_RATE;
  return out.map((x, i) => (x / peak) * 0.89 * Math.min(1, i / fadeIn, (out.length - 1 - i) / fadeOut));
}

const folder = process.argv[2];
if (!folder) {
  console.error('Usage: node scripts/importTextures.ts <folder with the downloaded files>');
  process.exit(1);
}

const files = readdirSync(folder, { recursive: true, encoding: 'utf8' })
  .filter((f) => /\.(wav|flac|aiff?|ogg|mp3)$/i.test(f))
  .map((f) => join(folder, f));
const found = SOURCES.flatMap((source) => {
  const file = findFile(files, source);
  return file ? [{ ...source, file }] : [];
});
const missing = SOURCES.filter((s) => !found.some((f) => f.id === s.id));
for (const s of missing) console.warn(`missing  ${s.title}  https://bigsoundbank.com/s${s.number}.html`);
if (found.length === 0) {
  console.error('No known recording in that folder; nothing was changed.');
  process.exit(1);
}

// Decode everything before writing, so a bad file cannot leave half a pool behind.
const textures = found.map((s) => {
  try {
    return { ...s, samples: cut(decode(s.file), s) };
  } catch (err) {
    throw new Error(`${s.file}: ${err instanceof Error ? err.message : err}`);
  }
});

mkdirSync('public/textures', { recursive: true });
for (const t of textures) {
  writeFileSync(`public/textures/${t.id}.wav`, encodeMonoWav({ samples: t.samples, sampleRate: SAMPLE_RATE }));
  console.log(`${t.id.padEnd(16)} ${(t.samples.length / SAMPLE_RATE).toFixed(2)}s  ${basename(t.file)}`);
}

const entries = textures.map(({ id, description, material, samples }) => {
  const seconds = Number((samples.length / SAMPLE_RATE).toFixed(2));
  return `  { id: '${id}', description: '${description}', material: '${material}', seconds: ${seconds} },`;
});
writeFileSync(
  'src/core/textureCatalog.ts',
  `// Written by scripts/importTextures.ts. Run it again instead of editing this file.
import { type TextureInfo } from './textures.ts';

export const TEXTURES: readonly TextureInfo[] = [
${entries.join('\n')}
];
`
);

writeFileSync(
  'ASSETS_LICENSE.md',
  `# Asset licenses

FoleyForge's own code and recipes are original work. The recordings below are the only third-party audio in the project.

Sounds: Joseph Sardin - [BigSoundBank.com](https://bigsoundbank.com), released under [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) ([license page](https://bigsoundbank.com/droit.html)). Each one was shortened, mixed to mono and levelled for use as a texture.

| File | Original recording |
|---|---|
${textures.map((t) => `| \`public/textures/${t.id}.wav\` | [${t.title}](https://bigsoundbank.com/s${t.number}.html) |`).join('\n')}
`
);
console.log(`\n${textures.length} of ${SOURCES.length} textures imported.`);
