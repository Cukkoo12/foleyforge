import { type RawPatch, sanitizePatch } from '../schema/soundSchema.ts';

const RECIPES: RawPatch[] = [
  {
    name: 'Wooden Door Slam',
    description: 'Heavy oak impact thud, resonant wood panel body, metal latch rattle, and hallway air.',
    master: { gain: 0.95, drive: 0.22, sub: 0.45, reverbMix: 0.32, reverbDecay: 1.15 },
    layers: [
      {
        id: 'door-recording', name: 'Recorded Wood Hit', engine: 'texture', texture: 'wood-knock', startTime: 0, gain: 0.9, pan: 0,
        rate: 0.55, attack: 0.001, hold: 0.35, decay: 0.2, release: 0.1,
        filterType: 'lowpass', filterStartFreq: 18000, filterEndFreq: 18000,
      },
      {
        id: 'door-slam-thud', name: 'Oak Impact Body', engine: 'impact', material: 'wood', source: 'brown_noise',
        startTime: 0, gain: 0.92, pan: 0, pitchStart: 135, pitchEnd: 34, pitchDecay: 0.16, fmRatio: 1, fmDepth: 0,
        attack: 0.002, hold: 0.01, decay: 0.28, sustain: 0, release: 0.16,
        filterType: 'lowpass', filterStartFreq: 1600, filterEndFreq: 220, filterDecay: 0.25, filterQ: 1.1,
        density: 8, lfoRate: 0, lfoDepth: 0,
      },
      {
        id: 'door-wood-res', name: 'Door Frame Resonance', engine: 'modal', material: 'wood', source: 'pink_noise',
        startTime: 0.003, gain: 0.78, pan: -0.08, pitchStart: 165, pitchEnd: 145, pitchDecay: 0.2, fmRatio: 1, fmDepth: 0,
        attack: 0.002, hold: 0, decay: 0.34, sustain: 0, release: 0.18,
        filterType: 'bandpass', filterStartFreq: 900, filterEndFreq: 420, filterDecay: 0.3, filterQ: 1.6,
        density: 6, lfoRate: 0, lfoDepth: 0,
      },
      {
        id: 'door-latch', name: 'Metal Latch Rattle', engine: 'modal', material: 'metal', source: 'white_noise',
        startTime: 0.025, gain: 0.42, pan: 0.18, pitchStart: 920, pitchEnd: 880, pitchDecay: 0.15, fmRatio: 2.76, fmDepth: 0,
        attack: 0.002, hold: 0, decay: 0.18, sustain: 0, release: 0.1,
        filterType: 'highpass', filterStartFreq: 1200, filterEndFreq: 1600, filterDecay: 0.15, filterQ: 1.2,
        density: 6, lfoRate: 0, lfoDepth: 0,
      },
      {
        id: 'door-air', name: 'Hallway Air Pressure', engine: 'whoosh', material: 'hollow', source: 'brown_noise',
        startTime: 0.01, gain: 0.45, pan: 0, pitchStart: 180, pitchEnd: 80, pitchDecay: 0.3, fmRatio: 1, fmDepth: 0,
        attack: 0.01, hold: 0.03, decay: 0.42, sustain: 0, release: 0.35,
        filterType: 'lowpass', filterStartFreq: 850, filterEndFreq: 160, filterDecay: 0.5, filterQ: 1.0,
        density: 6, lfoRate: 0, lfoDepth: 0,
      },
    ],
  },
  {
    name: 'Glass Bottle Shatter',
    description: 'Sharp initial strike followed by cascading resonant glass shards and fine tinkles.',
    master: { gain: 0.95, drive: 0.12, reverbMix: 0.28, reverbDecay: 1.1 },
    layers: [
      {
        id: 'glass-recording', name: 'Recorded Glass Break', engine: 'texture', texture: 'glass-shatter', startTime: 0, gain: 0.95, pan: 0,
        rate: 1, attack: 0.001, hold: 1.3, decay: 0.4, release: 0.1,
        filterType: 'lowpass', filterStartFreq: 18000, filterEndFreq: 18000,
      },
      {
        id: 'glass-hit', name: 'Impact Crack', engine: 'impact', material: 'glass', source: 'white_noise',
        startTime: 0, gain: 0.65, pan: 0, pitchStart: 240, pitchEnd: 65, pitchDecay: 0.06, fmRatio: 1, fmDepth: 0,
        attack: 0.001, hold: 0, decay: 0.09, sustain: 0, release: 0.06,
        filterType: 'highpass', filterStartFreq: 450, filterEndFreq: 1200, filterDecay: 0.08, filterQ: 1.0,
        density: 6, lfoRate: 0, lfoDepth: 0,
      },
      {
        id: 'glass-ring', name: 'Bottle Resonance', engine: 'modal', material: 'glass', source: 'white_noise',
        startTime: 0, gain: 0.72, pan: -0.1, pitchStart: 1180, pitchEnd: 1140, pitchDecay: 0.2, fmRatio: 2.32, fmDepth: 0,
        attack: 0.001, hold: 0, decay: 0.25, sustain: 0, release: 0.18,
        filterType: 'highpass', filterStartFreq: 900, filterEndFreq: 1400, filterDecay: 0.2, filterQ: 1.2,
        density: 6, lfoRate: 0, lfoDepth: 0,
      },
      {
        id: 'glass-shards', name: 'Falling Shards', engine: 'granular', material: 'glass', source: 'white_noise',
        startTime: 0.03, gain: 0.88, pan: 0, pitchStart: 1950, pitchEnd: 2400, pitchDecay: 0.5, fmRatio: 1, fmDepth: 0,
        attack: 0.002, hold: 0.18, decay: 0.78, sustain: 0, release: 0.22,
        filterType: 'highpass', filterStartFreq: 1600, filterEndFreq: 2200, filterDecay: 0.7, filterQ: 1.0,
        density: 22, lfoRate: 0, lfoDepth: 0,
      },
      {
        id: 'glass-dust', name: 'Fine Glass Debris', engine: 'granular', material: 'stone', source: 'white_noise',
        startTime: 0.12, gain: 0.42, pan: 0.15, pitchStart: 3600, pitchEnd: 4200, pitchDecay: 0.5, fmRatio: 1, fmDepth: 0,
        attack: 0.002, hold: 0.2, decay: 0.75, sustain: 0, release: 0.18,
        filterType: 'bandpass', filterStartFreq: 5200, filterEndFreq: 3200, filterDecay: 0.6, filterQ: 2.0,
        density: 18, lfoRate: 0, lfoDepth: 0,
      },
    ],
  },
  {
    name: 'Medieval Sword Unsheath',
    description: 'Steel-on-scabbard friction scrape with shimmering metallic ring and air slice.',
    master: { gain: 0.92, drive: 0.16, reverbMix: 0.25, reverbDecay: 0.95 },
    layers: [
      {
        id: 'sword-scrape', name: 'Blade Friction Scrape', engine: 'friction', material: 'metal', source: 'white_noise',
        startTime: 0, gain: 0.78, pan: -0.1, pitchStart: 420, pitchEnd: 900, pitchDecay: 0.65, fmRatio: 1, fmDepth: 0,
        attack: 0.04, hold: 0.28, decay: 0.35, sustain: 0, release: 0.18,
        filterType: 'bandpass', filterStartFreq: 1850, filterEndFreq: 4900, filterDecay: 0.68, filterQ: 6.5,
        density: 10, lfoRate: 14, lfoDepth: 0.22,
      },
      {
        id: 'sword-ring', name: 'Steel Harmonic Ring', engine: 'modal', material: 'metal', source: 'white_noise',
        startTime: 0.12, gain: 0.62, pan: 0.12, pitchStart: 1240, pitchEnd: 1320, pitchDecay: 0.7, fmRatio: 2.76, fmDepth: 0,
        attack: 0.02, hold: 0.05, decay: 0.75, sustain: 0, release: 0.35,
        filterType: 'highpass', filterStartFreq: 1100, filterEndFreq: 1800, filterDecay: 0.7, filterQ: 1.4,
        density: 6, lfoRate: 0, lfoDepth: 0,
      },
      {
        id: 'sword-swing', name: 'Recorded Air Swing', engine: 'texture', texture: 'rope-swing', startTime: 0.3, gain: 0.6, pan: 0.15,
        rate: 1.5, attack: 0.001, hold: 0.2, decay: 0.1, release: 0.1,
        filterType: 'lowpass', filterStartFreq: 18000, filterEndFreq: 18000,
      },
      {
        id: 'sword-whoosh', name: 'Air Slice Tail', engine: 'whoosh', material: 'metal', source: 'pink_noise',
        startTime: 0.32, gain: 0.48, pan: 0.2, pitchStart: 800, pitchEnd: 2400, pitchDecay: 0.3, fmRatio: 1, fmDepth: 0,
        attack: 0.05, hold: 0.04, decay: 0.26, sustain: 0, release: 0.18,
        filterType: 'bandpass', filterStartFreq: 900, filterEndFreq: 3800, filterDecay: 0.3, filterQ: 1.8,
        density: 6, lfoRate: 0, lfoDepth: 0,
      },
    ],
  },
  {
    name: 'Gravel Footsteps',
    description: 'Crunching stone particles layered with heavy boot heel thuds.',
    master: { gain: 0.95, drive: 0.14, sub: 0.2, reverbMix: 0.12, reverbDecay: 0.45 },
    layers: [
      {
        id: 'step-recording-1', name: 'Recorded Gravel Step 1', engine: 'texture', texture: 'gravel-step', startTime: 0, gain: 0.95, pan: -0.1,
        rate: 1, attack: 0.001, hold: 0.4, decay: 0.1, release: 0.1,
        filterType: 'lowpass', filterStartFreq: 18000, filterEndFreq: 18000,
      },
      {
        id: 'step-thud-1', name: 'Boot Heel Thud', engine: 'impact', material: 'stone', source: 'brown_noise',
        startTime: 0.02, gain: 0.72, pan: -0.1, pitchStart: 110, pitchEnd: 42, pitchDecay: 0.08, fmRatio: 1, fmDepth: 0,
        attack: 0.002, hold: 0, decay: 0.12, sustain: 0, release: 0.06,
        filterType: 'lowpass', filterStartFreq: 700, filterEndFreq: 180, filterDecay: 0.1, filterQ: 1.0,
        density: 6, lfoRate: 0, lfoDepth: 0,
      },
      {
        id: 'step-crunch-1', name: 'Gravel Crunch 1', engine: 'granular', material: 'stone', source: 'white_noise',
        startTime: 0, gain: 0.85, pan: -0.12, pitchStart: 1400, pitchEnd: 900, pitchDecay: 0.25, fmRatio: 1, fmDepth: 0,
        attack: 0.002, hold: 0.05, decay: 0.26, sustain: 0, release: 0.08,
        filterType: 'bandpass', filterStartFreq: 2600, filterEndFreq: 1300, filterDecay: 0.25, filterQ: 1.6,
        density: 18, lfoRate: 0, lfoDepth: 0,
      },
      {
        id: 'step-recording-2', name: 'Recorded Gravel Step 2', engine: 'texture', texture: 'gravel-step', startTime: 0.47, gain: 0.9, pan: 0.12,
        rate: 0.92, attack: 0.001, hold: 0.45, decay: 0.1, release: 0.1,
        filterType: 'lowpass', filterStartFreq: 18000, filterEndFreq: 18000,
      },
      {
        id: 'step-thud-2', name: 'Second Step Thud', engine: 'impact', material: 'stone', source: 'brown_noise',
        startTime: 0.48, gain: 0.68, pan: 0.12, pitchStart: 102, pitchEnd: 38, pitchDecay: 0.08, fmRatio: 1, fmDepth: 0,
        attack: 0.002, hold: 0, decay: 0.12, sustain: 0, release: 0.06,
        filterType: 'lowpass', filterStartFreq: 680, filterEndFreq: 170, filterDecay: 0.1, filterQ: 1.0,
        density: 6, lfoRate: 0, lfoDepth: 0,
      },
      {
        id: 'step-crunch-2', name: 'Gravel Crunch 2', engine: 'granular', material: 'stone', source: 'white_noise',
        startTime: 0.46, gain: 0.82, pan: 0.14, pitchStart: 1550, pitchEnd: 950, pitchDecay: 0.28, fmRatio: 1, fmDepth: 0,
        attack: 0.002, hold: 0.05, decay: 0.28, sustain: 0, release: 0.08,
        filterType: 'bandpass', filterStartFreq: 2900, filterEndFreq: 1400, filterDecay: 0.25, filterQ: 1.6,
        density: 20, lfoRate: 0, lfoDepth: 0,
      },
    ],
  },
];

// Fixed seeds keep the examples identical on every visit.
export const STARTER_PRESETS = RECIPES.map((recipe, i) => sanitizePatch({ ...recipe, seed: 1000 + i }));
