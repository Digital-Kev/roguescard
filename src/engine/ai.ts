// Computer players. Answers any pending decision with a legal action.
import { printedValue } from './cards';
import { kingSlots, redirectOptions, warSlots } from './game';
import { powerOff } from './priority';
import { nextFloat } from './rng';
import { STYLES } from './styles';
import type { Action, Card, Difficulty, GameState, Pending, Player, Rank } from './types';

/** Local RNG for AI choices so AI "thinking" doesn't perturb game RNG ordering in odd ways. */
function rand(s: GameState): number {
  // Uses a derived state so the game's dice sequence is unaffected by AI randomness.
  const tmp = { rng: (s.rng ^ 0x9e3779b9 ^ (s.turn * 7919)) >>> 0 };
  aiSalt = (aiSalt + 1) >>> 0;
  tmp.rng = (tmp.rng + aiSalt * 2654435761) >>> 0;
  return nextFloat(tmp);
}
let aiSalt = 0;

function pick<T>(s: GameState, arr: T[]): T {
  return arr[Math.floor(rand(s) * arr.length)];
}

/** How good a card is to attack with. */
export function attackScore(c: Card): number {
  switch (c.rank) {
    case 'JESTER': return 17.5;
    case 'A': return 14.5;
    case '10': return 15; // auto-win, though points are small
    case 'K': return 14;
    case 'Q': return 12;
    case 'J': return 11.5;
    case '8': return 11.5;
    case '00': return 10.5;
    case '1': return 10.5;
    case '2': return 7;
    case '0': return 0;
    default: return printedValue(c.rank);
  }
}

/** How good a card is to keep face down. */
export function defenseScore(c: Card): number {
  switch (c.rank) {
    case '9': return 30;
    case '10': return 20;
    case 'JESTER': return 18;
    case '6': return 16;
    case '7': return 12;
    case '4': return 11;
    case '8': return 11.5;
    case 'A': return 13;
    // attack-only specials are weak on defense
    case 'K': return 9;
    case 'Q': return 8;
    case 'J': return 10.5; // a defending Jack forces a slap: a coin flip even against big cards
    case '00': return 0;
    case '0': return 0.5;
    default: return printedValue(c.rank) * 0.8;
  }
}

/** The same judgements for a real player: powers that are off count as plain numbers, and a personality leans on its favourites. */
const attackFor = (s: GameState, p: Player) => (c: Card) =>
  (powerOff(c.rank, s.settings.off) ? printedValue(c.rank) : attackScore(c)) + (p.style ? STYLES[p.style].attack[c.rank] ?? 0 : 0);
const defenseFor = (off: Rank[] | undefined, p: Player) => (c: Card) =>
  (powerOff(c.rank, off) ? printedValue(c.rank) * 0.8 : defenseScore(c)) + (p.style ? STYLES[p.style].defend[c.rank] ?? 0 : 0);

function bestFor(cards: Card[], score: (c: Card) => number, n: number, highest = true): Card[] {
  return cards
    .slice()
    .sort((a, b) => (highest ? score(b) - score(a) : score(a) - score(b)))
    .slice(0, n);
}

function chooseDefense(s: GameState, p: Player, n: number): string[] {
  if (p.difficulty === 'easy') {
    const shuffled = p.hand.slice().sort(() => rand(s) - 0.5);
    return shuffled.slice(0, n).map((c) => c.id);
  }
  // keep strong attack specials in hand, put defensive cards down
  const atk = attackFor(s, p);
  const def = defenseFor(s.settings.off, p);
  const keepScore = (c: Card) => def(c) - (p.difficulty === 'hard' ? 0.5 * atk(c) : 0.25 * atk(c));
  return bestFor(p.hand, keepScore, n).map((c) => c.id);
}

function leaderTarget(s: GameState, me: number): Player {
  const others = s.players.filter((p) => p.id !== me && p.row.some(Boolean));
  return others.reduce((a, b) => (b.score > a.score ? b : a), others[0]);
}

function randomSlot(s: GameState, p: Player, exclude: number[] = []): number {
  const slots = p.row.map((c, i) => (c && !exclude.includes(i) ? i : -1)).filter((i) => i >= 0);
  return pick(s, slots);
}

/** Who a personality goes after. */
function styledTarget(s: GameState, p: Player, others: Player[]): Player {
  const st = STYLES[p.style!];
  if (rand(s) >= st.focus) return pick(s, others);
  if (st.target === 'grudge') return others.find((o) => o.id === p.grudge) ?? pick(s, others);
  if (st.target === 'weakest') return others.reduce((a, b) => (b.score < a.score ? b : a), others[0]);
  return leaderTarget(s, p.id);
}

/** The zero to use for a guaranteed win, if that power is on. */
const comboZero = (s: GameState, p: Player) => (powerOff('0', s.settings.off) ? undefined : p.hand.find((c) => c.rank === '0'));

function chooseAttack(s: GameState, p: Player): Action {
  const d: Difficulty = p.difficulty;
  const others = s.players.filter((x) => x.id !== p.id && x.row.some(Boolean));
  let target: Player;
  if (p.style) target = styledTarget(s, p, others);
  else if (d === 'easy') target = pick(s, others);
  else if (d === 'hard') target = leaderTarget(s, p.id);
  else target = rand(s) < 0.5 ? leaderTarget(s, p.id) : pick(s, others);

  const nonZero = p.hand.filter((c) => c.rank !== '0');
  const zero = comboZero(s, p);
  const score = attackFor(s, p);
  let card: Card;
  let zeroId: string | undefined;
  if (d === 'easy' || nonZero.length === 0) {
    card = pick(s, p.hand);
  } else if (zero && (d === 'hard' || rand(s) < 0.6)) {
    // Zero to Hero: combo with the weakest card (guaranteed win)
    card = bestFor(nonZero, score, 1, false)[0];
    zeroId = zero.id;
  } else {
    const whim = p.style ? STYLES[p.style].whim : 0;
    const luck = new Map(whim ? nonZero.map((c) => [c.id, rand(s) * whim]) : []);
    card = bestFor(nonZero, (c) => score(c) + (luck.get(c.id) ?? 0), 1)[0];
  }
  let slot = randomSlot(s, target);
  if (card.rank === 'K' && !powerOff('K', s.settings.off)) {
    // prefer a middle slot so the swing has a neighbor
    const mids = [1, 2, 3].filter((i) => target.row[i]);
    if (mids.length) slot = pick(s, mids);
  }
  return { type: 'attack', playerId: p.id, cardId: card.id, zeroId, targetId: target.id, slot };
}

/** Decide an action for the pending decision (any player — human seats too, for autoplay/tests). */
export function decide(s: GameState, pend: Pending): Action | null {
  aiSalt = 0; // deterministic: AI choices depend only on state
  switch (pend.kind) {
    case 'over':
      return null;
    case 'setupPlace': {
      const p = s.players[pend.playerId];
      return { type: 'setupPlace', playerId: p.id, cardIds: chooseDefense(s, p, 5) };
    }
    case 'attack':
      return chooseAttack(s, s.players[pend.playerId]);
    case 'redirect': {
      const opts = redirectOptions(s);
      const b = s.battle!;
      const leader = leaderTarget(s, b.defenderId);
      const pref = opts.filter((o) => o.targetId === leader?.id);
      const o = pick(s, pref.length ? pref : opts);
      return { type: 'redirect', playerId: pend.playerId, targetId: o.targetId, slot: o.slot };
    }
    case 'redirectReplace': {
      const p = s.players[pend.playerId];
      const def = defenseFor(s.settings.off, p);
      const better = p.hand.filter((c) => def(c) > 16);
      return { type: 'redirectReplace', playerId: p.id, cardId: p.difficulty === 'hard' && better.length ? better[0].id : null };
    }
    case 'slap': {
      // Simulated reaction race (used for AI vs AI or autoplay).
      const b = pend.setup;
      const sp = (id: number) => ({ easy: 900, normal: 650, hard: 450 })[s.players[id].difficulty] * (0.7 + rand(s) * 0.6);
      const ta = sp(b.attackerId);
      const td = sp(b.defenderId);
      return { type: 'slapResult', winnerId: ta <= td ? b.attackerId : b.defenderId };
    }
    case 'kingSwing': {
      const slots = kingSlots(s);
      return { type: 'kingSwing', playerId: pend.playerId, slot: pick(s, slots) };
    }
    case 'war': {
      const p = s.players[pend.playerId];
      const slots = warSlots(s);
      const nonZero = p.hand.filter((c) => c.rank !== '0');
      const zero = comboZero(s, p);
      const score = attackFor(s, p);
      let card = p.difficulty === 'easy' || nonZero.length === 0 ? pick(s, p.hand) : bestFor(nonZero, score, 1)[0];
      let zeroId: string | undefined;
      if (zero && nonZero.length && p.difficulty !== 'easy') {
        card = bestFor(nonZero, score, 1, false)[0];
        zeroId = zero.id;
      }
      return { type: 'warPlay', playerId: p.id, cardId: card.id, zeroId, slot: pick(s, slots) };
    }
    case 'place': {
      const p = s.players[pend.playerId];
      return { type: 'place', playerId: p.id, cardIds: chooseDefense(s, p, pend.count) };
    }
    case 'discardDown': {
      const p = s.players[pend.playerId];
      // discard cards that are weakest at both jobs
      const atk = attackFor(s, p);
      const def = defenseFor(s.settings.off, p);
      const worth = (c: Card) => Math.max(atk(c), def(c));
      return { type: 'discardDown', playerId: p.id, cardIds: bestFor(p.hand, worth, pend.count, false).map((c) => c.id) };
    }
  }
}
