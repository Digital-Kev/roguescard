// Game state machine: createGame, apply(action), pending().
import { buildDecks, cardName, decksFor, pointValue, printedValue } from './cards';
import { youText } from './text';
import { preCheck, resolveClash, type ClashCtx } from './battle';
import { nullify, powerOff } from './priority';
import { shuffle } from './rng';
import type {
  Action, BattleContext, Card, ClashResult, GameEvent, GameState, Pending, Player, Settings, SlapSetup,
} from './types';

export const HAND_SIZE = 5;
export const ROW_SIZE = 5;
const LOG_MAX = 80;

export class RuleError extends Error {}

type Ev = GameEvent[];

function fail(msg: string): never {
  throw new RuleError(msg);
}

export const DEFAULT_SETTINGS: Settings = {
  playerCount: 4,
  humanCount: 1,
  difficulty: 'normal',
  target: 100,
  valueMode: 'true',
  countMode: 'opponent',
  lossRule: 'keep',
  defenderScores: false,
  seed: 1,
};

const AI_NAMES = ['Rook', 'Vex', 'Mira', 'Juno', 'Kestrel', 'Bram', 'Sable', 'Pip', 'Onyx', 'Lark', 'Thorne', 'Wren'];

export function createGame(settings: Settings): { state: GameState; events: GameEvent[] } {
  const n = Math.max(2, Math.min(12, settings.playerCount));
  const humans = Math.max(0, Math.min(n, settings.humanCount));
  const s: GameState = {
    settings: { ...settings, playerCount: n, humanCount: humans },
    rng: settings.seed >>> 0,
    players: [],
    draw: [],
    discard: [],
    current: 0,
    phase: 'setup',
    battle: null,
    placeQueue: [],
    discardQueue: [],
    turn: 1,
    winners: [],
    endAfterTurn: false,
    totalCards: 0,
    log: [],
  };
  for (let i = 0; i < n; i++) {
    const isHuman = i < humans;
    const bot = isHuman ? undefined : settings.bots?.[i - humans];
    const p: Player = {
      id: i,
      name: isHuman ? settings.humanNames?.[i] || (humans > 1 ? `Player ${i + 1}` : 'You') : bot?.name ?? AI_NAMES[(i - humans) % AI_NAMES.length],
      isHuman,
      difficulty: bot?.difficulty ?? settings.difficulty,
      hand: [],
      row: [null, null, null, null, null],
      score: bot?.headStart ?? 0,
      ready: false,
    };
    if (bot) p.style = bot.style;
    s.players.push(p);
  }
  const events: Ev = [];
  s.draw = shuffle(s, buildDecks(decksFor(n)));
  if (settings.preset?.length) {
    // Move the preset cards to the top of the pile (the end of the array; pop deals from there).
    const top: Card[] = [];
    for (const id of settings.preset) {
      const i = s.draw.findIndex((c) => c.id === id);
      if (i < 0) fail(`Preset card ${id} is not in the deck.`);
      top.push(s.draw.splice(i, 1)[0]);
    }
    s.draw.push(...top.reverse());
  }
  s.totalCards = s.draw.length;
  events.push({ type: 'shuffle', count: s.draw.length });
  // Deal 10 to each, one at a time round-robin.
  for (let k = 0; k < HAND_SIZE + ROW_SIZE; k++) {
    for (const p of s.players) p.hand.push(s.draw.pop()!);
  }
  for (const p of s.players) events.push({ type: 'deal', playerId: p.id, cardIds: p.hand.map((c) => c.id) });
  log(s, events, `Dealt 10 cards to ${n} players (${decksFor(n)} deck${decksFor(n) > 1 ? 's' : ''}).`);
  return { state: s, events };
}

function log(s: GameState, ev: Ev, raw: string) {
  const text = youText(raw);
  s.log.push(text);
  if (s.log.length > LOG_MAX) s.log.splice(0, s.log.length - LOG_MAX);
  ev.push({ type: 'log', text });
}

// ---------------------------------------------------------------- pending

export function pending(s: GameState): Pending {
  const b = s.battle;
  switch (s.phase) {
    case 'over':
      return { kind: 'over' };
    case 'setup': {
      const p = s.players.find((x) => !x.ready)!;
      return { kind: 'setupPlace', playerId: p.id, count: 5 };
    }
    case 'attack':
      return { kind: 'attack', playerId: s.current };
    case 'redirect':
      return { kind: 'redirect', playerId: b!.defenderId, options: redirectOptions(s) };
    case 'redirectReplace':
      return { kind: 'redirectReplace', playerId: b!.redirectFrom!.playerId };
    case 'slap':
      return { kind: 'slap', playerId: b!.attackerId, setup: b!.slap! };
    case 'kingSwing':
      return { kind: 'kingSwing', playerId: b!.attackerId, slots: kingSlots(s) };
    case 'war':
      return { kind: 'war', playerId: b!.attackerId, defenderId: b!.defenderId, slots: warSlots(s) };
    case 'place': {
      const q = s.placeQueue[0];
      return { kind: 'place', playerId: q.playerId, slots: q.slots, count: Math.min(q.slots.length, s.players[q.playerId].hand.length) };
    }
    case 'discardDown': {
      const id = s.discardQueue[0];
      return { kind: 'discardDown', playerId: id, count: s.players[id].hand.length - HAND_SIZE };
    }
  }
}

export function redirectOptions(s: GameState): { targetId: number; slot: number }[] {
  const b = s.battle!;
  const out: { targetId: number; slot: number }[] = [];
  if (s.players.length > 2) {
    for (const p of s.players) {
      if (p.id === b.defenderId || p.id === b.attackerId) continue;
      p.row.forEach((c, i) => c && out.push({ targetId: p.id, slot: i }));
    }
  }
  if (out.length === 0) {
    const d = s.players[b.defenderId];
    d.row.forEach((c, i) => c && i !== b.slot && !b.revealed.includes(i) && out.push({ targetId: d.id, slot: i }));
  }
  return out;
}

export function kingSlots(s: GameState): number[] {
  const b = s.battle!;
  const row = s.players[b.defenderId].row;
  return [b.kingOrigin - 1, b.kingOrigin + 1].filter((i) => i >= 0 && i < ROW_SIZE && row[i] !== null);
}

export function warSlots(s: GameState): number[] {
  const b = s.battle!;
  const row = s.players[b.defenderId].row;
  const out: number[] = [];
  row.forEach((c, i) => c && !b.revealed.includes(i) && out.push(i));
  return out;
}

// ---------------------------------------------------------------- helpers

function takeFromHand(p: Player, id: string): Card {
  const i = p.hand.findIndex((c) => c.id === id);
  if (i < 0) fail(`Card ${id} not in ${p.name}'s hand`);
  return p.hand.splice(i, 1)[0];
}

function drawCards(s: GameState, ev: Ev, p: Player, n: number): Card[] {
  const got: Card[] = [];
  for (let i = 0; i < n; i++) {
    if (s.draw.length === 0) {
      if (s.settings.target === 'deck' || s.discard.length === 0) {
        if (s.settings.target === 'deck') s.endAfterTurn = true;
        break;
      }
      s.draw = shuffle(s, s.discard);
      s.discard = [];
      ev.push({ type: 'reshuffleDiscard', count: s.draw.length });
      log(s, ev, `Discard pile reshuffled into a new draw pile (${s.draw.length} cards).`);
    }
    const c = s.draw.pop()!;
    p.hand.push(c);
    got.push(c);
  }
  if (got.length) ev.push({ type: 'draw', playerId: p.id, cardIds: got.map((c) => c.id) });
  if (s.settings.target === 'deck' && s.draw.length === 0) s.endAfterTurn = true;
  return got;
}

function discardCards(s: GameState, ev: Ev, cards: Card[]) {
  if (!cards.length) return;
  s.discard.push(...cards);
  ev.push({ type: 'discard', cardIds: cards.map((c) => c.id) });
}

function shuffleRow(s: GameState, ev: Ev, p: Player) {
  shuffle(s, p.row);
  ev.push({ type: 'rowShuffle', playerId: p.id });
}

function addScore(s: GameState, ev: Ev, playerId: number, points: number, reason: string) {
  const p = s.players[playerId];
  p.score += points;
  ev.push({ type: 'score', playerId, points, total: p.score, reason });
  log(s, ev, `${p.name} scores ${points} (${reason}). Total ${p.score}.`);
}

/** Cards currently "in flight" (removed from hands during a battle). */
export function countCards(s: GameState): number {
  let n = s.draw.length + s.discard.length;
  for (const p of s.players) n += p.hand.length + p.row.filter(Boolean).length;
  if (s.battle) n += s.battle.pot.filter((e) => e.from === 'hand').length;
  return n;
}

// ---------------------------------------------------------------- apply

export function apply(state: GameState, action: Action): { state: GameState; events: GameEvent[] } {
  const s: GameState = structuredClone(state);
  const ev: Ev = [];
  switch (action.type) {
    case 'setupPlace': doSetup(s, ev, action.playerId, action.cardIds); break;
    case 'attack': doAttack(s, ev, action); break;
    case 'redirect': doRedirect(s, ev, action.playerId, action.targetId, action.slot); break;
    case 'redirectReplace': doRedirectReplace(s, ev, action.playerId, action.cardId); break;
    case 'slapResult': doSlapResult(s, ev, action.winnerId, !!action.falseSlap); break;
    case 'kingSwing': doKingSwing(s, ev, action.playerId, action.slot); break;
    case 'warPlay': doWarPlay(s, ev, action); break;
    case 'place': doPlace(s, ev, action.playerId, action.cardIds); break;
    case 'discardDown': doDiscardDown(s, ev, action.playerId, action.cardIds); break;
  }
  return { state: s, events: ev };
}

function expectPhase(s: GameState, ...phases: GameState['phase'][]) {
  if (!phases.includes(s.phase)) fail(`Not allowed in phase ${s.phase}`);
}

function doSetup(s: GameState, ev: Ev, playerId: number, ids: string[]) {
  expectPhase(s, 'setup');
  const p = s.players[playerId];
  if (!p || p.ready) fail('Player already placed');
  if (new Set(ids).size !== ROW_SIZE) fail('Choose exactly 5 cards');
  const cards = ids.map((id) => takeFromHand(p, id));
  cards.forEach((c, i) => (p.row[i] = c));
  p.ready = true;
  ev.push({ type: 'placeFaceDown', playerId, cardIds: ids, slots: [0, 1, 2, 3, 4] });
  if (s.players.every((x) => x.ready)) {
    s.phase = 'attack';
    s.current = 0;
    ev.push({ type: 'turnStart', playerId: 0 });
    log(s, ev, `${s.players[0].name} attacks first.`);
  }
}

function newBattle(s: GameState, attackerId: number, defenderId: number, slot: number, card: Card, zero: Card | null): BattleContext {
  return {
    attackerId, defenderId, slot, attackCard: card, zeroCard: zero, pot: [], revealed: [], isWar: false,
    king: card.rank === 'K' && !powerOff('K', s.settings.off) ? 'available' : 'none', kingOrigin: slot, redirectUsed: false, queenSwitch: null,
    slap: null, redirectFrom: null, extraDraw: 0,
  };
}

function doAttack(s: GameState, ev: Ev, a: Extract<Action, { type: 'attack' }>) {
  expectPhase(s, 'attack');
  if (a.playerId !== s.current) fail('Not your turn');
  const p = s.players[a.playerId];
  const target = s.players[a.targetId];
  if (!target || target.id === p.id) fail('Pick another player');
  if (!target.row[a.slot]) fail('Empty slot');
  if (a.zeroId && a.zeroId === a.cardId) fail('Zero combo needs two different cards');
  if (a.zeroId && powerOff('0', s.settings.off)) fail('Zero to Hero is switched off in this game');
  const card = takeFromHand(p, a.cardId);
  let zero: Card | null = null;
  if (a.zeroId) {
    zero = takeFromHand(p, a.zeroId);
    if (zero.rank !== '0') fail('Combo card must be a 0');
  }
  const b = newBattle(s, p.id, target.id, a.slot, card, zero);
  if (target.style) target.grudge = p.id;
  b.pot.push({ card, owner: p.id, from: 'hand' });
  if (zero) b.pot.push({ card: zero, owner: p.id, from: 'hand' });
  s.battle = b;
  ev.push({ type: 'attack', attackerId: p.id, defenderId: target.id, slot: a.slot, card, zeroCard: zero, isWar: false });
  log(s, ev, `${p.name} attacks ${target.name} with ${cardName(card)}${zero ? ' + Zero to Hero' : ''}.`);
  engage(s, ev);
}

/** Reveal the current defender slot and resolve (or pause for input). */
function engage(s: GameState, ev: Ev) {
  const b = s.battle!;
  const def = s.players[b.defenderId];
  const d = def.row[b.slot]!;
  ev.push({ type: 'reveal', playerId: def.id, slot: b.slot, card: d });
  const ctx: ClashCtx = {
    isWar: b.isWar,
    zeroCard: b.zeroCard,
    redirectAllowed: !b.isWar && !b.redirectUsed,
    slapAllowed: !b.isWar && s.draw.length >= 2, // the King's second swing is a full battle, so a Jack there slaps too
    off: s.settings.off,
  };
  const pre = preCheck(b.attackCard, d, ctx);
  if (pre.stage === 'redirect' && redirectOptions(s).length > 0) {
    s.phase = 'redirect';
    log(s, ev, `${def.name} reveals a 6 — Flip! Choose a new target.`);
    return;
  }
  if (pre.stage === 'slap') {
    s.phase = 'slap';
    b.slap = setupSlap(s, b.attackerId, b.defenderId);
    ev.push({ type: 'slapStart', setup: b.slap });
    log(s, ev, 'Jack — SLAP! Watch for a J, Jester or 8.');
    return;
  }
  const res = resolveClash(s, b.attackCard, d, ctx, pre.stage === 'redirect' ? { ...pre, stage: 'values' } : pre);
  ev.push({ type: 'clash', attackerId: b.attackerId, defenderId: b.defenderId, result: res });
  finishClash(s, ev, res);
}

function setupSlap(s: GameState, attackerId: number, defenderId: number): SlapSetup {
  const half = Math.floor(s.draw.length / 2);
  const pairs: { a: Card; d: Card }[] = [];
  for (let i = 0; i < half; i++) pairs.push({ a: s.draw[s.draw.length - 1 - i], d: s.draw[s.draw.length - 1 - half - i] });
  const isTrig = (c: Card) => c.rank === 'J' || c.rank === 'JESTER' || c.rank === '8';
  let idx = pairs.findIndex((p) => isTrig(p.a) || isTrig(p.d));
  const hasTrigger = idx >= 0;
  if (!hasTrigger) idx = pairs.length - 1;
  return { attackerId, defenderId, pairs: pairs.slice(0, idx + 1), triggerIndex: idx, hasTrigger };
}

function doSlapResult(s: GameState, ev: Ev, winnerId: number, falseSlap: boolean) {
  expectPhase(s, 'slap');
  const b = s.battle!;
  if (winnerId !== b.attackerId && winnerId !== b.defenderId) fail('Slap winner must be a battler');
  ev.push({ type: 'slap', winnerId, falseSlap });
  log(s, ev, `${s.players[winnerId].name} wins the slap${falseSlap ? ' (false slap by the other player)' : ''}!`);
  b.slap = null;
  shuffle(s, s.draw);
  ev.push({ type: 'shuffle', count: s.draw.length });
  const d = s.players[b.defenderId].row[b.slot]!;
  // the Jack may be on either side; the other card keeps its own ability state (Queen switch, King swing)
  const ab = nullify(b.attackCard, d, b.isWar, s.settings.off);
  const mk = (card: Card, ability: boolean, stripped: boolean) => ({ card, base: printedValue(card.rank), value: printedValue(card.rank), rolls: [], ability, stripped, suitBonus: 0 });
  const res: ClashResult = {
    attacker: mk(b.attackCard, ab.aActive, ab.aStripped),
    defender: mk(d, ab.dActive, ab.dStripped),
    reverse: false,
    outcome: winnerId === b.attackerId ? 'win' : 'lose',
    reason: 'Slap',
    autoWin: null,
    zeroCard: null,
  };
  s.phase = 'attack'; // temporary; finishClash sets the real next phase
  ev.push({ type: 'clash', attackerId: b.attackerId, defenderId: b.defenderId, result: res });
  finishClash(s, ev, res);
}

function doRedirect(s: GameState, ev: Ev, playerId: number, targetId: number, slot: number) {
  expectPhase(s, 'redirect');
  const b = s.battle!;
  if (playerId !== b.defenderId) fail('Only the defender redirects');
  if (!redirectOptions(s).some((o) => o.targetId === targetId && o.slot === slot)) fail('Invalid redirect target');
  b.redirectFrom = { playerId: b.defenderId, slot: b.slot };
  b.redirectUsed = true;
  ev.push({ type: 'redirect', fromId: b.defenderId, toId: targetId, slot });
  log(s, ev, `${s.players[playerId].name} flips the attack to ${s.players[targetId].name}.`);
  const orig = s.players[playerId];
  drawCards(s, ev, orig, 1);
  if (targetId !== playerId) b.revealed = []; // slot numbers from the first defender's row
  b.defenderId = targetId;
  b.slot = slot;
  b.kingOrigin = slot;
  s.phase = 'redirectReplace';
}

function doRedirectReplace(s: GameState, ev: Ev, playerId: number, cardId: string | null) {
  expectPhase(s, 'redirectReplace');
  const b = s.battle!;
  const rf = b.redirectFrom!;
  if (playerId !== rf.playerId) fail('Not your choice');
  const p = s.players[playerId];
  if (cardId) {
    const c = takeFromHand(p, cardId);
    const six = p.row[rf.slot]!;
    p.row[rf.slot] = c;
    p.hand.push(six);
    ev.push({ type: 'returnToRow', playerId, slot: rf.slot, cardId: c.id });
  }
  // The 6 was seen by everyone: shuffle that row. (Not if the redirect points back into this same row.)
  if (b.defenderId !== playerId) shuffleRow(s, ev, p);
  s.phase = 'attack';
  engage(s, ev);
}

function doKingSwing(s: GameState, ev: Ev, playerId: number, slot: number) {
  expectPhase(s, 'kingSwing');
  const b = s.battle!;
  if (playerId !== b.attackerId) fail('Not your swing');
  if (!kingSlots(s).includes(slot)) fail('Invalid swing target');
  b.king = 'done';
  b.slot = slot;
  ev.push({ type: 'kingSwing', attackerId: b.attackerId, defenderId: b.defenderId });
  log(s, ev, `${s.players[playerId].name} swings the King again!`);
  s.phase = 'attack';
  engage(s, ev);
}

function doWarPlay(s: GameState, ev: Ev, a: Extract<Action, { type: 'warPlay' }>) {
  expectPhase(s, 'war');
  const b = s.battle!;
  if (a.playerId !== b.attackerId) fail('Not your war');
  if (!warSlots(s).includes(a.slot)) fail('Invalid war target');
  if (a.zeroId && a.zeroId === a.cardId) fail('Zero combo needs two different cards');
  if (a.zeroId && powerOff('0', s.settings.off)) fail('Zero to Hero is switched off in this game');
  const p = s.players[a.playerId];
  const card = takeFromHand(p, a.cardId);
  let zero: Card | null = null;
  if (a.zeroId) {
    zero = takeFromHand(p, a.zeroId);
    if (zero.rank !== '0') fail('Combo card must be a 0');
  }
  b.attackCard = card;
  b.zeroCard = zero;
  b.slot = a.slot;
  b.pot.push({ card, owner: p.id, from: 'hand' });
  if (zero) b.pot.push({ card: zero, owner: p.id, from: 'hand' });
  ev.push({ type: 'attack', attackerId: p.id, defenderId: b.defenderId, slot: a.slot, card, zeroCard: zero, isWar: true });
  s.phase = 'attack';
  engage(s, ev);
}

// ---------------------------------------------------------------- resolution

function finishClash(s: GameState, ev: Ev, res: ClashResult) {
  const b = s.battle!;
  const def = s.players[b.defenderId];
  const d = def.row[b.slot]!;
  b.pot.push({ card: d, owner: def.id, from: 'row', slot: b.slot });
  if (!b.revealed.includes(b.slot)) b.revealed.push(b.slot);
  const vm = s.settings.valueMode;
  const atk = s.players[b.attackerId];
  // Queen: switch after the battle (not in a war, not if stripped/void-tie)
  if (b.attackCard.rank === 'Q' && res.attacker.ability && !b.isWar && res.outcome !== 'tie') b.queenSwitch = def.id;

  if (res.outcome === 'tie') {
    b.isWar = true;
    if (b.king === 'available') b.king = 'done';
    const depth = b.pot.filter((e) => e.from === 'row').length;
    ev.push({ type: 'outcome', outcome: 'tie', attackerId: atk.id, defenderId: def.id, war: true });
    ev.push({ type: 'war', attackerId: atk.id, defenderId: def.id, depth });
    log(s, ev, `Tie! WAR #${depth}.`);
    if (warSlots(s).length === 0 || atk.hand.length === 0) {
      ev.push({ type: 'outcome', outcome: 'lose', attackerId: atk.id, defenderId: def.id, war: true, fullDefense: true });
      log(s, ev, `${def.name} defended fully — every card in the war is discarded.`);
      clearPot(s, ev, 'discardAll');
      endBattle(s, ev);
      return;
    }
    s.phase = 'war';
    return;
  }

  if (res.outcome === 'win') {
    let points: number;
    let why: string;
    if (b.isWar) {
      points = b.pot.filter((e) => !e.scored).reduce((t, e) => t + pointValue(e.card, vm), 0);
      why = `won the war (${b.pot.filter((e) => !e.scored).length} cards)`;
    } else if (res.autoWin === 'ten-attacker') {
      points = Math.abs(10 - printedValue(d.rank));
      why = 'Ten Wins difference';
    } else if (b.attackCard.rank === '00' && res.attacker.ability) {
      points = 2 * pointValue(d, vm);
      why = 'Double-O Heaven ×2';
    } else {
      points = pointValue(d, vm);
      why = `captured ${cardName(d)}`;
      if (s.settings.countMode === 'all' && b.king !== 'done') {
        for (const e of b.pot) if (e.from === 'hand' && !e.scored) points += pointValue(e.card, vm);
        why += ' + own card';
      }
    }
    if (res.autoWin === 'zero') b.extraDraw += 2;
    ev.push({ type: 'outcome', outcome: 'win', attackerId: atk.id, defenderId: def.id, war: b.isWar });
    addScore(s, ev, atk.id, points, why);
    // King swing?
    if (b.king === 'available' && !b.isWar) {
      // The swing is its own battle: only the King stays in flight. The beaten card and a 0 combo are spent.
      def.row[b.slot] = null;
      discardCards(s, ev, b.zeroCard ? [d, b.zeroCard] : [d]);
      b.pot = b.pot.filter((e) => e.card.id === b.attackCard.id);
      b.zeroCard = null;
      b.redirectUsed = false;
      // "All cards" already paid the attacker for the King
      if (s.settings.countMode === 'all') for (const e of b.pot) e.scored = true;
      if (kingSlots(s).length > 0 && !reachedTarget(s)) {
        s.phase = 'kingSwing';
        return;
      }
      b.king = 'done';
    }
    clearPot(s, ev, 'discardAll');
    endBattle(s, ev);
    return;
  }

  if (res.outcome === 'void') {
    ev.push({ type: 'outcome', outcome: 'void', attackerId: atk.id, defenderId: def.id, war: b.isWar });
    log(s, ev, `${def.name}'s Nine Lives — nobody scores.`);
    clearPot(s, ev, 'nine');
    endBattle(s, ev);
    return;
  }

  // lose
  ev.push({ type: 'outcome', outcome: 'lose', attackerId: atk.id, defenderId: def.id, war: b.isWar });
  if (s.settings.defenderScores) {
    let points: number;
    if (b.isWar) points = b.pot.reduce((t, e) => t + pointValue(e.card, vm), 0);
    else if (res.autoWin === 'ten-defender') points = Math.abs(10 - printedValue(b.attackCard.rank));
    else {
      points = b.pot.filter((e) => e.from === 'hand').reduce((t, e) => t + pointValue(e.card, vm), 0);
      if (s.settings.countMode === 'all') points += pointValue(d, vm);
    }
    addScore(s, ev, def.id, points, 'defended');
  } else {
    log(s, ev, `${atk.name} loses the battle.`);
  }
  clearPot(s, ev, 'lose');
  endBattle(s, ev);
}

/** Moves pot cards to their final places. */
function clearPot(s: GameState, ev: Ev, mode: 'discardAll' | 'lose' | 'nine') {
  const b = s.battle!;
  const def = s.players[b.defenderId];
  const toDiscard: Card[] = [];
  let shuffleDef = false;
  for (const e of b.pot) {
    if (e.from === 'hand') {
      toDiscard.push(e.card);
      continue;
    }
    // row card
    const keep =
      (mode === 'lose' && s.settings.lossRule === 'keep') ||
      (mode === 'nine' && (e.card.rank === '9' || s.settings.lossRule === 'keep'));
    if (keep) {
      shuffleDef = true;
    } else {
      s.players[e.owner].row[e.slot!] = null;
      toDiscard.push(e.card);
    }
  }
  b.pot = [];
  discardCards(s, ev, toDiscard);
  if (shuffleDef) shuffleRow(s, ev, def);
}

function reachedTarget(s: GameState): boolean {
  const t = s.settings.target;
  return t !== 'deck' && s.players.some((p) => p.score >= t);
}

function endBattle(s: GameState, ev: Ev) {
  const b = s.battle!;
  const atk = s.players[b.attackerId];
  // Refill attacker hand (+ Zero to Hero extra draw)
  const need = Math.max(0, HAND_SIZE - atk.hand.length) + b.extraDraw;
  drawCards(s, ev, atk, need);
  // Refill empty slots: draw then queue a placement choice
  s.placeQueue = [];
  for (const p of s.players) {
    const empty = p.row.map((c, i) => (c ? -1 : i)).filter((i) => i >= 0);
    if (empty.length === 0) continue;
    drawCards(s, ev, p, empty.length);
    if (p.hand.length > 0) s.placeQueue.push({ playerId: p.id, slots: empty });
  }
  continueAfterRefill(s, ev);
}

function continueAfterRefill(s: GameState, ev: Ev) {
  if (s.placeQueue.length) {
    s.phase = 'place';
    return;
  }
  s.discardQueue = s.players.filter((p) => p.hand.length > HAND_SIZE).map((p) => p.id);
  continueAfterDiscards(s, ev);
}

function continueAfterDiscards(s: GameState, ev: Ev) {
  if (s.discardQueue.length) {
    s.phase = 'discardDown';
    return;
  }
  const b = s.battle;
  if (b && b.queenSwitch !== null) {
    const p = s.players[b.queenSwitch];
    const rowCards = p.row.filter((c): c is Card => !!c);
    const handCards = shuffle(s, p.hand.slice());
    p.row = [0, 1, 2, 3, 4].map((i) => handCards[i] ?? null);
    p.hand = [...rowCards, ...handCards.slice(ROW_SIZE)];
    b.queenSwitch = null;
    ev.push({ type: 'queenSwitch', playerId: p.id });
    log(s, ev, `Queen's Switch: ${p.name} swaps hand and face-down row.`);
  }
  nextTurn(s, ev);
}

function doPlace(s: GameState, ev: Ev, playerId: number, ids: string[]) {
  expectPhase(s, 'place');
  const q = s.placeQueue[0];
  if (q.playerId !== playerId) fail('Not your placement');
  const p = s.players[playerId];
  const count = Math.min(q.slots.length, p.hand.length);
  if (new Set(ids).size !== count || ids.length !== count) fail(`Place exactly ${count} card(s)`);
  const cards = ids.map((id) => takeFromHand(p, id));
  const slots = q.slots.slice(0, count);
  cards.forEach((c, i) => (p.row[slots[i]] = c));
  ev.push({ type: 'placeFaceDown', playerId, cardIds: ids, slots });
  s.placeQueue.shift();
  continueAfterRefill(s, ev);
}

function doDiscardDown(s: GameState, ev: Ev, playerId: number, ids: string[]) {
  expectPhase(s, 'discardDown');
  if (s.discardQueue[0] !== playerId) fail('Not your discard');
  const p = s.players[playerId];
  const count = p.hand.length - HAND_SIZE;
  if (new Set(ids).size !== count || ids.length !== count) fail(`Discard exactly ${count} card(s)`);
  const cards = ids.map((id) => takeFromHand(p, id));
  discardCards(s, ev, cards);
  s.discardQueue.shift();
  continueAfterDiscards(s, ev);
}

function nextTurn(s: GameState, ev: Ev) {
  s.battle = null;
  const t = s.settings.target;
  if (reachedTarget(s) || s.endAfterTurn || (t === 'deck' && s.draw.length === 0)) {
    const best = Math.max(...s.players.map((p) => p.score));
    const winners = t !== 'deck' && reachedTarget(s) ? s.players.filter((p) => p.score >= (t as number)) : s.players.filter((p) => p.score === best);
    const top = Math.max(...winners.map((p) => p.score));
    s.winners = winners.filter((p) => p.score === top).map((p) => p.id);
    s.phase = 'over';
    ev.push({ type: 'gameOver', winners: s.winners });
    log(s, ev, `Game over — ${s.winners.map((i) => s.players[i].name).join(' & ')} win${s.winners.length > 1 ? '' : 's'}!`);
    return;
  }
  s.current = (s.current + 1) % s.players.length;
  s.turn++;
  s.phase = 'attack';
  // A player with nothing to attack with (rare, deck mode) — game ends.
  const hasTarget = s.players.some((p) => p.id !== s.current && p.row.some(Boolean));
  if (s.players[s.current].hand.length === 0 || !hasTarget) {
    s.endAfterTurn = true;
    nextTurn(s, ev);
    return;
  }
  ev.push({ type: 'turnStart', playerId: s.current });
}
