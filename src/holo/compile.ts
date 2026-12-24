// Turns the game's own battle events into hologram duels. Pure: no DOM, no timers, no randomness.
// The rules are never decided here; every value, die and winner comes from the events.
import type { Sfx } from '../audio/audio';
import { SUIT_SYMBOL } from '../engine/cards';
import type { Card, ClashResult, Die, GameEvent } from '../engine/types';
import { block, FIGURE, guard, KNEEL, LEAP, MOVES, PROPS, VICTORY, type Move } from './moves';
import { CHE, clamp, HAL, HAR, HEA, lerp, OFF, smooth, V } from './rig.js';
import { EASE, G, HURT, pip, Q, REST, reverse, spinQ, ST, toss, Track, type FxKit, type Key, type Pose, type Prop, type Show, type Vec } from './show.js';
import type { Battle, BattleSide } from './types';

export type ResultKind = 'win' | 'lose' | 'tie' | 'void' | 'fullDefense' | 'warWin' | 'warLose';
export type Cue =
  | { do: 'sfx'; name: Sfx }
  | { do: 'banner'; text: string | null; kind: string }
  | { do: 'clash'; result: ClashResult }
  | { do: 'values' }
  | { do: 'result'; kind: ResultKind }
  | { do: 'war'; depth: number }
  | { do: 'shake' }
  | { do: 'score'; pid: number; points: number; side: number | null };

export interface Fighter { card: Card; zero: Card | null; pid: number }
export interface Duel {
  attacker: Fighter;
  /** Missing only when a King swings and nobody has been revealed yet. */
  defender: Fighter | null;
  /** When the defender's name and card may be shown. */
  shownAt: number;
  battle: Battle;
  cues: { t: number; cue: Cue }[];
}
export interface DuelResume { attackerId: number; defenderId: number; attackCard: Card; zeroCard: Card | null; defCard: Card | null }
export interface DuelOptions { names: string[]; resume?: DuelResume | null; /** Quick speeds drop the opening exchange instead of flashing faster. */ quick?: boolean }

const HOME = -1.75; // on the card
const STANCE = -1.12; // where the fighters square up
const WHITE = '#ffffff';
const DIE_MODEL: Record<Die, string> = { d6: 'die', d20: 'd20', high: 'd8', low: 'cube' };
const figOf = (f: Fighter) => FIGURE[f.zero ? '0' : f.card.rank];
const face = (c: Card) => ({ rank: c.rank === 'JESTER' ? '★' : c.rank, suit: c.suit ? SUIT_SYMBOL[c.suit] : '' });
const mirror = (side: number) => (side ? 1 : -1); // which half of the table a side stands on

/** Can this script be played as a hologram duel at all? */
export function canPlay(script: GameEvent[], resume?: DuelResume | null): boolean {
  return !!resume || script.some((e) => e.type === 'attack');
}

/** Every figure and prop the script needs. */
export function figuresFor(script: GameEvent[], resume?: DuelResume | null): string[] {
  const s = new Set<string>();
  const add = (c?: Card | null) => c && s.add(FIGURE[c.rank]);
  if (resume) {
    add(resume.zeroCard ?? resume.attackCard);
    add(resume.defCard);
  }
  for (const e of script) {
    if (e.type === 'attack') add(e.zeroCard ?? e.card);
    if (e.type === 'reveal') add(e.card);
  }
  return [...s];
}

class Builder {
  t = 0;
  cues: Duel['cues'] = [];
  keys: [Key[], Key[]] = [[], []];
  shownAt = 1e3;
  standing: boolean;
  private side: [Partial<BattleSide>, Partial<BattleSide>] = [{}, {}];
  private b: Pick<Battle, 'lose' | 'win' | 'hitAt' | 'breakAt' | 'hit' | 'push' | 'blow' | 'spin' | 'slow' | 'clashes' | 'cam' | 'extra' | 'fit' | 'rolls' | 'twin' | 'trail'> = {
    lose: null, win: 0, hitAt: 1e3, breakAt: 1e3, hit: [0, 1.2, 0], push: 1, blow: 1.4, spin: 0,
    slow: [], clashes: [], cam: [], extra: [], fit: [], rolls: [], trail: [0, 1],
  };
  private propFns: Battle['props'][] = [];
  private fxFns: Battle['fx'][] = [];
  a: Fighter;
  d: Fighter | null = null;
  private quick: boolean;
  slapped = false;

  constructor(a: Fighter, standing: boolean, quick: boolean) {
    this.a = a;
    this.standing = standing;
    this.quick = quick;
    this.b.cam.push(standing ? [0, [0.4, 1.55, 5.5], [0, 0.95, 0]] : [0, [-0.3, 2.6, 5.1], [-0.2, 0.3, 0]]);
    if (standing) this.side[0] = { flipAt: -9, riseAt: -9 };
    else {
      this.side[0] = { flipAt: 0.05, riseAt: 0.2 };
      this.cue(0, { do: 'sfx', name: 'play' });
      this.cue(0.2, { do: 'sfx', name: 'rise' });
      this.t = 0.75;
    }
    if (a.zero) this.b.extra.push({ ...face(a.card), p: [HOME, 0.012, 1.35], k: 0.8, from: -9, flipAt: standing ? -9 : 0.2, slide: [-1, 0, 0.6] });
  }

  fighter(i: number): Fighter { return i ? this.d! : this.a; }
  fig(i: number): string { const f = this.fighter(i); return f ? figOf(f) : figOf(this.a); }
  move(i: number): Move { return MOVES[this.fig(i)]; }
  sideOf(pid: number): number | null { return this.a.pid === pid ? 0 : this.d?.pid === pid ? 1 : null; }
  cue(t: number, cue: Cue) { this.cues.push({ t, cue }); }
  banner(t: number, text: string, kind: string, hold: number) {
    this.cue(t, { do: 'banner', text, kind });
    this.cue(t + hold, { do: 'banner', text: null, kind });
  }
  key(i: number, t: number, p: Pose, ease?: Key[2]) {
    const last = this.keys[i][this.keys[i].length - 1];
    this.keys[i].push([last ? Math.max(t, last[0] + 0.02) : t, p, ease]);
  }
  cam(t: number, eye: Vec, at: Vec) {
    const last = this.b.cam[this.b.cam.length - 1];
    this.b.cam.push([Math.max(t, last[0] + 0.05), eye, at]);
  }
  flash(t: number, p: Battle['clashes'][0]['p'], pow: number, ring?: number, c = WHITE) { this.b.clashes.push({ t, p, pow, c, ring }); }

  /** The defender's card turns over and its fighter rises. */
  enterDefender(d: Fighter, already: boolean) {
    this.d = d;
    if (already) {
      this.side[1] = { flipAt: -9, riseAt: -9 };
      this.shownAt = -1;
      return;
    }
    const t = this.t;
    this.side[1] = { flipAt: t, riseAt: t + 0.3 };
    this.shownAt = t + 0.25;
    this.cue(t, { do: 'sfx', name: 'flip' });
    this.cue(t + 0.3, { do: 'sfx', name: 'reveal' });
    this.cue(t + 0.35, { do: 'sfx', name: 'rise' });
    this.cam(t + 0.4, [0.5, 1.9, 5.4], [0.1, 0.6, 0]);
    this.t = t + 1.15;
  }

  /** Walk off the cards into a fighting stance. */
  squareUp() {
    const t = this.t;
    for (const i of [0, 1]) {
      this.key(i, t, {});
      this.key(i, t + 0.4, { ...guard(this.fig(i)), x: STANCE });
    }
    this.cam(t + 0.35, [-0.4, 1.45, 5.2], [0, 1.0, 0]);
    this.cue(t, { do: 'sfx', name: 'whoosh' });
    this.t = t + 0.4;
  }

  /**
   * Fighter i attacks so that the blow lands at time `at`.
   * reach: extra distance kept from the target (a blocked blow stops short).
   */
  strike(i: number, at: number, o: { reach?: number; hold?: number; target?: number; blocked?: boolean } = {}) {
    const m = this.move(i), g = guard(this.fig(i)), foe = 1 - i, from = at - m.lead, bone = o.target ?? m.bone ?? CHE;
    this.key(i, from, {});
    if (m.how === 'touch') {
      if (m.leap) {
        this.key(i, from + 0.35, { ...m.wind });
        this.key(i, from + 0.65, { ...LEAP, x: STANCE - 0.1 }, 'out');
        this.key(i, from + 0.8, {});
        this.key(i, at, { ...m.hit, x: -0.7 }, 'in');
        this.key(i, at + 0.38, { ...m.after, x: -0.6 }, 'in');
        this.b.fit.push([i, at, at - 0.05, at + 0.45, bone, (m.gap ?? 0.1) + (o.reach ?? 0), m.own]);
      } else {
        this.key(i, at - m.lead * 0.45, { ...m.wind, x: STANCE + 0.05 });
        this.key(i, at, { ...m.hit, x: -0.6 }, 'in');
        this.key(i, at + 0.14, { ...(m.after ?? {}) }, 'out');
        this.key(i, at + (o.hold ?? 0.45), {});
        this.b.fit.push([i, at, at - 0.05, at + (o.hold ?? 0.45) + 0.01, bone, (m.gap ?? 0.1) + (o.reach ?? 0), m.own]);
      }
      this.cue(at - 0.2, { do: 'sfx', name: 'swing' });
    } else {
      const away = m.how === 'crown' || m.how === 'halo' ? at : at - 0.27; // when it leaves the hand
      this.key(i, from + (away - from) * 0.55, { ...m.wind });
      this.key(i, away, { ...m.hit }, 'in');
      this.key(i, at + (o.hold ?? 0.45), {});
      this.cue(away - 0.1, { do: 'sfx', name: m.how === 'cards' || m.how === 'die' || m.how === 'ball' ? 'swing' : 'rise' });
      this.missile(i, m, from, away, at, o.blocked ? 0.34 : 0.08);
    }
    this.key(i, at + (o.hold ?? 0.45) + 0.4, { ...g, x: STANCE });
    return foe;
  }

  private missile(i: number, m: Move, from: number, away: number, at: number, short: number) {
    const foe = 1 - i;
    let start: Vec | null = null, end: Vec | null = null;
    const path = (s: Show) => {
      start ??= m.how === 'bolt' && this.fig(i) === 'queen' ? s.tip(i, away)[0] : s.at(i, this.fig(i) === 'three' ? HAL : HAR, away, [0.1, 0.02, 0]);
      end ??= s.at(foe, CHE, at, [short, 0.22, 0]);
      const a = start, b = end;
      return (u: number) => { const p = V.mix(a, b, u); p[1] += Math.sin(clamp(u) * Math.PI) * 0.12; return p; };
    };
    const col = (s: Show) => this.colours(s, i);
    if (m.how === 'bolt') {
      this.fxFns.push((f, t, s) => {
        const { A, C } = col(s);
        const q = (t - away) / (at - away);
        if (q > -4 && q <= 0 && t > from) f.glow(this.fig(i) === 'queen' ? s.tip(i, t)[0] : s.at(i, HAL, t, [0.1, 0, 0]), 0.2 + 0.14 * smooth(from, away, t), A, smooth(from, away, t) * 0.9);
        if (q > 0 && q < 1.12) f.bolt(q, path(s), A, C, 0.22);
      });
    } else if (m.how === 'cards') {
      this.propFns.push((t, s) => {
        const L: Prop[] = [], p = path(s);
        for (let n = 0; n < 5; n++) {
          const u = (t - away - n * 0.012) / (at - away);
          if (u <= 0 || u >= 1) continue;
          const q = p(u), fan = Math.sin(u * 3.1) * (n - 2);
          q[1] += fan * 0.05;
          q[2] += fan * 0.12;
          L.push({ m: 'pcard', side: i, p: q, q: Q.mul(Q.ax([0, 0, 1], -1.2 * -mirror(i)), Q.ax([1, 0, 0], t * 38 + n)), s: 1.15, gain: 1.6 });
        }
        return L;
      });
    } else if (m.how === 'die') {
      this.propFns.push((t, s) => {
        const u = (t - away) / (at - away);
        if (t < from || u >= 1) return [];
        return [{ m: 'die', side: i, p: u < 0 ? s.at(i, HAR, t, [0.12, 0.06, 0]) : path(s)(u), q: spinQ(t * 1.6), s: smooth(from, from + 0.15, t) * 0.95, gain: 1.4 }];
      });
      this.fxFns.push((f, t, s) => { const u = (t - away) / (at - away); if (u > 0 && u < 1.1) f.bolt(u, path(s), col(s).C, col(s).A, 0.13); });
    } else if (m.how === 'ball') {
      // Four's bowling ball: held overhead between both hands, then a heavy arc that thuds and drops
      const held = (s: Show, t: number) => { const p = V.mix(s.at(i, HAR, t), s.at(i, HAL, t), 0.5); return [p[0], p[1] + 0.13, p[2]]; };
      let a: Vec | null = null, b: Vec | null = null;
      this.propFns.push((t, s) => {
        if (t < from || t > at + 0.75) return [];
        a ??= held(s, away);
        b ??= s.at(foe, CHE, at, [short + 0.12, 0.16, 0]);
        const u = (t - away) / (at - away);
        let p: Vec;
        if (u < 0) p = held(s, t);
        else if (u < 1) { p = V.mix(a, b, u); p[1] += Math.sin(u * Math.PI) * 0.2; }
        else { const f = t - at; p = [b[0] + mirror(i) * f * 0.7, Math.max(0.15, b[1] + 0.5 * f - 4.9 * f * f), b[2] + f * 0.3]; }
        return [{ m: 'ball', side: i, p, q: Q.ax([0, 0, 1], u > 0 ? mirror(i) * u * 4 : 0), s: smooth(from, from + 0.15, t) * (1 - smooth(at + 0.45, at + 0.75, t)), gain: 1.2 }];
      });
    } else {
      // from above: Ten's crown drops, Double-O's halos close in
      let spot: Vec | null = null;
      this.fxFns.push((f, t, s) => {
        if (t < from) return;
        const { A, C } = col(s);
        spot ??= s.at(foe, CHE, at);
        const z = spot, k = smooth(from, from + 0.25, t) * (1 - smooth(at + 0.5, at + 0.9, t));
        if (m.how === 'crown') {
          const y = lerp(3.2, 2.3, EASE.io(clamp((t - from) / (at - from)))) - 0.5 * EASE.in(clamp((t - at + 0.15) / 0.18));
          const P = (g: number, r: number, h: number) => [z[0] + Math.cos(g) * r, y + h, z[2] + Math.sin(g) * r];
          f.ring([z[0], y, z[2]], [0, 1, 0], 0.42, 0.022, C, k * 0.9);
          f.ring([z[0], y + 0.07, z[2]], [0, 1, 0], 0.43, 0.012, A, k * 0.8);
          for (let n = 0; n < 10; n++) {
            const g = n * 0.6283 + t * 0.4, tip = P(g + 0.314, 0.5, 0.36);
            f.line(P(g, 0.43, 0.07), tip, 0.014, C, k * 0.8, k);
            f.line(tip, P(g + 0.628, 0.43, 0.07), 0.014, C, k, k * 0.8);
            f.glow(tip, 0.07, C, k * 0.8);
          }
        } else {
          for (const n of [0, 1]) {
            const y = lerp(3.2, n ? 1.55 : 0.75, EASE.io(clamp((t - from - n * 0.1) / (at - from))));
            const dir = [0.1 * Math.sin(t * 2 + n), 1, 0.12];
            f.ring([z[0], y, z[2]], dir, 0.52 + 0.03 * Math.sin(t * 4 + n), 0.022, C, k);
            f.ring([z[0], y, z[2]], dir, 0.58, 0.007, A, k * 0.8);
          }
        }
        f.beam(z, 0.46, 3.4, C, smooth(at - 0.05, at + 0.1, t) * (1 - smooth(at + 0.4, at + 1, t)) * 0.65, t);
      });
    }
  }
  /** Side colours are set by the theme on the finished battle. */
  colours: (s: Show, i: number) => { A: Vec; C: Vec } = () => ({ A: [1, 1, 1], C: [1, 1, 1] });

  brace(i: number, at: number) {
    this.key(i, at - 0.3, {});
    this.key(i, at - 0.06, { ...block(this.fig(i)) }, 'out');
    this.key(i, at + 0.12, { x: STANCE - 0.1 }, 'out');
    this.key(i, at + 0.5, {});
    this.key(i, at + 0.8, { ...guard(this.fig(i)), x: STANCE });
  }

  /** The blow that decides it: the loser breaks apart, the winner celebrates. */
  finish(win: number, at: number) {
    const lose = 1 - win, m = this.move(win), above = m.how === 'crown' || m.how === 'halo';
    this.key(lose, at - 0.02, {});
    this.strike(win, at);
    this.key(lose, at + 0.16, above ? KNEEL : { ...HURT, x: STANCE - 0.2 }, 'out');
    this.key(lose, at + 2, {});
    this.key(win, at + 1.3, { ...VICTORY[this.fig(win)], x: STANCE + 0.05 });
    const zone: Battle['hit'] = (s) => s.at(lose, m.slap ? HEA : CHE, at, [0.05, m.slap ? 0.1 : 0.2, 0]);
    Object.assign(this.b, { win, lose, hitAt: at, breakAt: at + 0.24, hit: zone, push: above ? 0.25 : 1, blow: above ? 0.9 : 1.4, spin: m.slap ? 2 : 0.6, trail: [win] });
    if (above) this.flash(at, (s) => { const p = s.at(lose, CHE, at); return [p[0], 0.06, p[2]]; }, 2.6, 2.4);
    else this.flash(at, zone, 3.2, 1.8);
    if (!this.quick) this.b.slow.push([at - 0.08, at + 0.35, 0.5]);
    this.cue(at, { do: 'sfx', name: m.slap ? 'slap' : 'clash' });
    this.cue(at + 0.24, { do: 'sfx', name: 'dissolve' });
    const k = mirror(win);
    this.cam(at - 0.4, [-0.4 * k, 1.35, 4.9], [0, 1.05, 0]);
    this.cam(at + 0.3, [-0.5 * k, 1.25, 4.7], [-0.1 * k, 1.05, 0]);
    this.cam(at + 1.6, [0.3 * k, 1.2, 4.5], [0.3 * k, 1.05, 0]);
  }

  throwDice(result: ClashResult): number {
    const T = this.t + 0.3;
    let last = T;
    const sides = [result.attacker, result.defender];
    sides.forEach((s, i) => {
      if (!s.rolls.length) return;
      // a 4's Low Ball: its owner bowls the ball, and the target's die pops out
      const bowled = s.rolls.some((r) => r.die === 'low');
      if (bowled) this.bowl(1 - i, T);
      else {
        this.key(i, T - 0.3, {});
        this.key(i, T - 0.08, { rh: [0.1, 0.95, 0.42], cy: -0.2 });
        this.key(i, T + 0.12, { rh: [0.42, 1.56, 0.3], cy: 0.1, hp: -0.1 }, 'out');
        this.key(i, T + 0.6, { ...guard(this.fig(i)), x: STANCE, hp: 0.1 });
      }
      const n = s.rolls.length;
      s.rolls.forEach((r, k) => {
        const t0 = T + (bowled ? 0.45 : 0.1) + k * 0.06, t1 = t0 + 0.8, z = mirror(i);
        const x = n === 1 ? 0.66 : 0.24 + k * (n > 3 ? 0.27 : 0.4);
        const spot = [z * x, 0.13, 1.05 + (n > 3 ? (k % 2) * 0.16 : 0)];
        const m = DIE_MODEL[r.die];
        const end = m === 'die' ? pip(r.value, z * 0.2) : m === 'cube' ? Q.mul(Q.ax([1, 0, 0], 0.4), Q.ax([0, 1, 0], 0.5)) : undefined;
        let from: Vec | null = null;
        this.propFns.push((t, s2) => {
          from ??= bowled ? s2.at(i, CHE, t0, [0.2, 0.6, 0.2]) : s2.at(i, HAR, t0, [0.1, 0.06, 0]);
          return [toss(m, i, t, t0, t1, from, spot, k + 1, end)];
        });
        this.b.rolls.push({ side: i, at: t1 - 0.05, text: String(r.value), p: () => [spot[0], 0.46, spot[2]] });
        this.cue(t1 - 0.36, { do: 'sfx', name: 'bounce' });
        this.cue(t1, { do: 'sfx', name: 'dieLand' });
        last = Math.max(last, t1);
      });
      if (bowled) this.side[i].size = (t) => 1 - 0.28 * smooth(last - 0.1, last + 0.25, t);
    });
    this.cue(T, { do: 'sfx', name: 'dice' });
    return last + 0.12;
  }

  /** Four rolls a bowling ball at the other fighter's feet: from the chest, down and out in front with both hands. */
  private bowl(who: number, T: number) {
    const foe = 1 - who, z = mirror(foe);
    const t0 = T + 0.1, t1 = t0 + 0.4;
    this.key(who, T - 0.3, {});
    this.key(who, T - 0.08, { rh: [0.4, 1.34, 0.16], lh: [0.4, 1.34, -0.16], re: [-0.2, -0.4, 1], le: [-0.2, -0.4, -1], cy: 0, pit: 0.05, h: 0.86, w: [1, 0.3, 0] });
    this.key(who, t0, { rh: [0.66, 0.5, 0.16], lh: [0.66, 0.5, -0.16], re: [-0.3, 0.2, 1], le: [-0.3, 0.2, -1], cy: 0, pit: 0.55, cp: 0.12, h: 0.68, hp: -0.4, wide: 2 }, 'in');
    this.key(who, t0 + 0.6, { ...guard(this.fig(who)), x: STANCE });
    this.key(foe, t1 - 0.1, {});
    this.key(foe, t1 + 0.08, { h: 0.8, cp: 0.25, hp: 0.3, rh: [0.2, 1.4, 0.55], lh: [0.2, 1.4, -0.55] }, 'out');
    this.key(foe, t1 + 0.6, { ...guard(this.fig(foe)), x: STANCE });
    let a: Vec | null = null;
    this.propFns.push((t, s) => {
      if (t < T - 0.3) return [];
      const held = (x: number) => { const p = V.mix(s.at(who, HAR, x), s.at(who, HAL, x), 0.5); return [p[0] + 0.12 * z, p[1], p[2]]; };
      if (t < t0) return [{ m: 'ball', side: who, p: held(t), s: smooth(T - 0.3, T - 0.1, t), gain: 1.1 }];
      a ??= held(t0);
      const u = (t - t0) / (t1 - t0), x = lerp(a[0], z * 0.95, u), out = Math.abs(x);
      if (z * x > 0 && out > 2.8) return [];
      return [{ m: 'ball', side: who, p: [x, Math.max(0.15, lerp(a[1], 0.15, Math.min(1, u * 3))), lerp(a[2], 0.06, clamp(u))], q: Q.ax([0, 0, 1], -(x - a[0]) / 0.15), s: 1 - (z * x > 0 ? smooth(2.3, 2.8, out) : 0), gain: 1.3 }];
    });
    this.flash(t1, [z * 0.95, 0.15, 0.06], 2, 1.3, '#ffe9c8');
    this.cue(t1, { do: 'sfx', name: 'parry' });
  }

  /** Signature powers that were really active in this battle. */
  private powers(r: ClashResult): number {
    const t = this.t, sides = [r.attacker, r.defender];
    let extra = 0;
    sides.forEach((s, i) => {
      const fig = this.fig(i);
      if (s.stripped) {
        const at = t + 0.32;
        this.side[i].drain = (x) => 0.85 * smooth(at, at + 0.35, x);
        if (this.fig(1 - i) === 'seven') {
          this.key(1 - i, t + 0.02, {});
          this.key(1 - i, t + 0.18, { rh: [0.24, 1.54, 0.34], lh: [0.36, 1.36, -0.2] });
          this.key(1 - i, at, { h: 0.92, rh: [0.3, 1.0, 0.34], hp: 0.1 }, 'in');
          this.key(1 - i, at + 0.35, { ...guard('seven'), x: STANCE });
          this.flash(at, (sh) => { const p = sh.at(1 - i, HAR, at); return [p[0], 0.04, p[2]]; }, 1.4, 3.2, '#dfe3ee');
          this.cue(at, { do: 'sfx', name: 'm-7' });
          extra = 0.4;
        }
      }
      if (!s.ability) return;
      if (s.card.rank !== '7' && s.card.rank !== '6' && !(r.zeroCard && i === 0)) this.cue(t + 0.1, { do: 'sfx', name: `m-${s.card.rank}` as Sfx });
      if (fig === 'two') this.b.twin = { side: i, from: t + 0.2, dx: -0.72, dz: -0.7 };
    });
    if (r.reverse) {
      const who = r.attacker.ability && (r.attacker.card.rank === '5' || r.attacker.card.rank === '3') ? 0 : 1;
      const end = t + 2.1;
      this.fxFns.push((f, x, s) => { const c = this.colours(s, who); reverse(f, x, t + 0.1, end, [0, 1.45, -0.7], c.A, c.C, 0.95); });
    }
    if (r.zeroCard) {
      this.side[0].charge = (x) => smooth(t, t + 0.6, x) * (1 - smooth(t + 3, t + 4, x)) * 1.4;
      this.cue(t + 0.05, { do: 'sfx', name: 'm-0' });
      this.fxFns.push((f, x, s) => {
        const k = smooth(t, t + 0.6, x) * (1 - smooth(t + 2.6, t + 3.4, x));
        if (k <= 0) return;
        const c = this.colours(s, 0), p = s.at(0, CHE, x);
        for (let n = 0; n < 24; n++) {
          const g = n * 2.4 + x, u = (n * 0.137 + x * 0.9) % 1, q = [p[0] + Math.cos(g) * 0.3, p[1] - 0.9 + u * 1.7, p[2] + Math.sin(g) * 0.3];
          f.line(q, [q[0], q[1] + 0.22, q[2]], 0.009, c.C, k * 0.6 * Math.sin(u * 3.14), 0);
        }
        f.glow(p, 0.8, c.A, k * 0.28);
      });
    }
    return extra;
  }

  clash(r: ClashResult) {
    if (!this.keys[1].length) this.squareUp();
    this.cue(this.t, { do: 'clash', result: r });
    if (this.slapped) {
      // the slap game already decided it: one blow, no dice
      this.cue(this.t, { do: 'values' });
      const at = this.t + this.move(r.outcome === 'win' ? 0 : 1).lead + 0.1;
      this.finish(r.outcome === 'win' ? 0 : 1, at);
      this.t = at + 0.24;
      return;
    }
    this.t += this.powers(r);
    if (r.outcome === 'void') return this.nineLives();
    const win = r.outcome === 'win' ? 0 : r.outcome === 'lose' ? 1 : null;
    let shown: number;
    if (r.attacker.rolls.length + r.defender.rolls.length > 0) shown = this.throwDice(r);
    else if (!this.quick && !r.autoWin && !this.move(0).leap) {
      const at = this.t + this.move(0).lead + 0.1;
      this.brace(1, at);
      this.strike(0, at, { reach: 0.32, hold: 0.2, blocked: true });
      const m = this.move(0);
      this.flash(at, (s) => (m.how === 'touch' && m.own !== CHE ? s.tip(0, at)[0] : s.at(1, CHE, at, [0.34, 0.22, 0])), 1.9, undefined, '#ffe9c8');
      this.cue(at, { do: 'sfx', name: 'parry' });
      shown = at + 0.4;
    } else shown = this.t + 0.3;
    this.cue(shown, { do: 'values' });
    if (win === null) {
      const at = shown + 0.95;
      for (const i of [0, 1]) {
        const m = this.move(i), lead = 0.42;
        this.key(i, at - lead, {});
        this.key(i, at - 0.2, { ...m.wind });
        this.key(i, at, { ...m.hit, ly: 0, h: Math.min(0.9, (m.hit.h as number) ?? 0.9), x: m.how === 'touch' ? -0.82 : STANCE }, 'in');
        this.key(i, at + 0.18, { x: -1.0 }, 'out');
        this.key(i, at + 0.7, { ...guard(this.fig(i)), x: STANCE });
      }
      this.flash(at, [0, 1.35, 0.05], 3, 1.8);
      this.cue(at, { do: 'sfx', name: 'clash' });
      this.cam(at, [0.3, 1.35, 4.9], [0, 1.05, 0]);
      this.t = at + 0.2;
    } else {
      const at = shown + 0.45 + this.move(win).lead;
      this.finish(win, at);
      this.t = at + 0.24;
    }
  }

  /** Nine: nine shields open like cat's eyes and the battle is void. */
  private nineLives() {
    const at = this.t + this.move(0).lead + 0.35;
    this.brace(1, at);
    this.strike(0, at, { reach: 0.52, hold: 0.25, blocked: true });
    this.flash(at, (s) => s.at(1, CHE, at, [0.5, 0.1, 0]), 3, 1.9);
    this.cue(at - 0.5, { do: 'sfx', name: 'm-9' });
    this.cue(at, { do: 'sfx', name: 'parry' });
    this.cue(at, { do: 'values' });
    let c: Vec | null = null;
    this.fxFns.push((f, t, s) => {
      const k = smooth(at - 0.6, at - 0.25, t) * (1 - smooth(at + 0.7, at + 1.2, t));
      if (k <= 0) return;
      c ??= s.at(1, CHE, at);
      const col = this.colours(s, 1), hot = t > at ? Math.exp(-(t - at) * 3) : 0;
      for (let n = 0; n < 9; n++) {
        const a = (n % 3) - 1, b = Math.floor(n / 3) - 1, open = smooth(at - 0.6 + n * 0.03, at - 0.45 + n * 0.03, t);
        const p = [c[0] - 0.52 + a * 0.25 + 0.05 * b * b, 1.14 + b * 0.36, c[2] + a * 0.42], alpha = k * open * (0.75 + hot);
        let up: Vec | null = null, lo: Vec | null = null;
        for (let j = 0; j <= 10; j++) {
          const u = (j / 10) * 2 - 1, y = 0.085 * (1 - u * u) * lerp(0.3, 1, open), q = [p[0] + u * 0.123, 0, p[2] + u * 0.0855];
          const U = [q[0], p[1] + y, q[2]], L = [q[0], p[1] - y, q[2]];
          if (up && lo) { f.line(up, U, 0.009, col.C, alpha, alpha); f.line(lo, L, 0.009, col.C, alpha, alpha); }
          up = U;
          lo = L;
        }
        f.line([p[0], p[1] + 0.078, p[2]], [p[0], p[1] - 0.078, p[2]], 0.016, col.C, alpha, alpha);
        f.glow(p, 0.15, col.A, alpha * 0.35);
      }
    });
    this.side[0].sinkAt = at + 0.75;
    this.side[1].sinkAt = at + 1.0;
    this.side[1].backAt = at + 1.9;
    this.t = at + 0.3;
  }

  redirect(names: string[], e: Extract<GameEvent, { type: 'redirect' }>) {
    if (!this.keys[1].length) this.squareUp();
    const at = this.t + this.move(0).lead + 0.1, six = this.d !== null;
    this.banner(this.t + 0.2, `FLIP! ${names[e.fromId]} redirects to ${names[e.toId]}`, 'redirect', 1.6);
    this.strike(0, at, { reach: 0.45, hold: 0.2, blocked: true });
    if (six) {
      this.key(1, at - 0.3, {});
      this.key(1, at - 0.05, { lh: [0.44, 1.26, -0.02], sn: [1, 0.05, 0.1], h: 0.84 });
      this.key(1, at + 0.1, { lh: [0.4, 1.34, 0.02], sn: [0.55, 0.15, -0.9], cy: 0.28, yaw: -0.4 }, 'out');
      this.key(1, at + 0.55, {});
      this.key(1, at + 0.95, { ...guard(this.fig(1)), x: STANCE });
      this.side[1].sinkAt = at + 0.85;
    }
    this.cue(at, { do: 'sfx', name: 'm-6' });
    this.flash(at, (s) => s.at(1, OFF, at, [0.05, 0, 0]), 2.6);
    this.b.extra.push({ rank: '', suit: '', p: [0, 0.012, -1.25], from: this.t, flipAt: 1e3, slide: [0, 0, -0.6], glow: (t) => 0.3 * smooth(at + 0.45, at + 0.6, t) });
    let m: Vec | null = null;
    this.fxFns.push((f, t, s) => {
      if (t < at - 0.2) return;
      m ??= s.at(1, OFF, at, [0.05, 0, 0]);
      const o = m, z = this.colours(s, 1);
      reverse(f, t, at - 0.2, at + 0.7, V.add(o, [0, 0, 0.02]), z.A, z.C, 0.42);
      f.bolt((t - at) / 0.5, (u) => { const p = V.mix(o, [0, 0.06, -1.25], u); p[1] += Math.sin(u * 3.14) * 0.7; return p; }, z.A, z.C, 0.26);
      f.beam([0, 0, -1.25], 0.42, 1.5, z.C, smooth(at + 0.45, at + 0.65, t) * 0.5, t);
    });
    this.cam(at, [-0.3, 1.8, 5.2], [0, 0.95, -0.1]);
    this.cam(at + 0.9, [0, 2.1, 5.3], [0, 0.8, -0.3]);
    this.t = at + 1.75;
  }

  slapStart() {
    if (!this.keys[1].length) this.squareUp();
    const jack = this.a.card.rank === 'J' && !this.a.zero ? 0 : 1, at = this.t + this.move(jack).lead + 0.1;
    this.brace(1 - jack, at);
    this.strike(jack, at, { reach: 0.2, hold: 0.25 });
    this.flash(at, (s) => s.at(jack, HAR, at, [0.15, 0, 0]), 2.8, 1.8, '#fff2d8');
    this.cue(at, { do: 'sfx', name: 'slap' });
    this.banner(at + 0.1, 'SLAP JACK!', 'slap', 1.2);
    this.cam(at, [0.3, 1.35, 4.9], [0, 1.05, 0]);
    this.t = at + 1.3;
  }

  slap(names: string[], e: Extract<GameEvent, { type: 'slap' }>) {
    if (!this.keys[1].length) this.squareUp();
    this.slapped = true;
    this.banner(this.t, `SLAP! ${names[e.winnerId]} wins${e.falseSlap ? ' (false slap)' : ''}`, 'slap', 1.3);
  }

  /** The King gets a second swing: a full turn with the sword before the next card is revealed. */
  kingSwing() {
    const t = this.t;
    this.banner(t + 0.1, 'BIG SWING!', 'swing', 1.0);
    this.cue(t + 0.1, { do: 'sfx', name: 'm-K' });
    const g = guard(this.fig(0));
    this.key(0, t, { ...g, x: STANCE });
    this.key(0, t + 0.3, { rh: [0.1, 1.5, 0.44], w: [-0.5, 0.28, 1], cy: -0.6, h: 0.9 });
    this.key(0, t + 0.52, { rh: [0.46, 1.4, 0.02], w: [1, 0.1, 0], cy: 0.1, pit: 0.12, x: STANCE + 0.2, wide: 2 }, 'in');
    this.key(0, t + 0.68, { rh: [0.32, 1.4, -0.24], w: [0.1, 0.2, -1], cy: 0.62 }, 'out');
    this.key(0, t + 1.1, { ...g, x: STANCE });
    this.fxFns.push((f, x, s) => {
      const u = (x - t - 0.45) / 0.6;
      if (u > 0 && u < 1) f.ring([STANCE, 1.2, 0], [0.1, 1, 0], 0.5 + u * 1.4, 0.02, this.colours(s, 0).C, (1 - u) * 0.8);
    });
    this.t = t + 1.0;
  }

  outcome(e: Extract<GameEvent, { type: 'outcome' }>) {
    const kind: ResultKind = e.fullDefense ? 'fullDefense' : e.war && e.outcome === 'win' ? 'warWin' : e.war && e.outcome === 'lose' ? 'warLose' : e.outcome;
    const t = this.t;
    this.cue(t, { do: 'result', kind });
    if (kind === 'warWin') {
      this.cue(t, { do: 'sfx', name: 'war' });
      this.cue(t + 0.25, { do: 'sfx', name: 'win' });
    } else this.cue(t, { do: 'sfx', name: kind === 'warLose' ? 'lose' : kind });
    if (kind === 'fullDefense') {
      this.side[0].drain = (x) => 0.9 * smooth(t, t + 0.4, x);
      this.side[0].sinkAt = t + 0.5;
      this.banner(t, 'FULL DEFENSE', 'shield', 1.4);
      this.key(1, t, {});
      this.key(1, t + 0.6, { ...VICTORY[this.fig(1)], x: STANCE });
      this.t = t + 1.4;
    } else this.t = t + (kind === 'tie' ? 0.65 : kind === 'warWin' || kind === 'warLose' ? 1.5 : kind === 'void' ? 1.7 : 1.15);
  }

  war(depth: number) {
    const t = this.t;
    this.cue(t, { do: 'war', depth });
    this.banner(t, `WAR! ×${depth}`, 'war', 1.1);
    this.cue(t, { do: 'sfx', name: 'war' });
    this.cue(t, { do: 'shake' });
    this.t = t + 1.1;
  }

  score(e: Extract<GameEvent, { type: 'score' }>) {
    this.cue(this.t, { do: 'score', pid: e.playerId, points: e.points, side: this.sideOf(e.playerId) });
    this.cue(this.t, { do: 'sfx', name: 'score' });
    this.t += 0.85;
  }

  note(text: string, kind: string, name: Sfx, hold: number) {
    this.banner(this.t, text, kind, hold);
    this.cue(this.t, { do: 'sfx', name });
    this.t += hold;
  }

  build(): Duel {
    const len = this.t + 0.15;
    const sides = [0, 1].map((i): BattleSide => {
      const f = this.fighter(i), fig = this.fig(i);
      const c = !f ? { rank: '', suit: '' } : f.zero ? { ...face(f.zero) } : face(f.card);
      return { fig, ...c, flipAt: 1e3, riseAt: 1e3, A: [1, 1, 1], C: [1, 1, 1], ...this.side[i] };
    }) as [BattleSide, BattleSide];
    this.colours = (_s, i) => sides[i];
    const tracks = [0, 1].map((i) => {
      const fig = this.fig(i), stood = (sides[i].riseAt ?? 0) < 0;
      // figures whose resting pose is their guard with the feet together
      const rest = REST[fig] ?? (fig === 'three' || fig === 'seven' || fig === 'zero' || fig === 'angel' ? { ...G[fig], wide: 0 } : {});
      const start: Pose = stood ? { ...guard(fig), x: STANCE } : { x: HOME, ...ST, ...rest };
      return new Track([[-20, {}], ...this.keys[i]], start);
    }) as [Track, Track];
    const { propFns, fxFns } = this;
    this.cues.sort((x, y) => x.t - y.t);
    return {
      attacker: this.a, defender: this.d, shownAt: this.shownAt, cues: this.cues,
      battle: {
        ...this.b, len, sides, tracks, models: PROPS,
        props: (t, s) => propFns.flatMap((p) => p(t, s)),
        fx: (f: FxKit, t, s) => { for (const x of fxFns) x(f, t, s); },
      },
    };
  }
}
/** Script → duels, played one after the other. */
export function compile(script: GameEvent[], o: DuelOptions): Duel[] {
  const out: Duel[] = [], quick = !!o.quick, r = o.resume;
  let b: Builder | null = null;
  const flush = () => { if (b) out.push(b.build()); b = null; };
  if (r) {
    b = new Builder({ card: r.attackCard, zero: r.zeroCard, pid: r.attackerId }, true, quick);
    if (r.defCard) b.enterDefender({ card: r.defCard, zero: null, pid: r.defenderId }, true);
    b.t = 0.25;
  }
  for (const e of script) {
    if (e.type === 'attack') {
      flush();
      b = new Builder({ card: e.card, zero: e.zeroCard, pid: e.attackerId }, false, quick);
      continue;
    }
    const cur: Builder | null = b as Builder | null;
    if (!cur) continue;
    switch (e.type) {
      case 'reveal': {
        let into = cur;
        if (cur.d || cur.keys[1].length) {
          // a new opponent for the same attacker
          const a = cur.a;
          flush();
          into = new Builder(a, true, quick);
          into.t = 0.2;
          b = into;
        }
        into.enterDefender({ card: e.card, zero: null, pid: e.playerId }, false);
        break;
      }
      case 'redirect': cur.redirect(o.names, e); break;
      case 'slapStart': cur.slapStart(); break;
      case 'slap': cur.slap(o.names, e); break;
      case 'clash': cur.clash(e.result); break;
      case 'outcome': cur.outcome(e); break;
      case 'war': cur.war(e.depth); break;
      case 'score': cur.score(e); break;
      case 'kingSwing': {
        let into = cur;
        if (cur.d) {
          const a = cur.a;
          flush();
          b = into = new Builder(a, true, quick);
        }
        into.kingSwing();
        break;
      }
      case 'queenSwitch': cur.note(`SWITCH! ${o.names[e.playerId]} swaps hand ↔ row`, 'switch', 'switch', 1.2); break;
      case 'reshuffleDiscard': cur.note('Discard pile reshuffled', 'info', 'reshuffle', 0.9); break;
    }
  }
  flush();
  return out;
}
