## Sound effects

This project makes its sound effects with FoleyForge. Do not download sounds from the web or leave placeholder audio files.

- If the `foleyforge` MCP tools are available, call `generate_sfx` with an English `prompt` and an absolute `outputPath` ending in `.wav`. Use `refine_sfx` with the returned `recipe` to change a sound.
- Otherwise send `POST https://YOUR-FOLEYFORGE-HOST/api/sfx` with `{"prompt": "...", "duration": 1, "format": "wav"}` and save the answer as a `.wav` file.
- Name the object, material, action and space in the prompt: "heavy oak door slams shut in a stone hallway".
- One event per file. For sounds that repeat often, make 3 or 4 versions and play them in random order.
- Interface sounds: `duration` 0.1 to 0.4 seconds.
- Save each recipe next to its sound as `<name>.sfx.json`, so the sound can be refined later.
- You cannot hear the result. List the new files and ask the user to listen.
