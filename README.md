# FoleyForge

Procedural sound effects (SFX) studio powered by the **Gemini API** and a sound engine written in plain TypeScript.

Instead of retrieving static audio clips, FoleyForge asks Gemini for a multi-layer recipe (struck materials, impacts, fragments, friction, air, tones) as JSON, then renders it to audio. Every recipe carries a seed, so the same recipe always gives the same file.

## Quick Start

Needs Node 22.18 or newer.

```bash
npm install
cp .env.example .env   # then put your Gemini API key in .env
npm run dev
```

The key stays on the server: the browser talks to `/api/sfx`, which calls Gemini. Visitors can also enter their own key under **API / Model**; it is then kept in their browser tab and used directly.

## For AI agents

- **MCP server** (`mcp/server.ts`): `generate_sfx`, `refine_sfx` and `list_textures` write `.wav` files straight into a project.
- **HTTP API** (`POST /api/sfx`): one request in, a WAV or JSON recipe out.
- **Guides**: [llms.txt](public/llms.txt) has the full reference; [SKILL.md](docs/SKILL.md) and [AGENTS.md](docs/AGENTS.md) are ready to copy into your own project.

```json
{
  "mcpServers": {
    "foleyforge": {
      "command": "node",
      "args": ["/path/to/foleyforge/mcp/server.ts"],
      "env": { "GEMINI_API_KEY": "your key" }
    }
  }
}
```

## Deploy

The project is set up for Vercel: import the repository and add `GEMINI_API_KEY` as an environment variable. `/api/sfx` allows 10 generated sounds a minute per visitor; the count is kept in memory, so add a firewall rule if you expect abuse.

## Features (v0.1)
- One prompt gives three takes: Original Seed, Heavy & Close, Wide & Airy
- New / Refine modes: start from scratch or change the selected take with an instruction
- Automatic model fallback when a Gemini model is busy, times out or returns an unusable recipe
- Six physical sound engines (modal, impact, granular, friction, whoosh, synth) and a master chain with sub bass, reverb, drive and limiter
- Pool of 20 real CC0 recordings that recipes can bend, reverse and layer ([sources](ASSETS_LICENSE.md))
- Engine in `src/core/` with no dependencies: it runs in the browser and in Node
- 16-bit PCM `.wav` export of exactly the audio you previewed
- Advanced Mixer: per-layer sliders, master section, JSON recipe and a runnable JavaScript snippet with the engine included

## Tests

```bash
npm test
```

## Credits

Recorded textures: Joseph Sardin - [BigSoundBank.com](https://bigsoundbank.com) (CC0). Every file is listed in [ASSETS_LICENSE.md](ASSETS_LICENSE.md).
