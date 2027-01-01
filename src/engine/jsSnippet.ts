import { type SoundPatch } from '../schema/soundSchema';

/** Builds a script that plays the patch on any page, with the engine included. */
export function buildJsSnippet(patch: SoundPatch, engineSource: string, textureUrl: string): string {
  // "<" is escaped so the code can also be pasted inside a <script> tag.
  const literal = (value: unknown) => JSON.stringify(value, null, 2).replace(/</g, '\\u003c');
  const usesRecordings = patch.layers.some((l) => l.engine === 'texture' && l.texture && !l.muted);
  const title = patch.name.replace(/\s+/g, ' ');

  return `// FoleyForge sound: ${title}
// Call playSfx() from a click or key press; browsers block sound before that.
${usesRecordings ? '// Uses CC0 recordings from BigSoundBank.com. For production, copy them to your own\n// server and change textureUrl.\n' : ''}const playSfx = (() => {
  const textureUrl = ${literal(textureUrl)};
  const recipe = ${literal(patch).replace(/\n/g, '\n  ')};

  ${engineSource.trim()}

  const load = async (id) => {
    const response = await fetch(textureUrl + id + '.wav');
    if (!response.ok) throw new Error('Could not load ' + response.url);
    return [id, FoleyForgeEngine.decodeWav(new Uint8Array(await response.arrayBuffer()))];
  };
  const render = async () => {
    const used = recipe.layers.filter((l) => l.engine === 'texture' && l.texture && !l.muted);
    const ids = [...new Set(used.map((l) => l.texture))];
    return FoleyForgeEngine.renderPatch(recipe, new Map(await Promise.all(ids.map(load))));
  };

  let context;
  let sound;
  return async () => {
    context ??= new AudioContext();
    void context.resume();
    sound ??= render().catch((error) => {
      sound = undefined;
      throw error;
    });
    const { left, right, sampleRate } = await sound;
    const buffer = context.createBuffer(2, left.length, sampleRate);
    buffer.copyToChannel(left, 0);
    buffer.copyToChannel(right, 1);
    const source = context.createBufferSource();
    source.buffer = buffer;
    source.connect(context.destination);
    source.start();
    return source;
  };
})();
`;
}
