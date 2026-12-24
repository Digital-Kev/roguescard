// How each fighter attacks, guards and celebrates.
import type { Rank } from '../engine/types';
import { CHE, HAR, HEA } from './rig.js';
import { BASE, G, type Pose } from './show.js';

export const FIGURE: Record<Rank, string> = {
  JESTER: 'jester', A: 'ace', K: 'king', Q: 'queen', J: 'jack', '10': 'ten', '9': 'nine', '8': 'eight', '7': 'seven',
  '6': 'six', '5': 'five', '4': 'four', '3': 'three', '2': 'two', '1': 'one', '0': 'zero', '00': 'angel',
};
export const FIGURES = Object.values(FIGURE);
export const PROPS = ['die', 'd20', 'd8', 'cube', 'ball', 'pcard'];

/** A full guard pose: resets everything a move may have changed, except where the fighter stands. */
export function guard(fig: string): Pose {
  const pose: Pose = { ...BASE, wide: 1, ...G[fig] };
  delete pose.x;
  delete pose.flip;
  return pose;
}

export interface Move {
  /** touch = the fighter reaches the target; the others strike from a distance. */
  how: 'touch' | 'bolt' | 'cards' | 'die' | 'ball' | 'crown' | 'halo';
  /** Seconds from the start of the wind-up to the blow. */
  lead: number;
  wind: Pose;
  hit: Pose;
  after?: Pose;
  /** touch only: target bone, distance left, and the striker's own bone (its weapon tip when left out). */
  bone?: number;
  gap?: number;
  own?: number;
  slap?: boolean;
  /** Leaps instead of stepping in. */
  leap?: boolean;
}

const swordUp: Pose = { h: 0.95, rh: [0.02, 1.74, 0.34], re: [0, 0.1, 1], w: [-0.45, 1, 0.12], lh: [0.12, 1.3, -0.4], cp: -0.1, cy: -0.28, hp: 0 };
const swordDown: Pose = { h: 0.86, rh: [0.44, 1.36, 0.12], re: [-0.4, -0.6, 0.9], w: [1, 0.12, -0.02], cy: 0.3, pit: 0.2, cp: 0.08, wide: 2 };
const drawBack: Pose = { h: 0.85, rh: [-0.27, 1.24, 0.36], w: [1, 0.04, -0.12], cy: -0.42, yaw: -0.6, pit: -0.03, lh: [0.38, 1.24, -0.1] };
const lunge: Pose = { h: 0.79, rh: [0.5, 1.28, 0.1], w: [1, 0.03, -0.01], cy: 0.48, yaw: -0.32, pit: 0.24, lh: [0.02, 1.08, -0.38], sn: [0.7, 0, -0.5], wide: 2 };

export const MOVES: Record<string, Move> = {
  ace: { how: 'touch', lead: 0.44, wind: drawBack, hit: { ...lunge, h: 0.775, hp: -0.05 }, bone: CHE, gap: 0.1 },
  king: {
    how: 'touch', lead: 0.5, bone: CHE, gap: 0.14,
    wind: { h: 0.965, rh: [0.02, 1.83, 0.14], re: [0.3, 0.1, 1], le: [0.6, 0.1, -0.9], w: [-0.8, 0.5, 0.12], pit: -0.1, cp: -0.16, yaw: -0.35 },
    hit: { h: 0.86, rh: [0.45, 1.42, 0.06], re: [-0.4, -0.6, 0.9], le: [-0.4, -0.7, -0.7], w: [1, 0.12, -0.03], pit: 0.24, cp: 0.16, yaw: -0.25, wide: 2 },
  },
  queen: {
    how: 'bolt', lead: 0.62,
    wind: { rh: [0.06, 1.45, 0.4], re: [-0.4, -0.3, 1], w: [-0.15, 1, 0.2], cy: -0.4, lh: [0.44, 1.24, -0.14], cp: -0.08 },
    hit: { rh: [0.42, 1.32, 0.16], w: [0.86, 0.52, -0.02], cy: 0.3, cp: 0.1, pit: 0.07, lh: [0.05, 1.1, -0.42] },
  },
  jester: {
    how: 'die', lead: 0.62,
    wind: { rh: [-0.3, 1.46, 0.4], re: [-0.7, 0.2, 0.7], w: [0, 1, 0.2], cy: -0.5, h: 0.92 },
    hit: { rh: [0.56, 1.42, 0.1], cy: 0.42, pit: 0.16, lh: [0.05, 1.1, -0.4], wide: 2 },
  },
  jack: {
    how: 'touch', lead: 0.46, bone: HEA, gap: 0.02, slap: true,
    wind: { h: 0.95, yaw: -0.62, cy: -0.62, rh: [-0.12, 1.5, 0.66], re: [-0.4, -0.3, 1], w: [0, 1, 0], hp: 0 },
    hit: { h: 0.97, yaw: -0.4, cy: 0.28, rh: [0.55, 1.6, 0.16], w: [0, 1, 0], pit: 0.08, wide: 2 },
    after: { rh: [0.42, 1.52, -0.34], cy: 0.85 },
  },
  ten: {
    how: 'crown', lead: 0.75,
    wind: { h: 0.965, rh: [0.12, 1.92, 0.22], re: [-0.2, -0.3, 1], w: [0.05, 1, 0.05], cp: -0.1, hp: -0.2, lh: [0.3, 1.0, -0.28], sn: [0.8, 0, 0.6] },
    hit: { rh: [0.58, 1.32, 0.14], w: [0.92, 0.3, 0], cp: 0.1, hp: 0, pit: 0.1, cy: 0.25, wide: 2 },
  },
  nine: {
    how: 'touch', lead: 0.42, bone: CHE, gap: 0.1, own: HAR,
    wind: { h: 0.72, rh: [-0.18, 1.3, 0.5], re: [-0.6, 0.3, 0.8], cy: -0.5, pit: 0.24, lh: [0.36, 0.95, -0.24] },
    hit: { h: 0.86, rh: [0.55, 1.34, 0.08], cy: 0.5, pit: 0.34, lh: [0.05, 1.1, -0.45], wide: 2 },
    after: { rh: [0.42, 1.05, -0.2], cy: 0.7 },
  },
  eight: {
    how: 'cards', lead: 0.6,
    wind: { rh: [0.3, 1.3, -0.02], re: [-0.4, -0.8, 0.8], w: [0.2, 1, 0.2], cy: -0.5, h: 0.88 },
    hit: { rh: [0.6, 1.4, 0.3], cy: 0.45, w: [0, 1, 0.3], pit: 0.12, wide: 2 },
  },
  seven: {
    how: 'touch', lead: 0.46, bone: CHE, gap: 0.12,
    wind: { rh: [-0.05, 1.2, 0.38], w: [1, 0.12, -0.05], cy: -0.4, h: 0.9 },
    hit: { rh: [0.42, 1.3, 0.16], w: [1, 0.06, -0.04], cy: 0.35, pit: 0.16, wide: 2 },
  },
  six: { how: 'touch', lead: 0.44, wind: { ...drawBack, h: 0.84 }, hit: lunge, bone: CHE, gap: 0.1 },
  five: { how: 'touch', lead: 0.46, wind: swordUp, hit: swordDown, bone: CHE, gap: 0.1 },
  four: {
    // heaves his bowling ball from overhead with both hands; his feet stay where they are
    how: 'ball', lead: 0.72,
    wind: { h: 0.9, yaw: -0.3, pit: -0.05, cy: 0, cp: -0.06, hp: -0.08, rh: [0.02, 1.74, 0.17], lh: [0.02, 1.74, -0.17], re: [-0.2, 0.2, 1], le: [-0.2, 0.2, -1], w: [0.2, 1, 0] },
    hit: { h: 0.87, yaw: -0.3, pit: 0.14, cy: 0, cp: 0.08, hp: 0, rh: [0.5, 1.42, 0.16], lh: [0.5, 1.42, -0.16], re: [-0.2, -0.4, 1], le: [-0.2, -0.4, -1], w: [1, 0.3, 0] },
  },
  three: {
    how: 'bolt', lead: 0.62,
    wind: { rh: [0.26, 1.2, 0.32], lh: [0.18, 1.6, -0.36], cp: -0.08, hp: -0.05 },
    hit: { lh: [0.52, 1.36, -0.12], lw: [0, 1, -0.1], cy: -0.1, cp: 0.06, rh: [0.2, 1.0, 0.4] },
  },
  two: { how: 'touch', lead: 0.44, wind: swordUp, hit: swordDown, bone: CHE, gap: 0.1 },
  one: { how: 'touch', lead: 0.44, wind: { ...swordUp, lh: [0.36, 1.16, -0.12] }, hit: { ...swordDown, lh: [0.1, 1.1, -0.36] }, bone: CHE, gap: 0.12 },
  zero: {
    how: 'touch', lead: 1.1, leap: true, bone: CHE, gap: 0.16, own: HAR,
    wind: { h: 0.74, rh: [0.1, 0.9, 0.4], lh: [0.1, 0.9, -0.4], pit: 0.2, cp: 0.1, hp: -0.2 },
    hit: { ly: 0.42, pit: 0.62, cp: 0.1, cy: 0.3, rh: [0.62, 1.32, 0.12], hp: -0.45, w: [0, 0.3, 1], h: 1.0 },
    after: { ly: 0, h: 0.55, pit: 0.5, cp: 0.25, hp: -0.45, rh: [0.42, 0.28, 0.22], w: [0, 0, 1], lh: [-0.4, 1.05, -0.5], wide: 3 },
  },
  angel: {
    how: 'halo', lead: 0.85,
    wind: { ly: 0.62, rh: [0, 1.72, 0.56], lh: [0, 1.72, -0.56], re: [-0.3, -0.8, 1], le: [-0.3, -0.8, -1], w: [0.6, 0.4, 0.2], lw: [0.6, 0.4, -0.2], cp: -0.12, hp: -0.1, spread: 1 },
    hit: { rh: [0.56, 1.3, 0.3], lh: [0.56, 1.3, -0.3], cp: 0.08, hp: 0.1 },
  },
};

/** The top of a leap (Zero's flying punch), between the wind-up and the blow. */
export const LEAP: Pose = { h: 1.0, ly: 1.05, pit: -0.05, cp: -0.08, rh: [0.1, 1.9, 0.24], w: [0, 0, 1], lh: [0.05, 0.95, -0.4], hp: 0.1 };

const shieldUp: Pose = { h: 0.84, lh: [0.42, 1.3, -0.02], sn: [1, 0.1, 0.1], cp: 0.04, hp: 0.05 };
const bladeUp: Pose = { h: 0.9, rh: [0.36, 1.32, 0.12], w: [0.12, 1, -0.2], lh: [0.3, 1.3, -0.24], cp: -0.05 };
const armsUp: Pose = { h: 0.88, rh: [0.36, 1.44, 0.16], lh: [0.38, 1.46, -0.12], cp: -0.08, hp: 0.1 };
export function block(fig: string): Pose {
  if (fig === 'ace' || fig === 'ten' || fig === 'six' || fig === 'one') return shieldUp;
  if (fig === 'jester' || fig === 'nine' || fig === 'four' || fig === 'zero' || fig === 'angel' || fig === 'three' || fig === 'jack') return armsUp;
  return bladeUp;
}

export const KNEEL: Pose = { h: 0.72, cp: 0.12, hp: 0.3, lh: [0.2, 1.3, -0.4], rh: [0.12, 0.95, 0.5], two: 0 };

const calm: Pose = { wide: 0, yaw: -0.6, hy: -0.68, h: 0.962, cp: -0.05, pit: 0, cy: 0, hp: 0 };
export const VICTORY: Record<string, Pose> = {
  ace: { ...calm, rh: [0.22, 1.24, 0.5], re: [-0.5, -0.8, 0.9], w: [0.06, 1, 0.1], lh: [0.22, 1.05, -0.24], sn: [0.7, 0, 0.75] },
  king: { ...calm, two: 0, h: 0.968, rh: [0.18, 1.78, 0.36], re: [-0.3, -0.6, 1], w: [0.05, 1, 0.05], lh: [0.12, 0.98, -0.34] },
  queen: { ...calm, rh: [0.2, 1.42, 0.42], re: [-0.7, -0.7, 0.6], w: [0, 1, 0.1], lh: [0.17, 1.04, -0.2], lw: [0.3, 1, 0.2] },
  jester: { ...calm, rh: [-0.02, 1.66, 0.7], re: [-0.3, -0.7, 1], lh: [0.2, 1.02, -0.42], w: [0, 1, 0.5], hr: 0.16 },
  jack: { ...calm, yaw: -0.35, hy: -0.9, hr: 0.15, rh: [0.44, 1.66, 0.3], w: [-0.6, 0, 0.8], re: [0.2, -0.9, 0.4], lh: [0.02, 1.02, -0.24], le: [-0.6, 0, -1] },
  ten: { ...calm, h: 0.972, hp: -0.08, rh: [0.1, 1.8, 0.4], w: [0, 1, 0], sn: [0.7, 0, 0.75], lh: [0.28, 1.02, -0.2] },
  nine: { ...calm, h: 0.95, hr: 0.15, rh: [0.22, 1.5, 0.28], w: [0.8, 0.2, 0.4], lh: [0.05, 1.0, -0.3] },
  eight: { ...calm, hr: 0.12, rh: [0.16, 1.74, 0.22], w: [0.6, 0.5, 0.6] },
  seven: { ...calm, rh: [0.28, 1.2, 0.34], lh: [0.24, 1.32, -0.02], lw: [0, 1, -0.1], hp: 0.12 },
  six: { ...calm, h: 0.955, rh: [0.24, 1.45, 0.22], re: [-0.5, -0.8, 0.8], w: [0.05, 1, 0.05], lh: [-0.02, 1.02, -0.32], sn: [0.3, 0, -1] },
  five: { ...calm, rh: [0.2, 1.5, 0.4], w: [0, 1, 0], lh: [0, 0.96, -0.4] },
  four: { ...calm, h: 0.87, cp: -0.08, rh: [0.1, 1.45, 0.5], re: [-0.4, -0.6, 1], w: [1, 0.1, 0.2], lh: [0.1, 0.98, -0.42], wide: 3 },
  three: { ...calm, h: 0.965, hr: 0.1, rh: [0.24, 0.98, 0.4], lh: [0.2, 1.5, -0.36] },
  two: { ...calm, rh: [0.16, 1.6, 0.36], re: [-0.5, -0.6, 1], w: [0.05, 1, 0.05], lh: [0, 0.98, -0.3] },
  one: { ...calm, rh: [0.08, 1.76, 0.34], re: [0, -0.2, 1], w: [0, 1, 0.1], lh: [0.24, 1.06, -0.24], sn: [0.7, 0, 0.7] },
  zero: { ...calm, h: 0.97, ly: 0, hp: -0.1, cp: -0.1, rh: [0.08, 2.02, 0.22], re: [-0.2, -0.2, 1], w: [0, 0, 1], lh: [0.02, 1.0, -0.28], le: [-0.6, 0, -1] },
  angel: { ...calm, ly: 0.24, rh: [0.12, 1.22, 0.5], lh: [0.12, 1.22, -0.5], w: [0.4, 0.3, 1], lw: [0.4, 0.3, -1], spread: 0.5 },
};
