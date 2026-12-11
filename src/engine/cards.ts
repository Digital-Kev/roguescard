import type { Card, Rank, Suit, ValueMode } from './types';

export const SUITS: Suit[] = ['H', 'S', 'D', 'C'];
export const SUITED_RANKS: Rank[] = ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A'];
export const ALL_RANKS: Rank[] = ['JESTER', 'A', 'K', 'Q', 'J', '10', '9', '8', '7', '6', '5', '4', '3', '2', '1', '0', '00'];

export const SUIT_SYMBOL: Record<Suit, string> = { H: '♥', S: '♠', D: '♦', C: '♣' };
export const SUIT_NAME: Record<Suit, string> = { H: 'Hearts', S: 'Spades', D: 'Diamonds', C: 'Clubs' };
/** suit -> the suit it beats. ♥>♠>♦>♣>♥ */
export const SUIT_BEATS: Record<Suit, Suit> = { H: 'S', S: 'D', D: 'C', C: 'H' };
export const SUIT_BONUS = 2;

export function decksFor(players: number): number {
  return Math.max(1, Math.ceil(players / 3));
}

export function buildDecks(count: number): Card[] {
  const cards: Card[] = [];
  for (let d = 0; d < count; d++) {
    for (const s of SUITS) for (const r of SUITED_RANKS) cards.push({ id: `${d}-${r}${s}`, rank: r, suit: s });
    cards.push({ id: `${d}-JESTER-1`, rank: 'JESTER', suit: null });
    cards.push({ id: `${d}-JESTER-2`, rank: 'JESTER', suit: null });
    cards.push({ id: `${d}-00-1`, rank: '00', suit: null });
    cards.push({ id: `${d}-00-2`, rank: '00', suit: null });
  }
  return cards;
}

/** Printed value used for battle base and true points. 00 counts as 0 when captured. */
export function printedValue(rank: Rank): number {
  switch (rank) {
    case 'JESTER': return 15;
    case 'A': return 14;
    case 'K': return 13;
    case 'Q': return 12;
    case 'J': return 11;
    case '00': return 0;
    default: return Number(rank);
  }
}

export function pointValue(card: Card, mode: ValueMode): number {
  if (mode === 'true') return printedValue(card.rank);
  const v = printedValue(card.rank);
  return card.rank === '00' || v <= 9 ? 5 : 10;
}

export function rankLabel(rank: Rank): string {
  if (rank === 'JESTER') return 'Jester';
  return rank;
}

export function shortLabel(rank: Rank): string {
  return rank === 'JESTER' ? '★' : rank;
}

export function cardName(c: Card): string {
  const base = rank2name(c.rank);
  return c.suit ? `${base} of ${SUIT_NAME[c.suit]}` : base;
}

function rank2name(r: Rank): string {
  switch (r) {
    case 'A': return 'Ace';
    case 'K': return 'King';
    case 'Q': return 'Queen';
    case 'J': return 'Jack';
    case 'JESTER': return 'Jester';
    case '00': return 'Double-O';
    default: return r;
  }
}

export type AbilityRole = 'both' | 'attack' | 'defense' | 'combo';

export interface CardInfo {
  rank: Rank;
  value: string;
  name: string;
  role: AbilityRole;
  move: string;
  short: string;
  long: string;
  tip: string;
}

export const CARD_INFO: Record<Rank, CardInfo> = {
  JESTER: { rank: 'JESTER', value: '15', name: 'Jester', role: 'both', move: 'Juggle', short: 'Roll 5 dice (1–6), sum is the value.', long: 'Rolls five normal dice and adds them up (5–30). Works on attack and defense. Scores 15 points when captured.', tip: 'Average roll is 17.5, so it usually beats a King, but a low roll can lose to anything.' },
  A: { rank: 'A', value: '14 / 1', name: 'Ace', role: 'both', move: 'Ace Strike', short: '14 high, or 1 when Reverse is active.', long: 'Battles as 14. When Reverse is in play (a 5 or a 3) it automatically becomes 1 so it still wins. Always scores 14 points.', tip: 'Safest attack card in the deck — it flips to fit the battle.' },
  K: { rank: 'K', value: '13', name: 'Big Swing', role: 'attack', move: 'Big Swing', short: 'Win, then swing again at a neighbor.', long: 'If the King wins its battle, it swings again at the face-down card to the left or right of the first target (your choice). The swing is a full battle with all rules.', tip: 'Aim at a middle slot so you get to choose the swing direction.' },
  Q: { rank: 'Q', value: '12', name: 'Switch', role: 'attack', move: 'Switch', short: 'After the battle the defender swaps hand ↔ row.', long: 'Battles as 12. Afterwards, win or lose, the defender swaps their entire hand with their face-down row, and the row is shuffled.', tip: 'Great against a player holding strong attack cards — they become defense.' },
  J: { rank: 'J', value: '11', name: 'Slap', role: 'both', move: 'Slap', short: 'Slap minigame decides the battle (attack or defense).', long: 'The draw pile is split between the two players. Cards flip one pair at a time. The first to slap when a J, Jester or 8 shows wins the battle. No trigger? Slap the last card. A false slap forfeits.', tip: 'Fast reflexes beat big numbers.' },
  '10': { rank: '10', value: '10', name: 'Ten Wins', role: 'both', move: 'Crown Beam', short: 'Always wins; scores the difference.', long: 'A 10 wins automatically and ignores specials, but only scores the difference: |10 − opponent card|. 10 vs 12 = 2 points, 10 vs 8 = 2 points. 10 vs 10 is a tie.', tip: 'Best against very high or very low cards. A 7, 4 or 00 cancels it.' },
  '9': { rank: '9', value: '9', name: 'Nine Lives', role: 'defense', move: 'Nine Lives', short: 'On defense: battle is void.', long: 'When revealed on defense, nobody scores: the 9 flips back down and the row is shuffled. The attacker loses their card. On attack, a plain 9.', tip: 'The best face-down card in the game.' },
  '8': { rank: '8', value: '8–15', name: 'Wild Card', role: 'both', move: 'Wild', short: 'Roll the high die (8–15).', long: 'Battle value is a roll of the high die, 8 to 15. Scores 8 points when captured.', tip: 'Never weaker than an 8, sometimes a Jester.' },
  '7': { rank: '7', value: '7', name: 'Neutral', role: 'both', move: 'Neutral Wave', short: "Strips the opponent's ability.", long: "Removes the opponent card's special ability, so only numbers fight. Cancels a 10, a Jester roll, a Wild roll, etc. (A defensive 9 and a 0 combo still win.)", tip: 'A 7 vs a 10 becomes a plain 7 vs 10.' },
  '6': { rank: '6', value: '6', name: 'Flip', role: 'defense', move: 'Flip', short: 'On defense: redirect the attack.', long: "When revealed on defense, the defender redirects the attack to another player's face-down card (2 players: another of their own). Then they draw a free card and may swap the 6 for a hand card.", tip: 'Turns an attack on you into an attack on the leader.' },
  '5': { rank: '5', value: '5', name: 'Reverse', role: 'both', move: 'Reverse', short: 'Lowest value wins.', long: 'The lower battle value wins this battle. Aces become 1.', tip: 'Pair with a low card target… or a low card yourself.' },
  '4': { rank: '4', value: '4', name: 'Low Ball', role: 'both', move: 'Low Ball', short: 'Opponent rolls 0–5 and loses ability.', long: "The opponent's value becomes a roll of the low die (0–5) and their ability is removed.", tip: 'Knocks a Jester or King down to almost nothing.' },
  '3': { rank: '3', value: '1–6', name: 'Reverse Wild', role: 'both', move: 'Reverse Wild', short: 'Both roll 1–6, lower wins.', long: 'Both cards’ values become a normal die roll (1–6). The lower roll wins.', tip: 'Pure luck — use it when your other cards are weak.' },
  '2': { rank: '2', value: '2–12', name: 'Multiply', role: 'both', move: 'Multiply', short: 'Value = 2 × die (1–6).', long: 'Roll a normal die and multiply by 2: 2 to 12. Scores 2 points when captured.', tip: 'A 6 on the die turns a 2 into a Queen-level 12.' },
  '1': { rank: '1', value: '1–20', name: 'Nat', role: 'both', move: 'Nat Roll', short: 'Value = d20 roll.', long: 'Roll a 1–20 die; the roll is the battle value. Scores 1 point when captured.', tip: 'High variance: can beat a Jester or lose to a 2.' },
  '0': { rank: '0', value: '0', name: 'Zero to Hero', role: 'combo', move: 'Zero to Hero', short: 'Combo with a card: auto-win + draw 2.', long: 'Play a 0 together with another hand card: the combo wins automatically (even against a 9) and you draw 2 extra cards, discarding down to 5 at the end of the turn. A lone or face-down 0 is a plain 0.', tip: 'Combo it with your weakest card — the win is guaranteed.' },
  '00': { rank: '00', value: 'd20', name: 'Double-O Heaven', role: 'attack', move: 'Double-O Heaven', short: 'Both roll d20; win = double points.', long: "Both players roll a 1–20 die; the defender's ability is ignored. If the attacker wins they score double the defender's card. On defense, a plain 0.", tip: 'Best aimed at a slot you think hides a high card.' },
};
