// Builds sample hologram battles for the Card Guide and Theme Gallery.
import { resolveClash } from '../engine/battle';
import { pointValue, printedValue } from '../engine/cards';
import type { Card, GameEvent, GameState, Rank, Suit } from '../engine/types';

let n = 0;
const mk = (rank: Rank, suit: Suit | null): Card => ({ id: `demo-${n++}`, rank, suit: rank === 'JESTER' || rank === '00' ? null : suit });

/** Good demo opponents for each card so its ability shows clearly. */
const OPPONENT: Record<Rank, [Rank, Suit]> = {
  JESTER: ['K', 'S'], A: ['Q', 'D'], K: ['Q', 'D'], Q: ['8', 'C'], J: ['K', 'C'], '10': ['A', 'D'], '9': ['K', 'S'],
  '8': ['J', 'C'], '7': ['1', 'C'], '6': ['Q', 'S'], '5': ['K', 'C'], '4': ['JESTER', 'C'], '3': ['K', 'C'],
  '2': ['Q', 'S'], '1': ['Q', 'C'], '0': ['A', 'S'], '00': ['K', 'C'],
};

export function demoScript(rank: Rank, seed = Date.now() % 100000): GameEvent[] {
  const st = { rng: seed >>> 0 } as GameState;
  // defensive-only cards demo on defense
  const defensive = rank === '9' || rank === '6';
  const [orank, osuit] = OPPONENT[rank];
  const main = mk(rank === '0' ? '2' : rank, 'H');
  const other = mk(orank, osuit);
  const atk = defensive ? other : main;
  const def = defensive ? main : other;
  const zero = rank === '0' ? mk('0', 'H') : null;
  const ev: GameEvent[] = [];
  ev.push({ type: 'attack', attackerId: 0, defenderId: 1, slot: 0, card: atk, zeroCard: zero, isWar: false });
  ev.push({ type: 'reveal', playerId: 1, slot: 0, card: def });
  if (rank === '6') {
    ev.push({ type: 'redirect', fromId: 1, toId: 2, slot: 0 });
    const newDef = mk('4', 'C');
    ev.push({ type: 'reveal', playerId: 2, slot: 0, card: newDef });
    const r = resolveClash(st, atk, newDef, { isWar: false, zeroCard: null, redirectAllowed: false, slapAllowed: false });
    ev.push({ type: 'clash', attackerId: 0, defenderId: 2, result: r });
    ev.push({ type: 'outcome', outcome: r.outcome, attackerId: 0, defenderId: 2, war: false });
    return ev;
  }
  if (rank === 'J') {
    ev.push({ type: 'slapStart', setup: { attackerId: 0, defenderId: 1, pairs: [], triggerIndex: 0, hasTrigger: true } });
    ev.push({ type: 'slap', winnerId: 0, falseSlap: false });
    ev.push({ type: 'outcome', outcome: 'win', attackerId: 0, defenderId: 1, war: false });
    ev.push({ type: 'score', playerId: 0, points: printedValue(def.rank), total: 0, reason: '' });
    return ev;
  }
  const r = resolveClash(st, atk, def, { isWar: false, zeroCard: zero, redirectAllowed: false, slapAllowed: false });
  ev.push({ type: 'clash', attackerId: 0, defenderId: 1, result: r });
  ev.push({ type: 'outcome', outcome: r.outcome, attackerId: 0, defenderId: 1, war: false });
  if (r.outcome === 'tie') ev.push({ type: 'war', attackerId: 0, defenderId: 1, depth: 1 });
  if (r.outcome === 'win') {
    const pts = r.autoWin === 'ten-attacker' ? Math.abs(10 - printedValue(def.rank)) : rank === '00' ? 2 * pointValue(def, 'true') : pointValue(def, 'true');
    ev.push({ type: 'score', playerId: 0, points: pts, total: 0, reason: '' });
    if (rank === 'K') ev.push({ type: 'kingSwing', attackerId: 0, defenderId: 1 });
  }
  if (rank === 'Q') ev.push({ type: 'queenSwitch', playerId: 1 });
  return ev;
}

export const DEMO_NAMES = ['Attacker', 'Defender', 'New target'];
