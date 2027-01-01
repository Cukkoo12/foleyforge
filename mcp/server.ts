/**
 * FoleyForge MCP server (stdio). Lets a coding agent write sound effects straight into
 * a project:
 *
 *   GEMINI_API_KEY=... node mcp/server.ts
 *
 * stdout carries the protocol, so nothing here may print to it.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, extname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';
import { type GenerateSfxResult, generateSoundPatch } from '../src/api/geminiSfx.ts';
import { renderPatch } from '../src/core/render.ts';
import { TEXTURES } from '../src/core/textures.ts';
import { encodeWav } from '../src/core/wav.ts';
import { DEFAULT_MODEL } from '../src/models.ts';
import { type RawPatch, type SoundPatch, sanitizePatch } from '../src/schema/soundSchema.ts';
import { textureLoader } from '../server/textures.ts';

const textures = textureLoader(fileURLToPath(new URL('../public/textures/', import.meta.url)));

const text = (value: unknown) => ({
  content: [{ type: 'text' as const, text: typeof value === 'string' ? value : JSON.stringify(value) }],
});

function wavPath(outputPath: string): string {
  if (extname(outputPath).toLowerCase() !== '.wav') throw new Error('outputPath must end in .wav');
  return resolve(outputPath);
}

function parsePatch(patchJson: string): SoundPatch {
  let raw: RawPatch;
  try {
    raw = JSON.parse(patchJson) as RawPatch;
  } catch {
    throw new Error('patchJson is not valid JSON. Pass the "recipe" value from an earlier result.');
  }
  if (!Array.isArray(raw?.layers) || raw.layers.length === 0) {
    throw new Error('patchJson has no layers. Pass the "recipe" value from an earlier result.');
  }
  return sanitizePatch(raw);
}

function save({ patch, model }: GenerateSfxResult, file: string) {
  const audio = renderPatch(patch, textures());
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, encodeWav(audio));
  return text({
    file,
    seconds: Number((audio.left.length / audio.sampleRate).toFixed(2)),
    seed: patch.seed,
    model,
    recipe: patch,
  });
}

const apiKey = process.env.GEMINI_API_KEY ?? '';
const model = process.env.GEMINI_MODEL ?? DEFAULT_MODEL;

function design(options: { prompt: string; refine?: SoundPatch; style?: string; seconds?: number }) {
  if (!apiKey) throw new Error('GEMINI_API_KEY is not set. Add it to the "env" of this MCP server.');
  return generateSoundPatch({ apiKey, model, ...options });
}

const outputPath = z
  .string()
  .describe('Where to write the sound, ending in .wav. Prefer an absolute path; missing folders are created and an existing file is replaced. Example: "/home/me/game/assets/sfx/door_slam.wav"');

const server = new McpServer({ name: 'foleyforge', version: '0.1.0' });

server.registerTool(
  'generate_sfx',
  {
    title: 'Generate a sound effect',
    description:
      'Designs a new sound effect from a description and writes it as a 44.1 kHz stereo WAV. Use it whenever a game, app or video needs a sound that does not exist yet. ' +
      'Describe the object, its material, the action and the space. Returns the file path, length, seed and the recipe; keep the recipe if you may want to refine the sound. ' +
      'Example: {"prompt": "heavy oak door slams shut in a stone hallway", "outputPath": "/home/me/game/assets/sfx/door_slam.wav", "duration": 1.5}',
    inputSchema: {
      prompt: z.string().min(1).max(500).describe('What should be heard, in English. Example: "small coin dropped on a wooden table"'),
      outputPath,
      style: z.string().max(200).optional().describe('Overall direction. Examples: "8-bit arcade", "muffled, from the next room", "cinematic trailer"'),
      duration: z.number().min(0.1).max(8).optional().describe('Wanted length in seconds. A target, not a guarantee: check "seconds" in the result.'),
    },
    annotations: { readOnlyHint: false, destructiveHint: true, openWorldHint: true },
  },
  async ({ prompt, outputPath, style, duration }) => {
    const file = wavPath(outputPath);
    return save(await design({ prompt, style, seconds: duration }), file);
  }
);

server.registerTool(
  'refine_sfx',
  {
    title: 'Change an existing sound effect',
    description:
      'Changes a sound made by generate_sfx and writes the new version as a WAV. Everything the instruction does not mention stays the same. ' +
      'Example: {"patchJson": "<recipe from the earlier result>", "instruction": "heavier, with a longer metallic ring", "outputPath": "/home/me/game/assets/sfx/door_slam_2.wav"}',
    inputSchema: {
      patchJson: z.string().describe('The "recipe" value from an earlier result, as a JSON string.'),
      instruction: z.string().min(1).max(500).describe('What to change. Example: "shorter and darker, no reverb"'),
      outputPath,
    },
    annotations: { readOnlyHint: false, destructiveHint: true, openWorldHint: true },
  },
  async ({ patchJson, instruction, outputPath }) => {
    const file = wavPath(outputPath);
    const refine = parsePatch(patchJson);
    return save(await design({ prompt: instruction, refine }), file);
  }
);

server.registerTool(
  'list_textures',
  {
    title: 'List the real recordings',
    description:
      'Lists the CC0 recordings that sounds can be built on. generate_sfx already picks from them by itself; call this to see which real materials are available before writing a prompt. Takes no arguments.',
    annotations: { readOnlyHint: true, openWorldHint: false },
  },
  () => text(TEXTURES)
);

await server.connect(new StdioServerTransport());
