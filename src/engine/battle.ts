// Resolves a single clash between an attacking card and a defending card.
import { printedValue, SUIT_BEATS, SUIT_BONUS } from './cards';
import { nullify, powerOff, PRIORITY, type AbilityState, type Stage } from './priority';
import { roll } from './rng';
import type { Card, Rank, ClashResult, ClashSide, GameState, Roll } from './types';

export interface PreCheck {
  stage: Stage;
  abilities: AbilityState;
  /** For tenWins: which side's 10 decides. 'both' = tie. */
  ten?: 'attacker' | 'defender' | 'both';
}

export interface ClashCtx {
  isWar: boolean;
  zeroCard: Card | null;
  redirectAllowed: boolean;
  slapAllowed: boolean;
  /** House rules: powers that are switched off. */
  off?: Rank[];
}

/** Walks the PRIORITY table and returns the first stage that decides the battle. */
export function preCheck(a: Card, d: Card, ctx: ClashCtx): PreCheck {
  let abilities: AbilityState = { aActive: false, dActive: false, aStripped: false, dStripped: false };
  for (const stage of PRIORITY) {
    switch (stage) {
      case 'zeroCombo':
        if (ctx.zeroCard) return { stage, abilities };
        break;
      case 'nineLives':
        if (d.rank === '9' && !powerOff('9', ctx.off)) return { stage, abilities };
        break;
      case 'nullify':
        abilities = nullify(a, d, ctx.isWar, ctx.off);
        break;
      case 'tenWins': {
        const at = abilities.aActive && a.rank === '10';
        const dt = abilities.dActive && d.rank === '10';
        if (at && dt) return { stage, abilities, ten: 'both' };
        if (at) return { stage, abilities, ten: 'attacker' };
        if (dt) return { stage, abilities, ten: 'defender' };
        break;
      }
      case 'redirect':
        if (ctx.redirectAllowed && abilities.dActive && d.rank === '6') return { stage, abilities };
        break;
      case 'slap':
        if (ctx.slapAllowed && ((abilities.aActive && a.rank === 'J') || (abilities.dActive && d.rank === 'J'))) return { stage, abilities };
        break;
      case 'values':
        return { stage, abilities };
    }
  }
  return { stage: 'values', abilities };
}

function side(card: Card, active: boolean, stripped: boolean): ClashSide {
  const base = printedValue(card.rank);
  return { card, base, value: base, rolls: [], ability: active, stripped, suitBonus: 0 };
}

/** Full clash. Consumes RNG for dice. */
export function resolveClash(state: GameState, a: Card, d: Card, ctx: ClashCtx, pre?: PreCheck): ClashResult {
  const p = pre ?? preCheck(a, d, ctx);
  const ab = p.abilities;
  const A = side(a, ab.aActive, ab.aStripped);
  const D = side(d, ab.dActive, ab.dStripped);
  const res: ClashResult = { attacker: A, defender: D, reverse: false, outcome: 'tie', reason: '', autoWin: null, zeroCard: ctx.zeroCard };

  if (p.stage === 'zeroCombo') {
    A.ability = true;
    res.outcome = 'win';
    res.autoWin = 'zero';
    res.reason = 'Zero to Hero combo wins automatically';
    return res;
  }
  if (p.stage === 'nineLives') {
    D.ability = true;
    res.outcome = 'void';
    res.reason = 'Nine Lives — the battle is void';
    return res;
  }
  if (p.stage === 'tenWins') {
    if (p.ten === 'both') {
      res.outcome = 'tie';
      res.reason = '10 vs 10 — tie';
    } else if (p.ten === 'attacker') {
      res.outcome = 'win';
      res.autoWin = 'ten-attacker';
      res.reason = 'Ten Wins';
    } else {
      res.outcome = 'lose';
      res.autoWin = 'ten-defender';
      res.reason = 'Ten Wins (defense)';
    }
    return res;
  }

  // ---- value stage ----
  const sides: [ClashSide, ClashSide] = [A, D];
  const reasons: string[] = [];
  const r = (die: Parameters<typeof roll>[1]): Roll => roll(state, die);

  // Reverse first (affects Ace).
  let reverse = false;
  for (const s of sides) if (s.ability && (s.card.rank === '5' || s.card.rank === '3')) reverse = true;

  // Own-card values
  for (const s of sides) {
    if (!s.ability) continue;
    switch (s.card.rank) {
      case 'JESTER': {
        let sum = 0;
        for (let i = 0; i < 5; i++) {
          const x = r('d6');
          s.rolls.push(x);
          sum += x.value;
        }
        s.value = sum;
        reasons.push('Jester juggles 5 dice');
        break;
      }
      case 'A':
        s.value = reverse ? 1 : 14;
        if (reverse) reasons.push('Ace drops to 1');
        break;
      case '8': {
        const x = r('high');
        s.rolls.push(x);
        s.value = x.value;
        reasons.push('Wild roll');
        break;
      }
      case '2': {
        const x = r('d6');
        s.rolls.push(x);
        s.value = 2 * x.value;
        reasons.push(`Multiply ×${x.value}`);
        break;
      }
      case '1': {
        const x = r('d20');
        s.rolls.push(x);
        s.value = x.value;
        reasons.push('Nat roll');
        break;
      }
      case '00': {
        // Attacker's 00: both roll a d20.
        const x = r('d20');
        s.rolls.push(x);
        s.value = x.value;
        const y = r('d20');
        D.rolls.push(y);
        D.value = y.value;
        reasons.push('Double-O Heaven: both roll d20');
        break;
      }
    }
  }
  // 4 Low Ball: opponent rolls 0–5
  if (A.ability && a.rank === '4') {
    const x = r('low');
    D.rolls.push(x);
    D.value = x.value;
    reasons.push('Low Ball');
  }
  if (D.ability && d.rank === '4') {
    const x = r('low');
    A.rolls.push(x);
    A.value = x.value;
    reasons.push('Low Ball');
  }
  // 3 Reverse Wild: both values become d6
  if ((A.ability && a.rank === '3') || (D.ability && d.rank === '3')) {
    for (const s of sides) {
      const x = r('d6');
      s.rolls.push(x);
      s.value = x.value;
    }
    reasons.push('Reverse Wild: both roll');
  }
  if (reverse && !reasons.some((x) => x.startsWith('Reverse Wild'))) reasons.push('Reverse: low wins');

  // Suit bonus
  if (a.suit && d.suit) {
    if (SUIT_BEATS[a.suit] === d.suit) A.suitBonus = reverse ? -SUIT_BONUS : SUIT_BONUS;
    if (SUIT_BEATS[d.suit] === a.suit) D.suitBonus = reverse ? -SUIT_BONUS : SUIT_BONUS;
  }
  if (A.suitBonus || D.suitBonus) reasons.push('Suit advantage');
  A.value += A.suitBonus;
  D.value += D.suitBonus;

  res.reverse = reverse;
  if (A.value === D.value) res.outcome = 'tie';
  else if (reverse) res.outcome = A.value < D.value ? 'win' : 'lose';
  else res.outcome = A.value > D.value ? 'win' : 'lose';
  res.reason = [...new Set(reasons)].join(' · ') || 'High card'; // both sides may add the same note
  return res;
}
