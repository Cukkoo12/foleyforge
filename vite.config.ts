import { type Plugin, build, defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

/** Provides src/core/embed.ts as one minified script, for "Copy Web Audio JS Code". */
function engineSource(): Plugin {
  const id = 'virtual:engine-source';
  return {
    name: 'foleyforge-engine-source',
    resolveId: (source) => (source === id ? `\0${id}` : undefined),
    async load(source) {
      if (source !== `\0${id}`) return undefined;
      const result = await build({
        configFile: false,
        logLevel: 'warn',
        publicDir: false,
        build: {
          write: false,
          lib: { entry: 'src/core/embed.ts', formats: ['iife'], name: 'FoleyForgeEngine' },
        },
      });
      const [output] = Array.isArray(result) ? result : [result];
      if (!('output' in output)) throw new Error('The engine bundle was not built');
      return `export default ${JSON.stringify(output.output[0].code)}`;
    },
  };
}

/** Runs the Vercel function in the dev server, so the key never reaches the browser. */
function devApi(): Plugin {
  return {
    name: 'foleyforge-dev-api',
    configureServer(server) {
      process.env.GEMINI_API_KEY ??= loadEnv(server.config.mode, server.config.root, 'GEMINI_').GEMINI_API_KEY;
      server.middlewares.use('/api/sfx', async (req, res, next) => {
        try {
          const chunks: Uint8Array[] = [];
          for await (const chunk of req) chunks.push(chunk as Uint8Array);
          const abort = new AbortController();
          res.on('close', () => abort.abort());
          const { default: api } = await server.ssrLoadModule('/api/sfx.ts');
          const response: Response = await api.fetch(
            new Request(`http://localhost${req.originalUrl}`, {
              method: req.method,
              headers: { 'Content-Type': req.headers['content-type'] ?? '' },
              body: chunks.length ? Buffer.concat(chunks) : undefined,
              signal: abort.signal,
            })
          );
          res.writeHead(response.status, Object.fromEntries(response.headers));
          res.end(Buffer.from(await response.arrayBuffer()));
        } catch (err) {
          next(err);
        }
      });
    },
  };
}

export default defineConfig({
  plugins: [react(), engineSource(), devApi()],
});
