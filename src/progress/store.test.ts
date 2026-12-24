import { describe, expect, it } from 'vitest';
import { decide } from '../engine/ai';
import { apply, createGame, DEFAULT_SETTINGS, pending } from '../engine/game';
import type { Settings } from '../engine/types';
import { ARENA_EVENTS } from '../ui/Arena';
import { reactionTo } from '../ui/reactions';
import { darkStock, fourColourVars } from '../ui/suitColours';
import { THEMES } from '../themes/themes';
import { ACHIEVEMENTS, BACKS, freshOnes, needOf } from './achievements';
import { stageSettings, STAGES } from './adventure';
import { botsFor, CAST, LINES } from './cast';
import { dailyFor } from './daily';
import { liveStreak, NEW_PROGRESS, newMeta, stepMeta, stepProgress, type GameMeta, type Progress } from './store';
import { addTo, newTally } from './tally';

/** Plays a whole game the way GameScreen does. */
function play(settings: Settings, meta: GameMeta, p: Progress, today: string, skill: 'easy' | 'hard' = 'hard') {
  let s = createGame(settings).state;
  s.players[0].difficulty = skill;
  const earned: string[] = [];
  while (s.phase !== 'over') {
    const r = apply(s, decide(s, pending(s))!);
    const script = r.events.filter((e) => ARENA_EVENTS.has(e.type));
    const segment = script.some((e) => e.type !== 'reshuffleDiscard') ? { script, resume: null, war: 0 } : null;
    const step = { prev: s, events: r.events, next: r.state, segment };
    const before = meta;
    meta = stepMeta(before, step);
    const out = stepProgress(p, before, meta, step, today);
    p = out.p;
    earned.push(...out.fresh.map((a) => a.id));
    s = r.state;
  }
  return { s, meta, p, earned };
}

describe('progress', () => {
  it('counts whole games consistently and never awards twice', () => {
    let p = NEW_PROGRESS;
    let wins = 0;
    let slaps = 0;
    const all: string[] = [];
    for (let i = 0; i < 150; i++) {
      const n = 2 + (i % 6);
      const g = play({ ...DEFAULT_SETTINGS, playerCount: n, bots: botsFor(n - 1, 'hard'), countMode: i % 2 ? 'all' : 'opponent', seed: i * 71 + 2 }, newMeta(), p, '2027-01-01');
      p = g.p;
      all.push(...g.earned);
      if (g.s.winners.includes(0)) wins++;
      slaps += g.meta.tally.slaps;
      expect(g.meta.tally.marks).toHaveLength(g.meta.tally.turns);
      expect(g.meta.tally.marks.at(-1)).toBeLessThanOrEqual(g.s.players[0].score);
      expect(g.meta.now).toEqual([]);
      expect(g.meta.best.length).toBeGreaterThan(0);
    }
    expect([p.wins, p.slaps]).toEqual([wins, slaps]);
    expect(new Set(all).size).toBe(all.length);
    // what ordinary play can earn really is earned within 150 games
    const special = ['daily', 'streak', 'road', 'rogue'];
    expect(ACHIEVEMENTS.filter((a) => !special.includes(a.id) && !p.got[a.id]).map((a) => a.id)).toEqual([]);
  }, 60000);

  it('keeps a daily streak, breaks it after a missed day, and upgrades a goal to a win', () => {
    const base = createGame(dailyFor('2027-01-01').settings).state;
    const over = (won: boolean) => ({ ...base, phase: 'over' as const, winners: [won ? 0 : 1] });
    const done = (p: Progress, date: string, won = false) => {
      const meta = newMeta({ mode: 'daily', date, goal: 'war', tally: { ...newTally(), warsWon: 1 } });
      return stepProgress(p, meta, meta, { prev: base, events: [], next: over(won), segment: null }, date).p;
    };
    let p = done(NEW_PROGRESS, '2027-02-27');
    p = done(p, '2027-02-28', true);
    p = done(p, '2027-03-01');
    expect(p).toMatchObject({ streak: 3, bestStreak: 3, days: { '2027-02-28': 'win', '2027-03-01': 'goal' } });
    expect(p.got.streak).toBe('2027-03-01');
    expect(done(p, '2027-03-01', true)).toMatchObject({ streak: 3, days: { '2027-03-01': 'win' } });
    expect(done(done(p, '2027-03-01', true), '2027-03-01').days['2027-03-01']).toBe('win');
    expect([liveStreak(p, '2027-03-02'), liveStreak(p, '2027-03-03')]).toEqual([3, 0]);
    expect(done(p, '2027-03-05')).toMatchObject({ streak: 1, bestStreak: 3 });
  });

  it('moves along the adventure only by beating the next opponent', () => {
    const s = createGame(stageSettings(0, 1)).state;
    const end = (p: Progress, stage: number, won: boolean) => {
      const m = newMeta({ mode: 'adventure', stage });
      return stepProgress(p, m, m, { prev: s, events: [], next: { ...s, phase: 'over', winners: [won ? 0 : 1] }, segment: null }, '2027-01-01').p;
    };
    let p = end(end(NEW_PROGRESS, 0, false), 0, false);
    expect(p).toMatchObject({ stage: 0, losses: 2 });
    p = end(p, 0, true);
    expect(p).toMatchObject({ stage: 1, losses: 0 });
    expect(end(p, 0, true).stage).toBe(1);
    for (let i = 1; i < STAGES.length; i++) p = end(p, i, true);
    expect(p.got).toMatchObject({ road: '2027-01-01', rogue: '2027-01-01' });
  });

  it('unlocks every card back through exactly one achievement', () => {
    for (const b of BACKS) expect(ACHIEVEMENTS.filter((a) => a.back === b.id), b.id).toHaveLength(1);
    expect(new Set(ACHIEVEMENTS.map((a) => a.id)).size).toBe(ACHIEVEMENTS.length);
    const s = createGame(DEFAULT_SETTINGS).state;
    expect(freshOnes({ p: NEW_PROGRESS, t: newTally(), s, won: false })).toEqual([]);
    expect(ACHIEVEMENTS.every((a) => needOf(a) > 0)).toBe(true);
  });

  it('does not credit a war or a loss as an ordinary win', () => {
    const s = createGame(DEFAULT_SETTINGS).state;
    const t = addTo(newTally(), s, [{ type: 'outcome', outcome: 'lose', attackerId: 0, defenderId: 1, war: false }, { type: 'outcome', outcome: 'void', attackerId: 1, defenderId: 0, war: false }], s, 0);
    expect(t).toMatchObject({ wins: 0, held: 1, nines: 1 });
  });
});

describe('opponents and looks', () => {
  it('have lines for every mood and only speak when they were in the battle', () => {
    for (const l of Object.values(LINES)) for (const lines of Object.values(l)) expect(lines.length).toBeGreaterThan(1);
    expect(new Set(CAST.map((c) => c.name)).size).toBe(12);
    const s = createGame({ ...DEFAULT_SETTINGS, bots: botsFor(3) }).state;
    const win = [{ type: 'outcome', outcome: 'win', attackerId: 0, defenderId: 2, war: false }] as const;
    expect(reactionTo([...win], s, () => 0)?.pid).toBe(2);
    expect(reactionTo([...win], s, () => 0.99)).toBe(null);
    expect(reactionTo([...win], createGame(DEFAULT_SETTINGS).state, () => 0)).toBe(null);
  });

  it('gives four readable suit colours on every theme', () => {
    const lum = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)).reduce((t, v, i) => t + v * [0.2126, 0.7152, 0.0722][i], 0);
    expect(THEMES.filter(darkStock).map((t) => t.id).sort()).toEqual(['cosmic', 'cyberanime', 'darkfantasy', 'deco', 'synthwave']);
    for (const t of THEMES) {
      const stock = t.vars['--card-bg'].match(/#[0-9a-f]{6}/i)?.[0] ?? '#ffffff';
      for (const c of Object.values(fourColourVars(t, true))) {
        const [a, b] = [lum(stock), lum(c)].sort((x, y) => y - x);
        expect((a + 0.05) / (b + 0.05), `${t.id} ${c}`).toBeGreaterThan(4.5);
      }
    }
  });
});
