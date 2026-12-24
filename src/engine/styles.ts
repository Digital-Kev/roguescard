// Personalities for computer players: small weights on top of the normal card judgement.
import type { BotStyle, Rank } from './types';

export interface StyleSpec {
  /** Added to a card's attack score. */
  attack: Partial<Record<Rank, number>>;
  /** Added to a card's defense score. */
  defend: Partial<Record<Rank, number>>;
  /** How often to go after the favourite target; otherwise anyone. */
  focus: number;
  target: 'leader' | 'grudge' | 'weakest';
  /** Random points added to every attack score: how unpredictable the choice is. */
  whim: number;
}

export const STYLES: Record<BotStyle, StyleSpec> = {
  // biggest card first, straight at the leader
  bold: { attack: { K: 2, A: 2, JESTER: 1 }, defend: { K: -2, A: -3 }, focus: 0.9, target: 'leader', whim: 0 },
  // tricks: swaps, strips powers and hides the nastiest surprises
  sneaky: { attack: { Q: 3, '7': 3, '4': 4, '5': 2, '3': 2 }, defend: { '6': 6, '4': 3, J: 3 }, focus: 0.6, target: 'leader', whim: 1 },
  // keeps the best cards at home and picks fights with whoever is behind
  careful: { attack: { '10': 1, JESTER: -1.5 }, defend: { '9': 4, '10': 4, JESTER: 4, A: 4 }, focus: 0.5, target: 'weakest', whim: 0 },
  // anything with dice
  wild: { attack: { JESTER: 3, '8': 4, '1': 5, '00': 5, '2': 5, '3': 3 }, defend: {}, focus: 0, target: 'leader', whim: 2 },
  // remembers who attacked last
  grudge: { attack: { J: 2, K: 1 }, defend: { J: 2 }, focus: 0.95, target: 'grudge', whim: 0.5 },
};
