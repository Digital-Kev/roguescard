// Daily challenge: one deal and one goal per calendar day, the same for everybody.
import { decide } from '../engine/ai';
import { apply, createGame, DEFAULT_SETTINGS, pending } from '../engine/game';
import type { GameState, Settings } from '../engine/types';
import { CAST } from './cast';
import { addTo, newTally, type Tally } from './tally';

export interface Goal {
  id: string;
  text: string;
  /** How far along, out of `need`. */
  have: (t: Tally, s: GameState) => number;
  need: number;
}

const FACES = ['J', 'Q', 'K', 'A', 'JESTER'];

export const GOALS: Goal[] = [
  { id: 'jester', text: 'Win a battle with a Jester', need: 1, have: (t) => +t.wonWith.includes('JESTER') },
  { id: 'fast', text: 'Score 60 points in your first 6 turns', need: 60, have: (t) => Math.max(0, ...t.marks.slice(0, 6)) },
  { id: 'war', text: 'Win a war', need: 1, have: (t) => t.warsWon },
  { id: 'row', text: 'Win 4 attacks in a row', need: 4, have: (t) => t.bestRow },
  { id: 'variety', text: 'Win attacks with 6 different cards', need: 6, have: (t) => t.wonWith.length },
  { id: 'slap', text: 'Win a Jack slap', need: 1, have: (t) => t.slaps },
  { id: 'hero', text: 'Win with a Zero to Hero combo', need: 1, have: (t) => t.zeroWins },
  { id: 'king', text: "Win both of a King's swings", need: 1, have: (t) => t.kingDoubles },
  { id: 'held', text: 'Stop 5 attacks on your hidden cards', need: 5, have: (t) => t.held },
  { id: 'small', text: 'Beat a face card, an Ace or a Jester with a 5 or lower', need: 1, have: (t) => +t.beat.some((b) => { const [a, d] = b.split('>'); return a !== '00' && Number(a) <= 5 && FACES.includes(d); }) },
  { id: 'big', text: 'Score 28 points or more in one battle', need: 28, have: (t) => t.bestHit },
  { id: 'nine', text: 'Stop an attack with a hidden 9', need: 1, have: (t) => t.nines },
  { id: 'win', text: 'Win the game', need: 1, have: (_t, s) => +s.winners.includes(0) },
];

export const goalById = (id: string) => GOALS.find((g) => g.id === id) ?? GOALS[0];
export const goalMet = (g: Goal, t: Tally, s: GameState) => g.have(t, s) >= g.need;

/** The player's own calendar day, as 2026-12-31. */
export function dayKey(d = new Date()): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
/** Days since 1970 for a day key, whatever the time zone or clock changes. */
export const dayNumber = (key: string) => Math.round(Date.parse(`${key}T00:00:00Z`) / 86400000);

function hash(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return (h ^ (h >>> 15)) >>> 0;
}

export interface Daily {
  date: string;
  goal: Goal;
  settings: Settings;
}

/** Plays a deal with the computer in every seat and says whether the goal was reached. */
export function provesGoal(settings: Settings, goal: Goal): boolean {
  let s = createGame(settings).state;
  let t = newTally();
  for (let i = 0; i < 3000 && s.phase !== 'over'; i++) {
    const r = apply(s, decide(s, pending(s))!);
    t = addTo(t, s, r.events, r.state, 0);
    s = r.state;
    if (goalMet(goal, t, s)) return true;
  }
  return false;
}

const cache = new Map<string, Daily>();

export function dailyFor(date: string): Daily {
  const known = cache.get(date);
  if (known) return known;
  const n = dayNumber(date);
  // every goal once per round of 13 days, in an order that changes each round
  const round = Math.floor(n / GOALS.length);
  const order = GOALS.map((g, i) => ({ g, k: hash(`${round}:${i}`) })).sort((a, b) => a.k - b.k);
  const goal = order[n % GOALS.length].g;
  const first = hash(`bots ${date}`);
  const bots = [first % CAST.length, (first + 1 + ((first >>> 8) % (CAST.length - 1))) % CAST.length].map((i) => ({ name: CAST[i].name, style: CAST[i].style }));
  const make = (k: number): Settings => ({ ...DEFAULT_SETTINGS, playerCount: 3, humanCount: 1, difficulty: 'normal', target: 100, countMode: 'all', bots, seed: hash(`rogue ${date} ${k}`) });
  // only a deal where the goal can really be reached
  let k = 0;
  while (k < 40 && !provesGoal(make(k), goal)) k++;
  const daily = { date, goal, settings: make(k % 40) };
  cache.set(date, daily);
  return daily;
}
