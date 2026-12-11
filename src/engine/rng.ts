// Seeded RNG (mulberry32). State is a single uint32 kept in GameState.rng.
import type { Die, GameState, Roll } from './types';

export function nextFloat(state: { rng: number }): number {
  let t = (state.rng = (state.rng + 0x6d2b79f5) >>> 0);
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

export function randInt(state: { rng: number }, min: number, max: number): number {
  return min + Math.floor(nextFloat(state) * (max - min + 1));
}

export function shuffle<T>(state: { rng: number }, arr: T[]): T[] {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(nextFloat(state) * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export const DIE_RANGE: Record<Die, [number, number]> = {
  d6: [1, 6],
  d20: [1, 20],
  high: [8, 15],
  low: [0, 5],
};

export function roll(state: GameState, die: Die): Roll {
  const [a, b] = DIE_RANGE[die];
  return { die, value: randInt(state, a, b) };
}
