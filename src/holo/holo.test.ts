import { describe, expect, it, vi } from 'vitest';
import { resolveClash } from '../engine/battle';
import { ALL_RANKS } from '../engine/cards';
import { decide } from '../engine/ai';
import { apply, createGame, DEFAULT_SETTINGS, pending } from '../engine/game';
import type { Card, ClashResult, GameEvent, GameState, Outcome, Rank } from '../engine/types';
import { THEMES } from '../themes/themes';
import { canPlay, compile, figuresFor, type Duel } from './compile';
import { cardBack, cardFace, LOOKS } from './looks.js';
import { FIGURE, FIGURES, MOVES, VICTORY } from './moves';
import { CHE, restRig } from './rig.js';
import { portrait } from './portrait';
import { G, Show } from './show.js';

const names = ['Ann', 'Bo', 'Cy', 'Di'];
let n = 0;
const card = (rank: Rank, suit: Card['suit'] = 'H'): Card => ({ id: `t${n++}`, rank, suit: rank === 'JESTER' || rank === '00' ? null : suit });
const clash = (a: Card, d: Card, seed: number, zeroCard: Card | null = null) =>
  resolveClash({ rng: seed } as GameState, a, d, { isWar: false, zeroCard, redirectAllowed: false, slapAllowed: false });
const intro = (a: Card, d: Card, zeroCard: Card | null = null): GameEvent[] => [
  { type: 'attack', attackerId: 0, defenderId: 1, slot: 0, card: a, zeroCard, isWar: false },
  { type: 'reveal', playerId: 1, slot: 0, card: d },
];
const fight = (r: ClashResult): GameEvent[] => [
  { type: 'clash', attackerId: 0, defenderId: 1, result: r },
  { type: 'outcome', outcome: r.outcome, attackerId: 0, defenderId: 1, war: false },
];
// a stand-in for the graphics card: the real skeletons without the sculpted bodies
const stage = { model: (name: string) => ({ rig: restRig(0.2), tip: [0, 0.8, 0], base: [0, 0.3, 0], k: name === 'zero' ? 0.84 : 1, wings: name === 'angel' ? 1 : 0 }) };

/** Steps a duel in time and checks that every number stays sane. */
function sane(d: Duel, step = 0.21) {
  const show = Object.assign(new Show(stage, d.battle), { cardTex: [], xTex: [], T: { u: {} } });
  for (let t = 0; t <= d.battle.len; t += step) {
    const S = show.state(t, 0) as unknown as { figs: { B: Float32Array }[]; dice: { B: Float32Array }[]; eye: number[]; at: number[] };
    for (const f of [...S.figs, ...S.dice]) if (!f.B.every(Number.isFinite)) return `bad pose at ${t.toFixed(2)}`;
    if (![...S.eye, ...S.at].every(Number.isFinite)) return `bad camera at ${t.toFixed(2)}`;
    for (const k of d.battle.tracks) {
      const p = k.at(t);
      if (p.rf[2] < -0.001 || p.lf[2] < -0.001) return `foot under the table at ${t.toFixed(2)}`;
    }
  }
  return 'ok';
}
const ordered = (d: Duel) => d.cues.every((c, i) => Number.isFinite(c.t) && c.t <= d.battle.len && (i === 0 || c.t >= d.cues[i - 1].t));

describe('hologram battles', () => {
  it('has a fighter, a move set and a look for every card and theme', () => {
    for (const r of ALL_RANKS) expect(FIGURE[r]).toBeTruthy();
    for (const f of FIGURES) expect([!!G[f], !!MOVES[f], !!VICTORY[f]]).toEqual([true, true, true]);
    expect(LOOKS.map((l) => l.id).sort()).toEqual(THEMES.map((t) => t.id).sort());
  });

  it('draws the card fronts and back of every theme', () => {
    // a drawing surface that accepts everything: this is about the drawing code itself
    const pen: object = new Proxy(() => {}, { get: (_, k) => (k === Symbol.toPrimitive ? () => 1 : pen), apply: () => pen, set: () => true });
    vi.stubGlobal('document', { createElement: () => ({ getContext: () => pen }) });
    try {
      for (const look of LOOKS) {
        expect(() => cardBack(look), look.id).not.toThrow();
        for (const [rank, suit] of [['K', 'H'], ['10', 'S'], ['7', 'D'], ['A', 'C'], ['JESTER', ''], ['00', '']]) expect(() => cardFace({ rank, suit }, look), `${look.id} ${rank}`).not.toThrow();
      }
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('keeps the Jester guide going without a jump', () => {
    for (const pose of ['idle', 'win'] as const) {
      const b = portrait(pose);
      expect(sane({ battle: { ...b, len: 30 } } as Duel)).toBe('ok');
      for (let t = 0.02; t < 30; t += 0.02) expect(Math.abs(b.tracks[0].at(t).hr - b.tracks[0].at(t - 0.02).hr)).toBeLessThan(0.03);
    }
  });

  it('plays any card against any card with the real winner', () => {
    const seen = new Set<Outcome>();
    for (const a of ALL_RANKS) for (const d of ALL_RANKS) for (const seed of [3, 11]) {
      const r = clash(card(a), card(d, 'S'), seed);
      seen.add(r.outcome);
      const duels = compile([...intro(r.attacker.card, r.defender.card), ...fight(r)], { names, quick: seed === 11 });
      expect(duels).toHaveLength(1);
      const [duel] = duels, id = `${a} v ${d} ${r.outcome}`;
      expect([id, duel.battle.lose]).toEqual([id, r.outcome === 'win' ? 1 : r.outcome === 'lose' ? 0 : null]);
      expect([id, ordered(duel)]).toEqual([id, true]);
      expect(duel.battle.len).toBeLessThan(9);
      expect(duel.battle.rolls.map((x) => x.text)).toEqual([...r.attacker.rolls, ...r.defender.rolls].map((x) => String(x.value)));
      if (seed === 3) expect([id, sane(duel, 0.33)]).toEqual([id, 'ok']);
    }
    expect([...seen].sort()).toEqual(['lose', 'tie', 'void', 'win']);
  });

  it('lands touching blows on the target', () => {
    for (const a of ALL_RANKS) {
      const m = MOVES[FIGURE[a]];
      if (m.how !== 'touch') continue;
      const base = clash(card('K'), card('2', 'S'), 1);
      const r: ClashResult = { ...base, attacker: { ...base.attacker, card: card(a), rolls: [] }, defender: { ...base.defender, rolls: [] }, outcome: 'win' };
      const [d] = compile([...intro(r.attacker.card, r.defender.card), ...fight(r)], { names });
      const s = new Show(stage, d.battle), t = d.battle.hitAt;
      const own = m.own === undefined ? s.tip(0, t)[0] : s.at(0, m.own, t), foe = s.at(1, m.bone ?? CHE, t);
      expect([a, Math.abs(foe[0] - own[0] - (m.gap ?? 0.1)) < 0.03]).toEqual([a, true]);
    }
  });

  it('shows Zero to Hero as the Zero, with its partner card beside it', () => {
    const z = card('0'), r = clash(card('2'), card('K', 'S'), 1, z);
    const [d] = compile([...intro(r.attacker.card, r.defender.card, z), ...fight(r)], { names });
    expect(d.battle.sides[0].fig).toBe('zero');
    expect(d.battle.extra[0].rank).toBe('2');
    expect(d.battle.lose).toBe(1);
  });

  it('greys out the attacker on a full defense', () => {
    const r = clash(card('4', 'H'), card('4', 'H'), 1);
    const tie: ClashResult = { ...r, outcome: 'tie' };
    const [d] = compile([...intro(r.attacker.card, r.defender.card), ...fight(tie), { type: 'war', attackerId: 0, defenderId: 1, depth: 5 },
      { type: 'outcome', outcome: 'lose', attackerId: 0, defenderId: 1, war: true, fullDefense: true }], { names });
    expect(d.battle.lose).toBeNull();
    expect(d.battle.sides[0].drain!(d.battle.len)).toBeGreaterThan(0.8);
    expect(d.cues.filter((c) => c.cue.do === 'result').map((c) => (c.cue as { kind: string }).kind)).toEqual(['tie', 'fullDefense']);
  });

  it('never flashes more than three times a second', () => {
    for (const a of ALL_RANKS) for (const quick of [false, true]) {
      const r = clash(card(a), card('4', 'S'), 5);
      const [d] = compile([...intro(r.attacker.card, r.defender.card), ...fight(r)], { names, quick });
      const T = d.battle.clashes.map((c) => c.t).sort((x, y) => x - y), pace = quick ? 0.45 : 1;
      for (let i = 3; i < T.length; i++) expect((T[i] - T[i - 3]) * pace).toBeGreaterThan(1);
    }
  });

  it('leaves battles without fighters to the classic arena', () => {
    expect(canPlay([{ type: 'queenSwitch', playerId: 1 }])).toBe(false);
    expect(canPlay([{ type: 'slap', winnerId: 1, falseSlap: false }], { attackerId: 0, defenderId: 1, attackCard: card('J'), zeroCard: null, defCard: card('4') })).toBe(true);
  });

  it('follows whole computer games: every script plays, with nothing left out', () => {
    const kinds = new Set<string>();
    for (let seed = 1; seed <= 12; seed++) {
      let { state } = createGame({ ...DEFAULT_SETTINGS, playerCount: seed % 2 ? 2 : 6, humanCount: 0, seed });
      for (let i = 0; i < 260 && state.phase !== 'over'; i++) {
        const p = pending(state), b = state.battle;
        const act = p.kind === 'slap' ? { type: 'slapResult' as const, winnerId: i % 2 ? b!.attackerId : b!.defenderId } : decide(state, p);
        if (!act) break;
        const r = apply(state, act);
        const script = r.events.filter((e) => ['attack', 'reveal', 'redirect', 'clash', 'outcome', 'war', 'score', 'kingSwing', 'queenSwitch', 'slapStart', 'slap'].includes(e.type));
        const resume = b && script.length && !script.some((e) => e.type === 'attack')
          ? { attackerId: b.attackerId, defenderId: b.defenderId, attackCard: b.attackCard, zeroCard: b.zeroCard, defCard: script.some((e) => e.type === 'reveal') ? null : state.players[b.defenderId].row[b.slot] } : null;
        if (script.length && canPlay(script, resume)) {
          const duels = compile(script, { names: state.players.map((x) => x.name), resume });
          const cues = duels.flatMap((d) => d.cues.map((c) => c.cue.do)), count = (k: string) => script.filter((e) => e.type === k).length;
          expect([cues.filter((c) => c === 'result').length, cues.filter((c) => c === 'score').length, cues.filter((c) => c === 'clash').length]).toEqual([count('outcome'), count('score'), count('clash')]);
          const need = figuresFor(script, resume);
          for (const d of duels) {
            expect(ordered(d)).toBe(true);
            expect(need).toContain(d.battle.sides[0].fig);
            expect(need).toContain(d.battle.sides[1].fig);
          }
          const shape = (resume ? 'resume ' : '') + script.map((e) => e.type).join(' ');
          if (!kinds.has(shape)) for (const d of duels) expect([shape, sane(d)]).toEqual([shape, 'ok']);
          kinds.add(shape);
        }
        state = r.state;
      }
    }
    for (const k of ['redirect', 'slapStart', 'kingSwing', 'war', 'slap ']) expect([k, [...kinds].some((s) => s.includes(k))]).toEqual([k, true]);
  });
});
