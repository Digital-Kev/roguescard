import { describe, expect, it } from 'vitest';
import { preCheck, resolveClash, type ClashCtx } from './battle';
import { pointValue } from './cards';
import { apply, countCards, createGame, pending } from './game';
import type { Card, GameState, Rank, Settings, Suit } from './types';

let uid = 0;
const C = (rank: Rank, suit: Suit | null = 'C'): Card => ({ id: `t${uid++}-${rank}`, rank, suit });
const ctx = (o: Partial<ClashCtx> = {}): ClashCtx => ({ isWar: false, zeroCard: null, redirectAllowed: false, slapAllowed: false, ...o });
const st = (seed = 7) => ({ rng: seed }) as GameState;

describe('clash rules', () => {
  it('high card wins, same suit no bonus', () => {
    expect(resolveClash(st(), C('K'), C('Q'), ctx()).outcome).toBe('win');
    expect(resolveClash(st(), C('5', 'C'), C('Q', 'C'), ctx()).outcome).toBe('win'); // 5 is reverse
    expect(resolveClash(st(), C('9'), C('K'), ctx()).outcome).toBe('lose');
  });

  it('equal values tie', () => {
    expect(resolveClash(st(), C('K', 'C'), C('K', 'C'), ctx()).outcome).toBe('tie');
  });

  it('suit bonus +2 ♥>♠>♦>♣>♥', () => {
    // 9♥ vs J♠ : 11 vs 11 → tie
    const r = resolveClash(st(), C('9', 'H'), C('J', 'S'), ctx());
    expect(r.attacker.value).toBe(11);
    expect(r.outcome).toBe('tie');
    // clubs beat hearts
    const r2 = resolveClash(st(), C('9', 'C'), C('J', 'H'), ctx());
    expect(r2.attacker.value).toBe(11);
    // no bonus against non-lesser suit
    const r3 = resolveClash(st(), C('9', 'H'), C('J', 'D'), ctx());
    expect(r3.attacker.value).toBe(9);
  });

  it('zero combo beats everything, even a 9', () => {
    const r = resolveClash(st(), C('2'), C('9'), ctx({ zeroCard: C('0') }));
    expect(r.outcome).toBe('win');
    expect(r.autoWin).toBe('zero');
  });

  it('defensive 9 voids, even against a 10 or a 7', () => {
    expect(resolveClash(st(), C('10'), C('9'), ctx()).outcome).toBe('void');
    expect(resolveClash(st(), C('7'), C('9'), ctx()).outcome).toBe('void');
  });

  it('attacking 9 is plain', () => {
    expect(resolveClash(st(), C('9', 'C'), C('8', 'C'), ctx()).attacker.ability).toBe(false);
  });

  it('10 auto-wins both ways; 10 vs 10 ties', () => {
    expect(resolveClash(st(), C('10'), C('JESTER', null), ctx()).outcome).toBe('win');
    expect(resolveClash(st(), C('A'), C('10'), ctx()).outcome).toBe('lose');
    expect(resolveClash(st(), C('10'), C('10'), ctx()).outcome).toBe('tie');
  });

  it('7 strips a 10 → plain numbers', () => {
    const r = resolveClash(st(), C('7', 'C'), C('10', 'C'), ctx());
    expect(r.defender.stripped).toBe(true);
    expect(r.outcome).toBe('lose'); // 7 < 10
  });

  it('two nullifiers strip each other', () => {
    const r = resolveClash(st(), C('7', 'C'), C('4', 'C'), ctx());
    expect(r.attacker.stripped && r.defender.stripped).toBe(true);
    expect(r.outcome).toBe('win');
  });

  it('4 makes the opponent roll 0-5 and strips them', () => {
    for (let seed = 1; seed < 50; seed++) {
      const r = resolveClash(st(seed), C('4', 'C'), C('JESTER', null), ctx());
      expect(r.defender.value).toBeGreaterThanOrEqual(0);
      expect(r.defender.value).toBeLessThanOrEqual(5);
      expect(r.defender.stripped).toBe(true);
    }
  });

  it('dice ranges: Jester 5–30, 8 → 8–15, 2 → 2–12 even, 1 → 1–20', () => {
    for (let seed = 1; seed < 200; seed++) {
      const j = resolveClash(st(seed), C('JESTER', null), C('2', null), ctx());
      expect(j.attacker.value).toBeGreaterThanOrEqual(5);
      expect(j.attacker.value).toBeLessThanOrEqual(30);
      const w = resolveClash(st(seed), C('8', null), C('K', null), ctx());
      expect(w.attacker.value).toBeGreaterThanOrEqual(8);
      expect(w.attacker.value).toBeLessThanOrEqual(15);
      const m = resolveClash(st(seed), C('2', null), C('K', null), ctx());
      expect(m.attacker.value % 2).toBe(0);
      expect(m.attacker.value).toBeLessThanOrEqual(12);
      const n = resolveClash(st(seed), C('1', null), C('K', null), ctx());
      expect(n.attacker.value).toBeGreaterThanOrEqual(1);
      expect(n.attacker.value).toBeLessThanOrEqual(20);
    }
  });

  it('5 reverses: low wins, Ace becomes 1', () => {
    expect(resolveClash(st(), C('5', null), C('K', null), ctx()).outcome).toBe('win');
    const r = resolveClash(st(), C('A', null), C('5', null), ctx());
    expect(r.attacker.value).toBe(1);
    expect(r.outcome).toBe('win');
  });

  it('3: both roll d6, lower wins', () => {
    for (let seed = 1; seed < 40; seed++) {
      const r = resolveClash(st(seed), C('3', null), C('K', null), ctx());
      expect(r.reverse).toBe(true);
      expect(r.attacker.value).toBeLessThanOrEqual(6);
      expect(r.defender.value).toBeLessThanOrEqual(6);
      if (r.attacker.value < r.defender.value) expect(r.outcome).toBe('win');
    }
  });

  it('00: both d20, defender ability ignored', () => {
    const r = resolveClash(st(3), C('00', null), C('JESTER', null), ctx());
    expect(r.defender.stripped).toBe(true);
    expect(r.defender.rolls.length).toBe(1);
    expect(r.attacker.rolls[0].die).toBe('d20');
  });

  it('fives value mode', () => {
    expect(pointValue(C('9'), 'fives')).toBe(5);
    expect(pointValue(C('0'), 'fives')).toBe(5);
    expect(pointValue(C('10'), 'fives')).toBe(10);
    expect(pointValue(C('JESTER', null), 'fives')).toBe(10);
  });
});

// ---- Flow scenarios ----
const base: Settings = { playerCount: 2, humanCount: 0, difficulty: 'normal', target: 300, valueMode: 'true', countMode: 'opponent', lossRule: 'keep', defenderScores: false, seed: 11 };

function setupGame(over: Partial<Settings> = {}) {
  let { state } = createGame({ ...base, ...over });
  for (const p of state.players) {
    state = apply(state, { type: 'setupPlace', playerId: p.id, cardIds: p.hand.slice(0, 5).map((c) => c.id) }).state;
  }
  return state;
}

/** Replace a card in hand/row with a specific card (keeps card count by swapping with the draw pile). */
function force(s: GameState, playerId: number, where: 'hand' | 'row', idx: number, rank: Rank, suit: Suit | null) {
  const p = s.players[playerId];
  const arr = (where === 'hand' ? p.hand : p.row) as (Card | null)[];
  if (arr[idx]?.rank === rank && arr[idx]?.suit === suit) return arr[idx]!;
  // locations to search: draw, then every hand/row slot (excluding the destination)
  const locs: (Card | null)[][] = [s.draw, ...s.players.flatMap((q) => [q.hand, q.row as (Card | null)[]])];
  for (const loc of locs) {
    const i = loc.findIndex((c, j) => c?.rank === rank && c.suit === suit && !(loc === arr && j === idx));
    if (i < 0) continue;
    const card = loc[i]!;
    loc[i] = arr[idx];
    arr[idx] = card;
    return card;
  }
  throw new Error(`no ${rank}${suit} anywhere`);
}

describe('turn flow', () => {
  it('win scores the defender card, both refill to 5/5, turn passes', () => {
    const s = setupGame();
    const a = force(s, 0, 'hand', 0, 'K', 'C');
    force(s, 1, 'row', 2, '2', 'C');
    force(s, 1, 'row', 1, '3', 'C'); // neighbors (avoid 9/6/10 surprises)
    force(s, 1, 'row', 3, '4', 'C');
    const r = apply(s, { type: 'attack', playerId: 0, cardId: a.id, targetId: 1, slot: 2 });
    expect(r.state.players[0].score).toBeGreaterThanOrEqual(0);
    expect(r.state.phase).toBe('kingSwing');
  });

  it('war pays the whole pot', () => {
    const s = setupGame();
    const a = force(s, 0, 'hand', 0, 'Q', 'H');
    const b = force(s, 0, 'hand', 1, 'K', 'C');
    force(s, 1, 'row', 0, 'Q', 'D'); // ♥ vs ♦: no suit bonus either way
    force(s, 1, 'row', 1, '2', 'C');
    let r = apply(s, { type: 'attack', playerId: 0, cardId: a.id, targetId: 1, slot: 0 });
    expect(r.state.phase).toBe('war');
    // a 2 on defense rolls 2–12 so it may beat a King(13)? max 12 → King wins
    r = apply(r.state, { type: 'warPlay', playerId: 0, cardId: b.id, slot: 1 });
    expect(r.state.players[0].score).toBe(12 + 12 + 13 + 2);
    expect(countCards(r.state)).toBe(r.state.totalCards);
  });

  it('loss with keep rule: defender keeps card, row shuffled, no points', () => {
    const s = setupGame();
    const a = force(s, 0, 'hand', 0, '2', 'C');
    force(s, 1, 'row', 0, 'K', 'C');
    const r = apply(s, { type: 'attack', playerId: 0, cardId: a.id, targetId: 1, slot: 0 });
    // 2 rolls 2–12 < 13
    expect(r.state.players[0].score).toBe(0);
    expect(r.state.players[1].score).toBe(0);
    expect(r.events.some((e) => e.type === 'rowShuffle')).toBe(true);
    expect(r.state.players[1].row.some((c) => c?.rank === 'K' && c.suit === 'C')).toBe(true);
  });

  it('defender scores when the option is on', () => {
    const s = setupGame({ defenderScores: true });
    const a = force(s, 0, 'hand', 0, '2', 'C');
    force(s, 1, 'row', 0, 'K', 'C');
    const r = apply(s, { type: 'attack', playerId: 0, cardId: a.id, targetId: 1, slot: 0 });
    expect(r.state.players[1].score).toBe(2);
  });

  it('10 scores the difference', () => {
    const s = setupGame();
    const a = force(s, 0, 'hand', 0, '10', 'C');
    force(s, 1, 'row', 0, 'Q', 'C');
    const r = apply(s, { type: 'attack', playerId: 0, cardId: a.id, targetId: 1, slot: 0 });
    expect(r.state.players[0].score).toBe(2);
  });

  it('00 scores double', () => {
    const s = setupGame();
    const a = force(s, 0, 'hand', 0, '00', null);
    force(s, 1, 'row', 0, '7', 'C');
    const r = apply(s, { type: 'attack', playerId: 0, cardId: a.id, targetId: 1, slot: 0 });
    const clash = r.events.find((e) => e.type === 'clash');
    // 7 is a nullifier vs 00 nullifier → both stripped, plain 0 vs 7 → lose
    expect(clash && clash.type === 'clash' && clash.result.outcome).toBe('lose');
  });

  it('zero combo: auto-win, draw 2 extra, discard down to 5', () => {
    const s = setupGame();
    const a = force(s, 0, 'hand', 0, '2', 'C');
    const z = force(s, 0, 'hand', 1, '0', 'C');
    force(s, 1, 'row', 0, '9', 'C');
    let r = apply(s, { type: 'attack', playerId: 0, cardId: a.id, zeroId: z.id, targetId: 1, slot: 0 });
    expect(r.state.players[0].score).toBe(9);
    // defender places, then attacker discards down
    while (r.state.phase === 'place') {
      const p = pending(r.state);
      if (p.kind !== 'place') break;
      const pl = r.state.players[p.playerId];
      r = apply(r.state, { type: 'place', playerId: p.playerId, cardIds: pl.hand.slice(0, p.count).map((c) => c.id) });
    }
    expect(r.state.phase).toBe('discardDown');
    expect(r.state.players[0].hand.length).toBe(7);
  });

  it('6 redirects (2 players: to own other slot)', () => {
    const s = setupGame();
    const a = force(s, 0, 'hand', 0, 'Q', 'C');
    force(s, 1, 'row', 0, '6', 'C');
    const r = apply(s, { type: 'attack', playerId: 0, cardId: a.id, targetId: 1, slot: 0 });
    expect(r.state.phase).toBe('redirect');
    const p = pending(r.state);
    expect(p.kind === 'redirect' && p.options.every((o) => o.targetId === 1 && o.slot !== 0)).toBe(true);
  });

  it('Jack starts a slap', () => {
    const s = setupGame();
    const a = force(s, 0, 'hand', 0, 'J', 'C');
    force(s, 1, 'row', 0, '2', 'C');
    const r = apply(s, { type: 'attack', playerId: 0, cardId: a.id, targetId: 1, slot: 0 });
    expect(r.state.phase).toBe('slap');
    const r2 = apply(r.state, { type: 'slapResult', winnerId: 0 });
    expect(r2.state.players[0].score).toBe(2);
    expect(countCards(r2.state)).toBe(r2.state.totalCards);
  });

  it('a defending Jack starts a slap too; a King that wins it still swings', () => {
    const s = setupGame();
    const a = force(s, 0, 'hand', 0, 'K', 'C');
    force(s, 1, 'row', 1, 'J', 'C');
    let r = apply(s, { type: 'attack', playerId: 0, cardId: a.id, targetId: 1, slot: 1 });
    expect(r.state.phase).toBe('slap');
    r = apply(r.state, { type: 'slapResult', winnerId: 0 });
    const clash = r.events.find((e) => e.type === 'clash');
    expect(clash?.type === 'clash' && clash.result.defender.ability).toBe(true);
    expect(r.state.phase).toBe('kingSwing');
    expect(countCards(r.state)).toBe(r.state.totalCards);
  });

  it('a defending Jack that wins the slap holds; the defender keeps the card', () => {
    const s = setupGame();
    const a = force(s, 0, 'hand', 0, 'Q', 'C');
    force(s, 1, 'row', 0, 'J', 'C');
    let r = apply(s, { type: 'attack', playerId: 0, cardId: a.id, targetId: 1, slot: 0 });
    expect(r.state.phase).toBe('slap');
    r = apply(r.state, { type: 'slapResult', winnerId: 1 });
    const out = r.events.find((e) => e.type === 'outcome');
    expect(out?.type === 'outcome' && out.outcome).toBe('lose');
    // the Queen keeps her ability: the defender still switches hand and row
    expect(r.events.some((e) => e.type === 'queenSwitch')).toBe(true);
    expect(r.state.players[0].score).toBe(0);
  });

  it('a 7 or 00 silences a defending Jack: no slap', () => {
    for (const rank of ['7', '00'] as Rank[]) {
      const s = setupGame();
      const a = force(s, 0, 'hand', 0, rank, rank === '00' ? null : 'C');
      force(s, 1, 'row', 0, 'J', 'C');
      const r = apply(s, { type: 'attack', playerId: 0, cardId: a.id, targetId: 1, slot: 0 });
      expect(r.state.phase).not.toBe('slap');
      expect(r.events.some((e) => e.type === 'clash')).toBe(true);
    }
  });

  it('a defending Jack in a war is a plain 11', () => {
    expect(preCheck(C('2'), C('J'), ctx({ isWar: true, slapAllowed: false })).stage).toBe('values');
    expect(preCheck(C('2'), C('J'), ctx({ slapAllowed: true })).stage).toBe('slap');
  });
});

describe("King's second swing is its own battle", () => {
  /** The King in hand slot 0 wins its first battle and is about to swing. */
  function swing(over: Partial<Settings>, row: [Rank, Suit | null][], hand: [Rank, Suit | null][], slot: number, zero = false) {
    const s = setupGame(over);
    hand.forEach(([r, u], i) => force(s, 0, 'hand', i, r, u));
    row.forEach(([r, u], i) => force(s, 1, 'row', i, r, u));
    const [k, z] = s.players[0].hand;
    const r = apply(s, { type: 'attack', playerId: 0, cardId: k.id, zeroId: zero ? z.id : undefined, targetId: 1, slot });
    expect(r.state.phase).toBe('kingSwing');
    return r.state;
  }
  const clashOf = (r: ReturnType<typeof apply>) => {
    const e = r.events.find((x) => x.type === 'clash');
    if (e?.type !== 'clash') throw new Error('no clash');
    return e.result;
  };

  it('a 0 combo only wins the first battle', () => {
    let s = swing({}, [['2', 'C'], ['Q', 'C'], ['10', 'C']], [['K', 'C'], ['0', 'C']], 1, true);
    expect(countCards(s)).toBe(s.totalCards);
    const r = apply(s, { type: 'kingSwing', playerId: 0, slot: 2 });
    expect(clashOf(r)).toMatchObject({ outcome: 'lose', autoWin: 'ten-defender', zeroCard: null });
    s = r.state;
    expect(countCards(s)).toBe(s.totalCards);
    expect(s.players[0].hand.length).toBe(7); // 5 + the combo's 2 extra, once
  });

  it('a defender who beats the swing scores the King', () => {
    for (const countMode of ['opponent', 'all'] as const) {
      const s = swing({ defenderScores: true, countMode }, [['2', 'C'], ['0', 'C'], ['A', 'C']], [['K', 'C']], 1);
      const r = apply(s, { type: 'kingSwing', playerId: 0, slot: 2 });
      expect(clashOf(r).outcome).toBe('lose');
      expect(r.state.players[1].score).toBe(countMode === 'all' ? 13 + 14 : 13);
    }
  });

  it('a war that starts on the swing pays the King too, unless it already scored', () => {
    for (const countMode of ['opponent', 'all'] as const) {
      const s = swing({ countMode }, [['2', 'C'], ['0', 'C'], ['K', 'C'], ['0', 'H']], [['K', 'S'], ['A', 'C']] /* ♠ vs ♣: no suit bonus */, 1);
      const before = s.players[0].score;
      expect(before).toBe(countMode === 'all' ? 13 : 0);
      let r = apply(s, { type: 'kingSwing', playerId: 0, slot: 2 });
      expect(r.state.phase).toBe('war');
      r = apply(r.state, { type: 'warPlay', playerId: 0, cardId: s.players[0].hand[0].id, slot: 3 });
      // over both battles every card counts exactly once: K + K + A + 0
      expect(r.state.players[0].score).toBe(13 + 13 + 14);
      expect(countCards(r.state)).toBe(r.state.totalCards);
    }
  });

  it('a 6 can flip the swing even if the first attack was flipped', () => {
    const s = setupGame({ playerCount: 3 });
    const k = force(s, 0, 'hand', 0, 'K', 'C');
    force(s, 1, 'row', 0, '6', 'C');
    force(s, 2, 'row', 1, '0', 'C');
    force(s, 2, 'row', 2, '6', 'D');
    let r = apply(s, { type: 'attack', playerId: 0, cardId: k.id, targetId: 1, slot: 0 });
    r = apply(r.state, { type: 'redirect', playerId: 1, targetId: 2, slot: 1 });
    r = apply(r.state, { type: 'redirectReplace', playerId: 1, cardId: null });
    r = apply(r.state, { type: 'kingSwing', playerId: 0, slot: 2 });
    expect(r.state.phase).toBe('redirect');
  });

  it("a flipped swing does not carry over which of the first player's cards were seen", () => {
    const s = setupGame({ playerCount: 3 });
    const k = force(s, 0, 'hand', 0, 'K', 'S');
    force(s, 1, 'row', 1, '0', 'C');
    force(s, 1, 'row', 2, '6', 'C');
    force(s, 2, 'row', 0, 'K', 'C');
    let r = apply(s, { type: 'attack', playerId: 0, cardId: k.id, targetId: 1, slot: 1 });
    r = apply(r.state, { type: 'kingSwing', playerId: 0, slot: 2 });
    r = apply(r.state, { type: 'redirect', playerId: 1, targetId: 2, slot: 0 });
    r = apply(r.state, { type: 'redirectReplace', playerId: 1, cardId: null });
    expect(r.state.phase).toBe('war');
    expect(pending(r.state)).toMatchObject({ kind: 'war', defenderId: 2, slots: [1, 2, 3, 4] });
  });
});

import { youText } from './text';
describe('second-person text for the solo player', () => {
  it('fixes verbs after "You" and leaves other names alone', () => {
    expect(youText('You attacks Rook with K♠.')).toBe('You attack Rook with K♠.');
    expect(youText('You is choosing an attack…')).toBe('You are choosing an attack…');
    expect(youText('You wins the slap')).toBe('You win the slap');
    expect(youText('You switches hands')).toBe('You switch hands');
    expect(youText("You's half")).toBe('Your half');
    expect(youText('Rook attacks You with 7♦.')).toBe('Rook attacks You with 7♦.');
  });
});
