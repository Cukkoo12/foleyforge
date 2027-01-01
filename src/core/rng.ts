export type Rng = () => number;

/** Mulberry32: small, fast and identical in every JS runtime. */
export function createRng(seed: number): Rng {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Gives each layer its own stream, so editing one layer leaves the others' noise alone. */
export function deriveSeed(seed: number, index: number): number {
  return Math.imul((seed ^ 0x9e3779b9) >>> 0, 2654435761 + index * 2) >>> 0;
}

export const between = (rng: Rng, min: number, max: number): number => min + rng() * (max - min);

export const randomSeed = (): number => Math.floor(Math.random() * 0x1000000);
