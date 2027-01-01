---
name: foleyforge-sfx
description: Create sound effects (.wav) for games, apps and videos with FoleyForge. Use when a project needs a sound that does not exist yet, when the user asks for SFX, foley, UI sounds or audio feedback, or when an existing FoleyForge sound should be changed.
---

# Sound effects with FoleyForge

FoleyForge turns a description into a 44.1 kHz stereo WAV and an editable JSON recipe. The same recipe always gives the same file.

## With the MCP server

If the `foleyforge` tools are available, use them:

1. `generate_sfx` with `prompt` and an absolute `outputPath` ending in `.wav`. Add `duration` (seconds) for short or timed sounds and `style` for an overall direction.
2. Keep the `recipe` from the result if the sound may change later.
3. `refine_sfx` with that recipe as `patchJson`, an `instruction` and an `outputPath`.
4. `list_textures` shows the real recordings that sounds can be built on.

## With the HTTP API

Use this when the tools are not available:

```bash
curl -X POST https://YOUR-FOLEYFORGE-HOST/api/sfx \
  -H "Content-Type: application/json" \
  -d '{"prompt": "small coin dropped on a wooden table", "duration": 0.8, "format": "wav"}' \
  --fail-with-body -o coin.wav
```

To keep the recipe, ask for `"format": "json"`, save `patch` from the answer, then send `{"patch": ..., "format": "wav"}` to render it. To change a sound, send `patch` together with a `prompt` that says what to change.

Errors come back as `{"error": "..."}`. On status 429, wait for the number of seconds in `Retry-After`. On 503 Gemini is busy, so try again after a few seconds.

## Writing good prompts

- Write in English. Name the object, its material, the action and the space: "rusty iron gate slams shut in a stone corridor".
- Ask for one event per file. Make footsteps or gunshots one at a time and let the game repeat them.
- For sounds that repeat often, make 3 or 4 versions and play them in random order.
- Interface sounds should be short: `duration` 0.1 to 0.4.
- `duration` is a target. Check the real length before relying on it for timing.

## Before you finish

Tell the user which files you wrote and where. You cannot hear the result, so ask them to listen before calling the sounds final.
