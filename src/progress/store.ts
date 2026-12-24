// The player's lasting progress, and what each saved game needs to remember besides its cards.
import type { ArenaResume } from '../ui/Arena';
import type { GameEvent, GameState, Rank } from '../engine/types';
import { freshOnes, type Achievement } from './achievements';
import { dayNumber, goalById, goalMet } from './daily';
import { addTo, newTally, type Tally } from './tally';

export interface Progress {
  /** Achievement id → day it was earned. */
  got: Record<string, string>;
  wins: number;
  slaps: number;
  cards: Rank[];
  /** Daily challenges completed: day → 'goal', or 'win' when the game was won too. */
  days: Record<string, 'goal' | 'win'>;
  lastDay: string;
  streak: number;
  bestStreak: number;
  /** Adventure opponents beaten. */
  stage: number;
  /** Losses in a row against the next opponent. */
  losses: number;
  /** Chosen card back; '' = the theme's own. */
  back: string;
}

export const NEW_PROGRESS: Progress = { got: {}, wins: 0, slaps: 0, cards: [], days: {}, lastDay: '', streak: 0, bestStreak: 0, stage: 0, losses: 0, back: '' };

export type Mode = 'normal' | 'daily' | 'adventure' | 'online';

/** One uninterrupted piece of a battle, as the battle screen plays it. */
export interface Segment {
  script: GameEvent[];
  resume: ArenaResume | null;
  war: number;
}

export interface GameMeta {
  mode: Mode;
  /** Daily challenge day and goal. */
  date?: string;
  goal?: string;
  /** Adventure opponent (index). */
  stage?: number;
  help?: boolean;
  tally: Tally;
  /** The battle being fought, and the best finished one so far. */
  now: Segment[];
  best: Segment[];
  bestValue: number;
}

export const newMeta = (m: Partial<GameMeta> = {}): GameMeta => ({ mode: 'normal', tally: newTally(), now: [], best: [], bestValue: 0, ...m });

/** The streak still counts today if the last completed day was today or yesterday. */
export const liveStreak = (p: Progress, today: string) => (p.lastDay && dayNumber(today) - dayNumber(p.lastDay) <= 1 ? p.streak : 0);

function completeDay(p: Progress, date: string, won: boolean): Progress {
  const grade = won ? 'win' : 'goal';
  if (p.days[date]) return p.days[date] === grade || !won ? p : { ...p, days: { ...p.days, [date]: grade } };
  const next = { ...p, days: { ...p.days, [date]: grade } as Progress['days'] };
  const gap = p.lastDay ? dayNumber(date) - dayNumber(p.lastDay) : 99;
  if (gap <= 0) return next; // an older day, finished late
  next.lastDay = date;
  next.streak = gap === 1 ? p.streak + 1 : 1;
  next.bestStreak = Math.max(p.bestStreak, next.streak);
  return next;
}

/** How exciting a battle was, for picking the replay. */
export function battleValue(segments: Segment[]): number {
  let v = 0;
  for (const e of segments.flatMap((s) => s.script)) {
    if (e.type === 'score') v += e.points;
    else if (e.type === 'war') v += 12;
    else if (e.type === 'kingSwing' || e.type === 'redirect' || e.type === 'slap') v += 8;
    else if (e.type === 'clash') v += 2 * (e.result.attacker.rolls.length + e.result.defender.rolls.length);
  }
  return v;
}

export interface Step {
  prev: GameState;
  events: GameEvent[];
  next: GameState;
  /** The part the battle screen shows, if any. */
  segment: Segment | null;
}

/** Folds one applied action into the game's own record. */
export function stepMeta(m: GameMeta, st: Step): GameMeta {
  const n = { ...m, tally: addTo(m.tally, st.prev, st.events, st.next, 0) };
  if (st.segment) n.now = [...n.now, st.segment];
  if (!st.next.battle || st.next.phase === 'place' || st.next.phase === 'discardDown' || st.next.phase === 'over') {
    const v = battleValue(n.now);
    if (n.now.length && v > n.bestValue) Object.assign(n, { best: n.now, bestValue: v });
    n.now = [];
  }
  return n;
}

/** Folds the same action into the lasting progress. Only solo games count (one device can't farm both seats). */
export function stepProgress(p: Progress, before: GameMeta, m: GameMeta, st: Step, today: string): { p: Progress; fresh: Achievement[] } {
  const over = st.next.phase === 'over';
  const won = over && st.next.winners.includes(0);
  let n: Progress = { ...p, slaps: p.slaps + m.tally.slaps - before.tally.slaps };
  if (m.tally.wonWith.some((r) => !n.cards.includes(r))) n.cards = [...new Set([...n.cards, ...m.tally.wonWith])];
  if (won) n.wins++;
  if (m.mode === 'daily' && m.date && m.goal && goalMet(goalById(m.goal), m.tally, st.next)) n = completeDay(n, m.date, won);
  if (m.mode === 'adventure' && m.stage !== undefined && over) {
    if (won) {
      if (m.stage >= n.stage) Object.assign(n, { stage: m.stage + 1, losses: 0 });
    } else if (m.stage === n.stage) n.losses++;
  }
  const fresh = freshOnes({ p: n, t: m.tally, s: st.next, won });
  if (fresh.length) n.got = { ...n.got, ...Object.fromEntries(fresh.map((a) => [a.id, today])) };
  return { p: n, fresh };
}
