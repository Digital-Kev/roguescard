// House rules (powers switched off) and computer personalities.
import { describe, expect, it } from 'vitest';
import { decide } from './ai';
import { preCheck, resolveClash, type ClashCtx } from './battle';
import { ALL_RANKS, printedValue } from './cards';
import { apply, countCards, createGame, DEFAULT_SETTINGS, pending } from './game';
import { STYLES } from './styles';
import type { BotSpec, BotStyle, Card, Difficulty, GameState, Rank, Settings } from './types';

let uid = 0;
const C = (rank: Rank): Card => ({ id: `o${uid++}`, rank, suit: 'C' });
const styles = Object.keys(STYLES) as BotStyle[];

function play(settings: Settings, onStep?: (s: GameState) => void): GameState {
  let s = createGame(settings).state;
  for (let i = 0; s.phase !== 'over'; i++) {
    if (i > 20000) throw new Error('game did not end');
    s = apply(s, decide(s, pending(s))!).state;
    if (countCards(s) !== s.totalCards) throw new Error('card count changed');
    onStep?.(s);
  }
  return s;
}

describe('house rules', () => {
  it('turns every card into a plain number when its power is off', () => {
    for (const rank of ALL_RANKS) for (const other of ALL_RANKS) for (const swap of [false, true]) {
      const [a, d] = swap ? [C(other), C(rank)] : [C(rank), C(other)];
      const ctx: ClashCtx = { isWar: false, zeroCard: null, redirectAllowed: true, slapAllowed: true, off: [...ALL_RANKS] };
      expect(preCheck(a, d, ctx).stage).toBe('values');
      const r = resolveClash({ rng: 3 } as GameState, a, d, ctx);
      expect([r.attacker.value, r.defender.value]).toEqual([printedValue(a.rank), printedValue(d.rank)]);
      expect([r.attacker.rolls, r.defender.rolls, r.attacker.ability, r.defender.ability]).toEqual([[], [], false, false]);
    }
  });

  it('leaves the other powers alone', () => {
    const ctx: ClashCtx = { isWar: false, zeroCard: null, redirectAllowed: false, slapAllowed: false, off: ['9'] };
    expect(resolveClash({ rng: 3 } as GameState, C('K'), C('9'), ctx).outcome).toBe('win');
    expect(resolveClash({ rng: 3 } as GameState, C('10'), C('K'), ctx).autoWin).toBe('ten-attacker');
  });

  const ready = (off: Rank[], card: Rank) => {
    const s = createGame({ ...DEFAULT_SETTINGS, playerCount: 2, off }).state;
    s.phase = 'attack';
    s.players.forEach((p) => { p.row = p.hand.splice(0, 5); p.ready = true; });
    s.players[0].hand[0] = { id: 'x-atk', rank: card, suit: 'C' };
    s.players[0].hand[1] = { id: 'x-zero', rank: '0', suit: 'C' };
    s.players[1].row[1] = { id: 'x-def', rank: '2', suit: 'C' };
    return s;
  };

  it('gives a King one swing and a Queen no switch when they are off', () => {
    const hit = (off: Rank[], card: Rank) => apply(ready(off, card), { type: 'attack', playerId: 0, cardId: 'x-atk', targetId: 1, slot: 1 });
    expect(hit(['2'], 'K').state.phase).toBe('kingSwing');
    expect(hit(['2', 'K'], 'K').state.phase).not.toBe('kingSwing');
    expect(hit(['2'], 'Q').state.battle?.queenSwitch).toBe(1);
    expect(hit(['2', 'Q'], 'Q').state.battle?.queenSwitch).toBe(null);
  });

  it('refuses a Zero to Hero combo when it is off', () => {
    const combo = { type: 'attack', playerId: 0, cardId: 'x-atk', zeroId: 'x-zero', targetId: 1, slot: 1 } as const;
    expect(() => apply(ready([], '3'), combo)).not.toThrow();
    expect(() => apply(ready(['0'], '3'), combo)).toThrow(/switched off/);
  });

  it('plays 600 games with random powers off, every personality and head starts', () => {
    for (let i = 0; i < 600; i++) {
      const playerCount = 2 + (i % 11);
      const bots: BotSpec[] = Array.from({ length: playerCount }, (_, k) => ({ name: `B${k}`, style: styles[(i + k) % styles.length], difficulty: (['easy', 'normal', 'hard'] as const)[(i + k) % 3], headStart: k === 1 ? 20 : 0 }));
      const off = ALL_RANKS.filter((_, k) => (Math.imul(i + 1, 2654435761 + k * 40503) >>> 13) & 1);
      const s = play({ ...DEFAULT_SETTINGS, playerCount, humanCount: 0, target: ([50, 75, 100, 'deck'] as const)[i % 4], off, bots, seed: i * 101 + 3 }, (x) => {
        if (off.includes('6') && x.phase === 'redirect') throw new Error('6 flipped while off');
        if (off.includes('J') && x.phase === 'slap') throw new Error('Jack slapped while off');
        if (off.includes('K') && x.phase === 'kingSwing') throw new Error('King swung while off');
      });
      expect(s.winners.length).toBeGreaterThan(0);
    }
  }, 120000);
});

describe('personalities', () => {
  /** Wins of player 0 out of n two-player games, seats swapped halfway. */
  const wins = (a: BotSpec, b: BotSpec, n = 240) => {
    let w = 0;
    for (let i = 0; i < n; i++) {
      const s = play({ ...DEFAULT_SETTINGS, playerCount: 2, humanCount: 0, bots: i % 2 ? [b, a] : [a, b], seed: i * 977 + 11 });
      if (s.players[s.winners[0]].name === a.name) w++;
    }
    return w / n;
  };
  for (const style of styles) {
    it(`keeps a harder ${style} player stronger than an easy one`, () => {
      const at = (difficulty: Difficulty, name: string): BotSpec => ({ name, style, difficulty });
      const [hard, normal] = [wins(at('hard', 'h'), at('easy', 'e')), wins(at('normal', 'n'), at('easy', 'e'))];
      console.log(style, 'hard>easy', hard.toFixed(2), 'normal>easy', normal.toFixed(2));
      expect(hard).toBeGreaterThan(0.55);
      expect(normal).toBeGreaterThan(0.55);
    }, 60000);
  }
});
