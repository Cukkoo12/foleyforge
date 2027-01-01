# FoleyForge

Procedural sound effects (SFX) studio powered by the **Gemini API** and a sound engine written in plain TypeScript.

Instead of retrieving static audio clips, FoleyForge asks Gemini for a multi-layer recipe (struck materials, impacts, fragments, friction, air, tones) as JSON, then renders it to audio. Every recipe carries a seed, so the same recipe always gives the same file.

## Quick Start

```bash
npm install
cp .env.example .env
# Add your VITE_GEMINI_API_KEY in .env (or paste it directly inside the app)
npm run dev
```

In development the key is read from `.env`. Production builds never include it: paste a key under **API / Model**, where it stays in the browser tab.

## Features (v0.1)
- One prompt gives three takes: Original Seed, Heavy & Close, Wide & Airy
- New / Refine modes: start from scratch or change the selected take with an instruction
- Automatic model fallback when a Gemini model is busy, times out or returns an unusable recipe
- Six physical sound engines (modal, impact, granular, friction, whoosh, synth) and a master chain with sub bass, reverb, drive and limiter
- Pool of 20 real CC0 recordings that recipes can bend, reverse and layer ([sources](ASSETS_LICENSE.md))
- Engine in `src/core/` with no dependencies: it runs in the browser and in Node
- 16-bit PCM `.wav` export of exactly the audio you previewed
- Advanced Mixer: per-layer sliders, master section and JSON recipe

## Tests

```bash
npm test
```

Needs Node 22.18 or newer, which runs TypeScript directly.

## Credits

Recorded textures: Joseph Sardin - [BigSoundBank.com](https://bigsoundbank.com) (CC0). Every file is listed in [ASSETS_LICENSE.md](ASSETS_LICENSE.md).
