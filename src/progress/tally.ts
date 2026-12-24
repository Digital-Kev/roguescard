// What one player has done in a game so far. Pure: the daily goals and the achievements read it.
import type { ClashResult, GameEvent, GameState, Rank } from '../engine/types';

export interface Tally {
  /** Attacks this player started (their own turns). */
  turns: number;
  /** Score at the end of each of those turns. */
  marks: number[];
  /** Attacks won, wars included. */
  wins: number;
  /** Different cards that won an attack. */
  wonWith: Rank[];
  /** "attacker>defender" for each battle won by comparing cards. */
  beat: string[];
  row: number;
  bestRow: number;
  warsWon: number;
  longestWar: number;
  slaps: number;
  zeroWins: number;
  kingDoubles: number;
  /** Attacks on this player that failed. */
  held: number;
  nines: number;
  flips: number;
  switches: number;
  bestHit: number;
}

export const newTally = (): Tally => ({
  turns: 0, marks: [], wins: 0, wonWith: [], beat: [], row: 0, bestRow: 0, warsWon: 0, longestWar: 0, slaps: 0,
  zeroWins: 0, kingDoubles: 0, held: 0, nines: 0, flips: 0, switches: 0, bestHit: 0,
});

/** Adds one applied action: `prev` and `next` are the states around it. */
export function addTo(t: Tally, prev: GameState, events: GameEvent[], next: GameState, me: number): Tally {
  const n: Tally = { ...t, marks: [...t.marks], wonWith: [...t.wonWith], beat: [...t.beat] };
  let clash: ClashResult | null = null;
  let swung = false;
  for (const e of events) {
    if (e.type === 'attack' && !e.isWar && e.attackerId === me) n.turns++;
    else if (e.type === 'kingSwing') swung = true;
    else if (e.type === 'clash') clash = e.result;
    else if (e.type === 'slap' && e.winnerId === me) n.slaps++;
    else if (e.type === 'redirect' && e.fromId === me) n.flips++;
    else if (e.type === 'queenSwitch' && e.playerId !== me && prev.current === me) n.switches++;
    else if (e.type === 'war' && (e.attackerId === me || e.defenderId === me)) n.longestWar = Math.max(n.longestWar, e.depth);
    else if (e.type === 'score' && e.playerId === me) n.bestHit = Math.max(n.bestHit, e.points);
    else if (e.type === 'outcome' && e.outcome !== 'tie') {
      if (e.defenderId === me && e.outcome !== 'win') {
        n.held++;
        if (e.outcome === 'void') n.nines++;
      }
      if (e.attackerId !== me) continue;
      if (e.outcome !== 'win') {
        n.row = 0;
        continue;
      }
      n.wins++;
      n.row++;
      n.bestRow = Math.max(n.bestRow, n.row);
      if (e.war) n.warsWon++;
      if (!clash) continue;
      const [a, d] = [clash.attacker.card.rank, clash.defender.card.rank];
      if (!n.wonWith.includes(a)) n.wonWith.push(a);
      if (clash.autoWin === 'zero') n.zeroWins++;
      else if (!n.beat.includes(`${a}>${d}`)) n.beat.push(`${a}>${d}`);
      if (a === 'K' && !e.war && (swung || prev.battle?.king === 'done')) n.kingDoubles++;
    }
  }
  if (n.turns > 0 && prev.current === me) n.marks[n.turns - 1] = next.players[me].score;
  return n;
}
