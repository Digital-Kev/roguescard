// Games without any newer option must play out exactly as they always have: old saves, the tutorial's
// recorded lines and the daily deals all depend on it. If this fails, an engine change altered them.
import { describe, expect, it } from 'vitest';
import { decide } from './ai';
import { apply, createGame, pending } from './game';
import type { Settings } from './types';

function hash(h: number, text: string): number {
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return h >>> 0;
}

describe('golden games', () => {
  it('play out exactly as before', () => {
    let h = 2166136261;
    for (let i = 0; i < 220; i++) {
      const settings: Settings = {
        playerCount: 2 + (i % 11), humanCount: i % 3 ? 0 : 1, difficulty: (['easy', 'normal', 'hard'] as const)[i % 3],
        target: ([100, 200, 300, 'deck'] as const)[i % 4], valueMode: i % 5 ? 'true' : 'fives', countMode: i % 7 ? 'opponent' : 'all',
        lossRule: i % 2 ? 'keep' : 'discard', defenderScores: i % 6 === 0, seed: i * 7919 + 5,
      };
      let s = createGame(settings).state;
      while (s.phase !== 'over') s = apply(s, decide(s, pending(s))!).state;
      h = hash(h, JSON.stringify(s));
    }
    expect(h).toBe(3901465343);
  }, 60000);
});
