import { afterEach, describe, expect, it, vi } from 'vitest';
import chapters from '../assets/explainer/chapters.json';
import captions from '../assets/explainer/captions.vtt?raw';
import { ALL_RANKS } from '../engine/cards';
import type { Card, GameEvent, Rank } from '../engine/types';
import { ART } from '../flat/art';
import { FLAT_BLAST, FLAT_GUARD, FLAT_MOVES } from '../flat/moves';
import { flight } from '../flat/screen';
import { VOICE_LINES, recordingOf } from '../tutorial/voice';
import { playTutorial } from '../tutorial/tutorial.test';
import { coachLines, newTipRanks } from './Coach';
import { clearSave, DEFAULT_PREFS, savePrefs, saveStats } from './prefs';

const card = (rank: Rank): Card => ({ id: rank, rank, suit: 'C' });
const side = (rank: Rank) => ({ card: card(rank), base: 0, value: 0, rolls: [], ability: false, stripped: false, suitBonus: 0 });

describe('Jester tips', () => {
  const flip: GameEvent[] = [{ type: 'redirect', fromId: 1, toId: 2, slot: 0 }];
  it('explains the 6 when it flips an attack, to everyone in the battle', () => {
    for (const viewer of [0, 1, 2]) expect(newTipRanks(flip, [], viewer, 0)).toEqual(['6']);
    expect(newTipRanks(flip, [], 3, 0)).toEqual([]);
    expect(newTipRanks(flip, ['6'], 1, 0)).toEqual([]);
  });
  it('does not use up the 6 tip when it fights as a plain number', () => {
    const clash = { type: 'clash', attackerId: 0, defenderId: 1, result: { attacker: side('6'), defender: side('K'), reverse: false, outcome: 'lose', reason: '', autoWin: null, zeroCard: null } } as GameEvent;
    expect(newTipRanks([clash], [], 0, 0)).toEqual(['K']);
  });
});

describe("the Jester's voice", () => {
  // the numbers the lines contain, from the battles the tutorial really plays
  const events = playTutorial().log.flatMap((l) => l.events);
  const scores = events.flatMap((e) => (e.type === 'score' && e.playerId === 0 ? [e.points] : []));
  const dice = events.flatMap((e) => (e.type === 'clash' && e.result.attacker.card.rank === 'JESTER' ? [e.result.attacker.value] : []));

  it('has a recording for every tutorial line', () => {
    expect(scores.slice(0, 3)).toEqual([12, 40, 13]);
    const said = new Set([0, 1].flatMap((slapWinner) => coachLines({ points: 0, jesterSum: dice[0], slapWinner })));
    expect([...said].filter((t) => !recordingOf(t))).toEqual([]);
    expect(Object.values(VOICE_LINES).filter((t) => !said.has(t))).toEqual([]);
  });
});

describe('blocked browser storage', () => {
  afterEach(() => vi.unstubAllGlobals());
  it('never throws when saving', () => {
    const boom = () => { throw new Error('blocked'); };
    vi.stubGlobal('localStorage', { getItem: boom, setItem: boom, removeItem: boom });
    expect(() => savePrefs(DEFAULT_PREFS)).not.toThrow();
    expect(() => saveStats({ played: 0, won: 0, bestScore: 0, wars: 0, slaps: 0 })).not.toThrow();
    expect(() => clearSave()).not.toThrow();
  });
});

describe('flat battles', () => {
  it('gives every card its own attack and guard, with drawings that exist', () => {
    for (const r of ALL_RANKS) {
      expect(ART[FLAT_MOVES[r].art], r).toContain('<svg');
      expect(ART[FLAT_GUARD[r]], r).toContain('<svg');
    }
    const looks = ALL_RANKS.map((r) => `${FLAT_MOVES[r].how} ${FLAT_MOVES[r].art} ${FLAT_MOVES[r].n ?? 1}`);
    expect(new Set(looks).size).toBe(ALL_RANKS.length);
  });
  it('gives every winning blow its own full-screen finish', () => {
    expect(new Set(ALL_RANKS.map((r) => FLAT_BLAST[r].join())).size).toBe(ALL_RANKS.length);
  });
  it('bounces debris off the sides and lets it fall out of the bottom', () => {
    for (const vx of [-1500, -300, 0, 800, 2000]) for (let u = 0; u <= 1; u += 0.05) {
      const p = flight({ x: 500, y: 400 }, vx, -700, 768, 1024, u);
      expect(p.x).toBeGreaterThanOrEqual(0);
      expect(p.x).toBeLessThanOrEqual(768);
      expect(p.y).toBeGreaterThanOrEqual(0);
    }
    expect(flight({ x: 500, y: 400 }, 800, -700, 768, 1024, 1).y).toBeGreaterThan(1024);
  });
});

describe('explainer video', () => {
  it('has a jump button for each part and captions that cover it', () => {
    const cues = [...captions.matchAll(/(\d+):(\d+):([\d.]+) --> /g)].map((m) => +m[1] * 3600 + +m[2] * 60 + +m[3]);
    expect(cues).toEqual([...cues].sort((a, b) => a - b));
    chapters.forEach((c, i) => {
      expect(c.at).toBeGreaterThanOrEqual(chapters[i - 1]?.at ?? 0);
      expect(cues.some((t) => Math.abs(t - c.at) < 0.5), c.name).toBe(true);
    });
  });
});
