import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { TEXTURES } from '../src/core/textures.ts';
import { STARTER_PRESETS } from '../src/presets/starterPresets.ts';

const client = new Client({ name: 'test', version: '1' });

// Started without a key from another folder: no test here may reach Gemini, and the
// server must not depend on where the agent runs it.
before(() =>
  client.connect(
    new StdioClientTransport({
      command: process.execPath,
      args: [join(process.cwd(), 'mcp/server.ts')],
      cwd: tmpdir(),
      env: { GEMINI_API_KEY: '' },
    })
  )
);
after(() => client.close());

const call = async (name: string, args: Record<string, unknown> = {}) => {
  const result = await client.callTool({ name, arguments: args });
  const [content] = result.content as { type: string; text: string }[];
  return { isError: Boolean(result.isError), text: content.text };
};

test('the three tools are described, with examples', async () => {
  const { tools } = await client.listTools();
  assert.deepEqual(tools.map((t) => t.name).sort(), ['generate_sfx', 'list_textures', 'refine_sfx']);
  for (const tool of tools.filter((t) => t.name !== 'list_textures')) {
    assert.match(tool.description ?? '', /Example/);
    for (const [name, schema] of Object.entries(tool.inputSchema.properties ?? {})) {
      assert.ok((schema as { description?: string }).description, `${tool.name}.${name}`);
    }
  }
});

test('list_textures returns the catalog', async () => {
  assert.deepEqual(JSON.parse((await call('list_textures')).text), TEXTURES);
});

test('mistakes come back as errors the agent can act on', async () => {
  const file = join(tmpdir(), 'foleyforge-never-written.wav');
  const recipe = JSON.stringify(STARTER_PRESETS[0]);
  const cases: [string, Record<string, unknown>, RegExp][] = [
    ['generate_sfx', { prompt: 'door', outputPath: '/tmp/door.mp3' }, /must end in \.wav/],
    ['generate_sfx', { prompt: 'door', outputPath: file }, /GEMINI_API_KEY is not set/],
    ['refine_sfx', { patchJson: '{', instruction: 'x', outputPath: file }, /not valid JSON/],
    ['refine_sfx', { patchJson: '{}', instruction: 'x', outputPath: file }, /no layers/],
    ['refine_sfx', { patchJson: recipe, instruction: 'x', outputPath: file }, /GEMINI_API_KEY is not set/],
  ];
  for (const [name, args, message] of cases) {
    const result = await call(name, args);
    assert.ok(result.isError, `${name} should fail`);
    assert.match(result.text, message);
  }
  assert.equal(existsSync(file), false);
});
