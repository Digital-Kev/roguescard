// What a computer player says after a battle. Only words: it never changes the game.
import type { GameEvent, GameState } from '../engine/types';
import { LINES, type Mood } from '../progress/cast';

export interface Remark {
  pid: number;
  text: string;
}

const CHANCE: Record<Exclude<Mood, 'over'>, number> = { war: 0.7, win: 0.4, hit: 0.4, defend: 0.35, lose: 0.35 };

/** At most one remark per move, from someone who was in the battle. Crowded tables talk less. */
export function reactionTo(events: GameEvent[], s: GameState, random: () => number = Math.random): Remark | null {
  if (s.phase === 'over') return null; // the winner speaks on the final screen
  const moods: [number, Exclude<Mood, 'over'>][] = [];
  for (const e of events) {
    if (e.type === 'war') moods.push([e.attackerId, 'war'], [e.defenderId, 'war']);
    else if (e.type === 'outcome' && e.outcome !== 'tie') {
      moods.push(e.outcome === 'win' ? [e.attackerId, 'win'] : [e.attackerId, 'lose'], e.outcome === 'win' ? [e.defenderId, 'hit'] : [e.defenderId, 'defend']);
    }
  }
  const able = moods.filter(([pid]) => s.players[pid].style);
  if (!able.length) return null;
  const [pid, mood] = able[Math.floor(random() * able.length)];
  if (random() > CHANCE[mood] * (s.players.length > 5 ? 0.6 : 1)) return null;
  const lines = LINES[s.players[pid].style!][mood];
  return { pid, text: lines[Math.floor(random() * lines.length)] };
}
