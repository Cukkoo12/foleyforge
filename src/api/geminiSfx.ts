import { ApiError, GoogleGenAI, ThinkingLevel } from '@google/genai';
import { type RawPatch, type SoundPatch, sanitizePatch } from '../schema/soundSchema.ts';
import { TEXTURES } from '../core/textures.ts';
import { randomSeed } from '../core/rng.ts';

const FALLBACK_MODELS = ['gemini-4-helium', 'gemini-3.5-flash', 'gemini-3.5-flash-lite'];
const MODEL_TIMEOUT_MS = 12000;

const ACOUSTIC_ANGLES = [
  'close-mic studio foley with crisp physical transient',
  'heavy cinematic weight with deep resonant body',
  'raw textured realism with rich debris and friction details',
  'natural indoor acoustic reflections with organic tail',
];

const TEXTURE_LIST = TEXTURES.map((t) => `  - "${t.id}" (${t.seconds.toFixed(1)}s): ${t.description}`).join('\n');

const SYSTEM_INSTRUCTION = `You are a master Hollywood foley sound designer for FoleyForge.
NEVER output a single simple beep or 1-layer sine wave!
ALWAYS design 3 to 6 layered physical sound modules that combine into a realistic sound effect.

Available "engine" types (choose the right physical engines for each layer):
- "impact": physical thuds, punches, door slams, explosions, footsteps, gunshots (sub drop + noise body + snap)
- "modal": resonant physical materials ("material": "metal"|"wood"|"glass"|"stone"|"hollow") for swords, bells, knocks, coins, latches, hits
- "granular": scattered micro-particles ("density": 8-26) for glass shatter, gravel crunch, rain, debris, fire crackle, footsteps, typing, coins
- "friction": textured stick-slip scraping for rusty hinges, door creaks, sword unsheath, zippers, dragging, wind whistle (use lfoRate/lfoDepth for organic wobble)
- "whoosh": filtered air/fire/blast sweeps (use source "brown_noise" for explosions/thunder, "pink_noise" for wind/whoosh, "white_noise" for steam/hiss)
- "synth": ONLY for sci-fi lasers, UI chimes, alarms, engines, magic tones (use source "fm" with non-integer fmRatio like 2.76 or "sawtooth"/"triangle")
- "texture": a real recording, and the best source of realism.

Real recordings (the only valid "texture" ids):
${TEXTURE_LIST}
Start every design by checking this list. If a recording matches the material or motion, build the sound around 1 or 2 of them and add synthesized layers for weight, detail and air. If none matches, as for lasers or UI sounds, use synthesized layers alone.
A texture layer MUST have all of these fields:
- "texture": one id copied exactly from the list
- "rate": 0.25-4; below 1 is deeper, larger and longer
- "reverse": true only for suction and build-ups
- "offset": 0-0.95, where to start in the recording
- "hold" + "decay" is how much of it is heard, so "hold" is normally its length divided by "rate"
- "filterType": "lowpass" with both filter frequencies at 18000 keeps it natural; lower them only for muffled or distant sounds

Cinematic finish:
- Riser: a "whoosh" with a long attack (0.3-1.0) that peaks exactly when the main hit starts. Use it for big, dramatic sounds only.
- "master.sub" (0-1) adds deep bass under low hits: 0 for small or bright sounds, 0.3-0.5 for heavy objects, 0.7 and above for explosions and giants.
- "master.drive" (0-1) adds grit and density; "reverbMix" and "reverbDecay" place the sound in a space that suits it.
- Times are in seconds. Line up "startTime" so layers of one hit land together and a sequence of events reads clearly.

Return ONLY valid JSON following this exact 4-layer example structure (use 3 to 6 layers):
{
  "name": "Rusty Gate Slam",
  "description": "Creaking iron hinge followed by a heavy metallic gate slam and stone dust.",
  "master": { "gain": 0.95, "drive": 0.24, "sub": 0.4, "reverbMix": 0.28, "reverbDecay": 1.1 },
  "layers": [
    {
      "name": "Rusty Hinge Creak", "engine": "friction", "material": "metal", "source": "pink_noise",
      "startTime": 0, "gain": 0.7, "pan": -0.15, "pitchStart": 260, "pitchEnd": 480, "pitchDecay": 0.55,
      "fmRatio": 1, "fmDepth": 0, "attack": 0.05, "hold": 0.2, "decay": 0.35, "sustain": 0, "release": 0.12,
      "filterType": "bandpass", "filterStartFreq": 950, "filterEndFreq": 2100, "filterDecay": 0.55, "filterQ": 7.5,
      "density": 8, "lfoRate": 9, "lfoDepth": 0.35
    },
    {
      "name": "Recorded Gate Slam", "engine": "texture", "texture": "gate-slam", "rate": 0.85, "reverse": false, "offset": 0,
      "material": "metal", "source": "white_noise",
      "startTime": 0.48, "gain": 0.95, "pan": 0, "pitchStart": 200, "pitchEnd": 200, "pitchDecay": 0.3,
      "fmRatio": 1, "fmDepth": 0, "attack": 0.001, "hold": 1.5, "decay": 0.3, "sustain": 0, "release": 0.1,
      "filterType": "lowpass", "filterStartFreq": 18000, "filterEndFreq": 18000, "filterDecay": 0.3, "filterQ": 0.7,
      "density": 8, "lfoRate": 0, "lfoDepth": 0
    },
    {
      "name": "Gate Slam Impact", "engine": "impact", "material": "metal", "source": "brown_noise",
      "startTime": 0.52, "gain": 0.9, "pan": 0, "pitchStart": 150, "pitchEnd": 35, "pitchDecay": 0.18,
      "fmRatio": 1, "fmDepth": 0, "attack": 0.002, "hold": 0.01, "decay": 0.3, "sustain": 0, "release": 0.18,
      "filterType": "lowpass", "filterStartFreq": 1800, "filterEndFreq": 250, "filterDecay": 0.25, "filterQ": 1.2,
      "density": 8, "lfoRate": 0, "lfoDepth": 0
    },
    {
      "name": "Iron Ring Overtones", "engine": "modal", "material": "metal", "source": "white_noise",
      "startTime": 0.52, "gain": 0.68, "pan": 0.15, "pitchStart": 540, "pitchEnd": 510, "pitchDecay": 0.4,
      "fmRatio": 2.76, "fmDepth": 0, "attack": 0.002, "hold": 0, "decay": 0.65, "sustain": 0, "release": 0.3,
      "filterType": "bandpass", "filterStartFreq": 2200, "filterEndFreq": 900, "filterDecay": 0.6, "filterQ": 1.8,
      "density": 8, "lfoRate": 0, "lfoDepth": 0
    }
  ]
}`;

export interface GenerateSfxOptions {
  apiKey: string;
  model: string;
  prompt: string;
  currentPatch?: SoundPatch | null;
  refineMode?: boolean;
  signal?: AbortSignal;
  onStatus?: (message: string) => void;
}

export interface GenerateSfxResult {
  patch: SoundPatch;
  model: string;
  elapsedMs: number;
}

interface ModelFailure {
  reason: string;
  /** True when no other model can succeed either (bad key), so the queue must stop. */
  fatal: boolean;
}

function describeFailure(err: unknown): ModelFailure {
  if (err instanceof ApiError) {
    if (err.status === 401 || err.status === 403 || /api[ _]key/i.test(err.message)) {
      return { reason: 'the API key was rejected', fatal: true };
    }
    if (err.status === 404) return { reason: 'not available for this key', fatal: false };
    if (err.status === 429) return { reason: 'rate limit reached', fatal: false };
    if (err.status >= 500) return { reason: 'overloaded', fatal: false };
    return { reason: `request failed (${err.status})`, fatal: false };
  }
  if (err instanceof SyntaxError) return { reason: 'returned invalid JSON', fatal: false };
  if (err instanceof DOMException || (err instanceof Error && err.name === 'AbortError')) {
    return { reason: 'timed out', fatal: false };
  }
  return { reason: err instanceof Error ? err.message : 'unknown error', fatal: false };
}

async function requestPatch(
  ai: GoogleGenAI,
  model: string,
  contents: string,
  signal?: AbortSignal
): Promise<SoundPatch> {
  const timeout = AbortSignal.timeout(MODEL_TIMEOUT_MS);
  const response = await ai.models.generateContent({
    model,
    contents,
    config: {
      systemInstruction: SYSTEM_INSTRUCTION,
      responseMimeType: 'application/json',
      temperature: 0.88,
      maxOutputTokens: 4096,
      thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      abortSignal: signal ? AbortSignal.any([signal, timeout]) : timeout,
    },
  });

  const rawText = (response.text ?? '')
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/```$/, '')
    .trim();
  if (!rawText) throw new Error('returned an empty response');

  const patch = sanitizePatch(JSON.parse(rawText) as RawPatch);
  if (patch.layers.length === 0) throw new Error('returned no sound layers');
  return patch;
}

export async function generateSoundPatch(options: GenerateSfxOptions): Promise<GenerateSfxResult> {
  const { apiKey, model, prompt, currentPatch, refineMode, signal, onStatus } = options;
  if (!apiKey.trim()) throw new Error('Add your Gemini API key under API / Model to generate sounds.');

  const ai = new GoogleGenAI({ apiKey: apiKey.trim() });
  const refining = refineMode && currentPatch ? currentPatch : null;
  // Keeping the seed while refining means only the requested change is heard.
  const seed = refining ? refining.seed : randomSeed();
  const angle = ACOUSTIC_ANGLES[Math.floor(Math.random() * ACOUSTIC_ANGLES.length)];

  const contents = refining
    ? `Refine this FoleyForge patch according to: "${prompt}". Keep everything the request does not affect.\nCurrent JSON:\n${JSON.stringify(refining)}`
    : `Create a realistic layered physical foley sound patch for: "${prompt}"\nUnique Seed: ${seed}\nAcoustic Direction: ${angle}\nAvoid simple beeps unless explicitly requested.`;

  const queue = Array.from(new Set([model.trim(), ...FALLBACK_MODELS].filter(Boolean)));
  const startedAt = performance.now();
  const failures: string[] = [];

  for (const candidate of queue) {
    const previous = failures[failures.length - 1];
    onStatus?.(previous ? `${previous}. Trying ${candidate}…` : `Designing layers with ${candidate}…`);
    try {
      const patch = await requestPatch(ai, candidate, contents, signal);
      return { patch: { ...patch, seed }, model: candidate, elapsedMs: performance.now() - startedAt };
    } catch (err) {
      signal?.throwIfAborted();
      console.warn(`[FoleyForge] ${candidate} failed:`, err);
      const { reason, fatal } = describeFailure(err);
      if (fatal) throw new Error(`Gemini: ${reason}. Check it under API / Model.`);
      failures.push(`${candidate} ${reason}`);
    }
  }

  throw new Error(`No Gemini model answered (${failures.join('; ')}). Try again in a moment.`);
}
