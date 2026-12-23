// The Jester guide as a small live hologram: one fighter on the battle stage, filmed from close by.
import type { Card } from '../engine/types';
import { FIGURE, guard, VICTORY } from './moves';
import { HAL, HAR } from './rig.js';
import { REST, spinQ, Track, type Key, type Pose, type Prop, type Show, type Vec } from './show.js';
import type { Battle, BattleSide } from './types';

export type PortraitPose = 'idle' | 'win';

/** Models to have ready before a portrait can be drawn. */
export const PORTRAIT_FIGURES = [FIGURE.JESTER];

// The breathing in Track.at has a period of 2π / 2.1 s; whole periods make the loop seamless.
const LOOP = (4 * 2 * Math.PI) / 2.1;

class Loop extends Track {
  at(t: number) {
    return super.at(((t % LOOP) + LOOP) % LOOP);
  }
}

const TOSS = 0.62; // seconds a die is in the air

/** Three dice going round between the hands. */
function juggle(t: number, s: Show): Prop[] {
  return [0, 1, 2].map((n) => {
    const u = t / TOSS + (n * 2) / 3;
    const hop = Math.floor(u), k = u - hop;
    const [from, to] = hop % 2 ? [HAL, HAR] : [HAR, HAL];
    const a = s.at(0, from, t, [0.06, 0.06, 0]), b = s.at(0, to, t, [0.06, 0.06, 0]);
    const p: Vec = [0, 1, 2].map((c) => a[c] + (b[c] - a[c]) * k);
    p[1] += 4 * 0.28 * k * (1 - k);
    return { m: 'die', side: 0, p, q: spinQ(t * 0.8, n), s: 0.5, gain: 1.2 };
  });
}

/** A battle in which nobody fights: the Jester stands there for good and the other side never appears. */
export function portrait(pose: PortraitPose): Battle {
  const win = pose === 'win';
  const stand: Pose = { ...guard(FIGURE.JESTER), wide: 0, yaw: -1, hy: -0.35, h: 0.962 };
  const rest: Pose = win ? { ...stand, ...VICTORY[FIGURE.JESTER] } : { ...stand, ...REST[FIGURE.JESTER], cy: 0 };
  const keys: Key[] = win
    ? [[0, rest], [1.5, { hr: -0.12, h: 0.95 }], [3, rest], [4.5, { hr: -0.12, h: 0.95 }], [6, rest], [7.5, { hr: -0.12, h: 0.95 }], [9, rest], [10.5, { hr: -0.12, h: 0.95 }], [LOOP, rest]]
    : [[0, rest], [2.2, rest], [3, { hr: -0.14, hy: -0.15 }], [5.4, {}], [6.2, { hr: 0.16, hy: -0.5, cy: 0.1 }], [8.6, {}], [9.4, rest], [LOOP, rest]];
  const side = (suit: Card['suit'] | '', riseAt: number): BattleSide => ({ fig: FIGURE.JESTER, rank: 'JESTER', suit: suit ?? '', flipAt: riseAt, riseAt, A: [1, 1, 1], C: [1, 1, 1] });
  const never = 1e9;
  return {
    len: never, sides: [side('', -20), side('', never)], tracks: [new Loop(keys, rest), new Track([[0, {}]], rest)],
    lose: null, win: 0, hitAt: never, breakAt: never, hit: [0, 0, 0], push: 0, blow: 0, spin: 0,
    slow: [], clashes: [], trail: [], extra: [], models: ['die'], fit: [], rolls: [],
    cam: [win ? [0, [-1.15, 1.6, 2.35], [-1.8, 1.46, 0]] : [0, [-1.05, 1.6, 2.05], [-1.68, 1.48, 0]]],
    props: (t, s) => (win ? [] : juggle(t, s)),
    fx: () => {},
  };
}

/** Narrow lens: the figure fills the little frame without looking stretched. */
export const PORTRAIT_FOV = 0.5;
