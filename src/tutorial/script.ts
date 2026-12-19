// The tutorial's set-up deal and scripted moves. Pure: used by the coach UI and by the tutorial test.
// The real engine plays every battle; this file only decides which cards are dealt and which moves
// each side makes, so every lesson happens on cue.
import { DEFAULT_SETTINGS } from '../engine/game';
import type { Action, GameState, Pending, Rank, Settings } from '../engine/types';

const C = (rank: string, suit: string) => `0-${rank}${suit}`;
export const JESTER = '0-JESTER-1';

export const YOU = 0;
export const ROOK = 1;

/** Cards the coach asks you to hide (all plain on defense, so Rook's attacks play out as planned). */
export const YOU_ROW = [C('K', 'C'), C('K', 'H'), C('Q', 'C'), C('0', 'H'), C('0', 'D')];
/** Your attack cards, in lesson order. */
export const YOU_HAND = [C('A', 'D'), C('A', 'S'), C('Q', 'D'), JESTER, C('10', 'H')];
export const ROOK_ROW = [C('Q', 'H'), C('A', 'C'), C('0', 'S'), C('K', 'D'), C('0', 'C')];
const ROOK_HAND = [C('A', 'H'), C('9', 'C'), C('6', 'D'), C('9', 'D'), C('2', 'S')];
/** The first card drawn after the deal: your refill after lesson 1, kept for the slap lesson. */
export const JACK = C('J', 'S');

/** Your attacks: [your card, Rook's card to attack]. The Jack's target is picked at the time. */
const YOUR_ATTACKS: [string, string | null][] = [
  [C('A', 'D'), C('Q', 'H')], // first win: 14 vs 12
  [C('A', 'S'), C('A', 'C')], // tie, then war
  [JESTER, C('K', 'D')], // 5 dice vs 13
  [C('10', 'H'), C('0', 'C')], // Crown Beam scores 10 - 0
  [JACK, null], // slap game
];
const WAR_PLAY: [string, string] = [C('Q', 'D'), C('0', 'S')];
/** Rook's attacks: [Rook's card, your card]. */
const ROOK_ATTACKS: [string, string][] = [
  [C('A', 'H'), C('K', 'C')], // your King holds with the club bonus: 15 vs 14
  [C('9', 'C'), C('0', 'H')], // Rook wins a 0: no points
  [C('6', 'D'), C('Q', 'C')], // your Queen holds
  [C('9', 'D'), C('K', 'H')], // your King holds
];
const ROOK_KEEP = new Set(ROOK_ATTACKS.map(([c]) => c));
const YOUR_KEEP = new Set([...YOUR_ATTACKS.map(([c]) => c), WAR_PLAY[0]]);

/** Defense cards that never change the outcome of the slap lesson. */
const SAFE_DEFENSE: Rank[] = ['K', 'Q', 'A', '0', '2', '3', '5', '8', '1'];

/** Seed chosen so the Jester's roll beats the King (checked by tutorial.test.ts). */
export const TUTORIAL_SEED = 7;

export function tutorialSettings(): Settings {
  const you = [...YOU_HAND, ...YOU_ROW];
  const rook = [...ROOK_ROW, ...ROOK_HAND];
  const preset: string[] = [];
  // the deal goes one card each, round-robin, starting with you
  for (let i = 0; i < 10; i++) preset.push(you[i], rook[i]);
  preset.push(JACK);
  return {
    ...DEFAULT_SETTINGS,
    playerCount: 2,
    humanCount: 1,
    humanNames: ['You'],
    difficulty: 'easy',
    target: 100,
    seed: TUTORIAL_SEED,
    preset,
  };
}

const slotOf = (s: GameState, pid: number, id: string) => s.players[pid].row.findIndex((c) => c?.id === id);
const inHand = (s: GameState, pid: number, id: string) => s.players[pid].hand.some((c) => c.id === id);

/** Which of your scripted attacks comes next (0–4), or 5 once they are all played. */
export function lessonIndex(s: GameState): number {
  const i = YOUR_ATTACKS.findIndex(([card]) => inHand(s, YOU, card));
  return i < 0 ? YOUR_ATTACKS.length : i;
}

/** True once every scripted lesson has been played. */
export function lessonsDone(s: GameState): boolean {
  return lessonIndex(s) >= YOUR_ATTACKS.length;
}

/** The scripted move for whoever must act now, or null when the script has nothing to say. */
export function tutorialMove(s: GameState, p: Pending): Action | null {
  switch (p.kind) {
    case 'setupPlace':
      return { type: 'setupPlace', playerId: p.playerId, cardIds: p.playerId === YOU ? YOU_ROW : ROOK_ROW };
    case 'attack': {
      if (p.playerId === YOU) {
        const [card, target] = YOUR_ATTACKS[lessonIndex(s)] ?? [];
        if (!card) return null;
        const slot = target ? slotOf(s, ROOK, target) : jackTarget(s);
        return slot < 0 ? null : { type: 'attack', playerId: YOU, cardId: card, targetId: ROOK, slot };
      }
      const pick = ROOK_ATTACKS.find(([card]) => inHand(s, ROOK, card));
      if (!pick) return null;
      const slot = slotOf(s, YOU, pick[1]);
      return slot < 0 ? null : { type: 'attack', playerId: ROOK, cardId: pick[0], targetId: YOU, slot };
    }
    case 'war': {
      if (p.playerId !== YOU || !inHand(s, YOU, WAR_PLAY[0])) return null;
      const slot = slotOf(s, ROOK, WAR_PLAY[1]);
      return p.slots.includes(slot) ? { type: 'warPlay', playerId: YOU, cardId: WAR_PLAY[0], slot } : null;
    }
    case 'place': {
      const keep = p.playerId === YOU ? YOUR_KEEP : ROOK_KEEP;
      const hand = s.players[p.playerId].hand.filter((c) => !keep.has(c.id));
      const safe = hand.filter((c) => SAFE_DEFENSE.includes(c.rank));
      const ids = [...safe, ...hand.filter((c) => !safe.includes(c))].slice(0, p.count).map((c) => c.id);
      return ids.length === p.count ? { type: 'place', playerId: p.playerId, cardIds: ids } : null;
    }
    default:
      return null;
  }
}

/** A face-down Rook card that lets the Jack's slap decide the battle. */
function jackTarget(s: GameState): number {
  const row = s.players[ROOK].row;
  const i = row.findIndex((c) => c && SAFE_DEFENSE.includes(c.rank) && c.rank !== '0');
  return i >= 0 ? i : row.findIndex((c) => c && SAFE_DEFENSE.includes(c.rank));
}
