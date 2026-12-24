// Achievements and the card backs they unlock. Everything here only reads the tally and the totals.
import { ALL_RANKS } from '../engine/cards';
import type { GameState, Rank } from '../engine/types';
import { STAGES } from './adventure';
import type { Progress } from './store';
import type { Tally } from './tally';

export interface Achievement {
  id: string;
  icon: string;
  name: string;
  text: string;
  /** Unlocks this card back. */
  back?: string;
  need?: number;
  have: (c: Check) => number;
}

export interface Check {
  p: Progress;
  t: Tally;
  s: GameState;
  /** The game is over and the player won it. */
  won: boolean;
}

export interface CardBack {
  id: string;
  name: string;
}

/** Drawn in index.css as [data-back='id']. */
export const BACKS: CardBack[] = [
  { id: 'ribbon', name: 'Winner’s Ribbon' }, { id: 'crown', name: 'Royal Purple' }, { id: 'flames', name: 'War Embers' },
  { id: 'slingshot', name: 'Little Giant' }, { id: 'paws', name: 'Nine Lives' }, { id: 'bolt', name: 'Lightning' },
  { id: 'bricks', name: 'Fortress' }, { id: 'rainbow', name: 'Full Spectrum' }, { id: 'sunrise', name: 'Daily Sunrise' }, { id: 'rogue', name: 'The Rogue' },
];

/** Every card that can win an attack by itself (a 0 only wins together with another card). */
export const COLLECT: Rank[] = ALL_RANKS.filter((r) => r !== '0');

export const ACHIEVEMENTS: Achievement[] = [
  { id: 'first', icon: '🏆', name: 'First Victory', text: 'Win a game', back: 'ribbon', have: ({ p }) => p.wins },
  { id: 'ten', icon: '👑', name: 'Card Royalty', text: 'Win 10 games', need: 10, back: 'crown', have: ({ p }) => p.wins },
  { id: 'jester', icon: '🃏', name: 'Last Laugh', text: 'Win a battle with a Jester', have: ({ t }) => +t.wonWith.includes('JESTER') },
  { id: 'giant', icon: '🎯', name: 'Giant Slayer', text: 'Beat a Queen, King, Ace or Jester with a 1', back: 'slingshot', have: ({ t }) => +['1>Q', '1>K', '1>A', '1>JESTER'].some((b) => t.beat.includes(b)) },
  { id: 'hero', icon: '🦸', name: 'Zero to Hero', text: 'Win with a Zero to Hero combo', have: ({ t }) => t.zeroWins },
  { id: 'king', icon: '⚔️', name: 'Double Trouble', text: "Win both of a King's swings", have: ({ t }) => t.kingDoubles },
  { id: 'wars', icon: '🔥', name: 'Warlord', text: 'Win 2 wars in one game', need: 2, back: 'flames', have: ({ t }) => t.warsWon },
  { id: 'long', icon: '💥', name: 'Long War', text: 'Be in a war that ties twice', need: 2, have: ({ t }) => t.longestWar },
  { id: 'nine', icon: '🐈', name: 'Nine Lives', text: 'Stop 2 attacks with hidden 9s in one game', need: 2, back: 'paws', have: ({ t }) => t.nines },
  { id: 'flip', icon: '🔄', name: 'Not Me, Them', text: 'Send an attack away with a 6', have: ({ t }) => t.flips },
  { id: 'slap', icon: '✋', name: 'Quick Hands', text: 'Win 10 slaps', need: 10, have: ({ p }) => p.slaps },
  { id: 'row', icon: '⚡', name: 'Unstoppable', text: 'Win 5 attacks in a row', need: 5, back: 'bolt', have: ({ t }) => t.bestRow },
  { id: 'hit', icon: '💎', name: 'Jackpot', text: 'Score 40 points in one battle', need: 40, have: ({ t }) => t.bestHit },
  { id: 'held', icon: '🧱', name: 'Fortress', text: 'Stop 8 attacks in one game', need: 8, back: 'bricks', have: ({ t }) => t.held },
  { id: 'hard', icon: '🧠', name: 'Hard to Beat', text: 'Win a game against Hard opponents', have: ({ won, s }) => +(won && s.players.every((x) => x.isHuman || x.difficulty === 'hard')) },
  { id: 'crowd', icon: '🎪', name: 'Crowd Pleaser', text: 'Win against 5 or more opponents', have: ({ won, s }) => +(won && s.players.length >= 6) },
  { id: 'close', icon: '😅', name: 'Photo Finish', text: 'Win by 5 points or less', have: ({ won, s }) => +(won && s.players[0].score - Math.max(...s.players.slice(1).map((x) => x.score)) <= 5) },
  { id: 'cards', icon: '🌈', name: 'Full Deck', text: 'Win attacks with every card', need: COLLECT.length, back: 'rainbow', have: ({ p }) => p.cards.filter((r) => COLLECT.includes(r)).length },
  { id: 'daily', icon: '📅', name: 'Challenger', text: 'Complete a daily challenge', have: ({ p }) => Object.keys(p.days).length },
  { id: 'streak', icon: '☀️', name: 'Every Day', text: 'Complete the daily challenge 3 days in a row', need: 3, back: 'sunrise', have: ({ p }) => p.bestStreak },
  { id: 'road', icon: '🗺️', name: 'Halfway There', text: `Beat ${STAGES.length / 2} adventure opponents`, need: STAGES.length / 2, have: ({ p }) => p.stage },
  { id: 'rogue', icon: '🗡️', name: 'The New Rogue', text: 'Beat the Rogue and finish the adventure', need: STAGES.length, back: 'rogue', have: ({ p }) => p.stage },
];

export const needOf = (a: Achievement) => a.need ?? 1;

/** Achievements reached now that were not reached before. */
export function freshOnes(c: Check): Achievement[] {
  return ACHIEVEMENTS.filter((a) => !c.p.got[a.id] && a.have(c) >= needOf(a));
}

export const backUnlocked = (id: string, p: Progress) => ACHIEVEMENTS.some((a) => a.back === id && p.got[a.id]);
