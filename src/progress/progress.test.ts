import { describe, expect, it } from 'vitest';
import { decide } from '../engine/ai';
import { apply, createGame, pending } from '../engine/game';
import type { Difficulty, Settings } from '../engine/types';
import { THEME_BY_ID } from '../themes/themes';
import { STAGES, stageSettings } from './adventure';
import { dailyFor, dayNumber, GOALS, provesGoal } from './daily';

const day = (i: number) => new Date(Date.UTC(2027, 0, 1 + i)).toISOString().slice(0, 10);

describe('daily challenge', () => {
  it('has a reachable goal every day for three months, and uses every goal', () => {
    const seen = new Set<string>();
    for (let i = 0; i < 90; i++) {
      const d = dailyFor(day(i));
      expect(provesGoal(d.settings, d.goal), `${d.date} ${d.goal.id}`).toBe(true);
      expect(new Set(d.settings.bots!.map((b) => b.name)).size).toBe(2);
      seen.add(d.goal.id);
    }
    expect(seen.size).toBe(GOALS.length);
  }, 120000);
  it('counts days across month ends', () => {
    expect(dayNumber('2027-03-01') - dayNumber('2027-02-28')).toBe(1);
  });
});

describe('adventure', () => {
  /** How often a computer player of this skill in the human seat wins. */
  const rate = (settings: (seed: number) => Settings, difficulty: Difficulty, n = 120) => {
    let won = 0;
    for (let i = 0; i < n; i++) {
      let s = createGame(settings(i * 613 + 1)).state;
      s.players[0].difficulty = difficulty;
      while (s.phase !== 'over') s = apply(s, decide(s, pending(s))!).state;
      if (s.winners.includes(0)) won++;
    }
    return won / n;
  };
  it('gets harder along the road but stays winnable', () => {
    const rates = STAGES.map((_, i) => rate((seed) => stageSettings(i, seed), 'normal'));
    console.log('win rates', rates.map((r) => r.toFixed(2)).join(' '));
    expect(Math.min(...rates)).toBeGreaterThan(0.12);
    expect(rates[0]).toBeGreaterThan(0.55);
    expect(rates[0]).toBeGreaterThan(rates[STAGES.length - 1] + 0.2);
  }, 120000);
  it('uses tables that exist', () => {
    for (const s of STAGES) expect(THEME_BY_ID[s.theme], s.theme).toBeTruthy();
    expect(STAGES.filter((s) => s.boss)).toHaveLength(1);
  });
});
