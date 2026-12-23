import type { Battle, Look } from './types';
import type { Stage } from './stage.js';
export type Pose = Record<string, number | number[]>;
export type Key = [time: number, changes: Pose, ease?: 'io' | 'in' | 'out' | 'lin' | 'snap'];
export type Vec = number[];
export const BASE: Pose;
export const ST: Pose;
export const HURT: Pose;
export const G: Record<string, Pose>;
export const REST: Record<string, Pose>;
export const EASE: Record<'io' | 'in' | 'out' | 'lin' | 'snap', (t: number) => number>;
export const Q: { ax(axis: Vec, turn: number): Vec; mul(a: Vec, b: Vec): Vec };
export class Track {
  constructor(keys: Key[], start: Pose);
  at(t: number): Record<string, number> & { rf: Vec; lf: Vec };
}
/** What an effect may draw with. */
export interface FxKit {
  ring(p: Vec, dir: Vec, radius: number, width: number, color: Vec, alpha: number, o?: { gap?: number; turn?: number; arrows?: number; dir?: number }): void;
  bolt(q: number, path: (u: number) => Vec, a: Vec, b: Vec, size?: number): void;
  beam(p: Vec, radius: number, height: number, color: Vec, alpha: number, t: number): void;
  glow(p: Vec, size: number, color: Vec, alpha: number): void;
  line(a: Vec, b: Vec, width: number, color: Vec, a0: number, a1: number): void;
}
export interface Label { side: number; text: string; at: number; to?: number; p: Vec }
export interface Frame { labels: Label[]; figs: unknown[]; /** Vertical view angle for a canvas shape. */ fov: (aspect: number) => number }
export class Show {
  constructor(stage: Pick<Stage, 'model'>, battle: Battle);
  calm: boolean;
  lose: number | null;
  theme(look: Look): void;
  state(t: number, look: 0): Frame;
  /** World position of a bone (plus an offset in the bone's own space). */
  at(side: number, bone: number, t: number, offset?: Vec): Vec;
  tip(side: number, t: number): [Vec, Vec];
  dispose(): void;
}
export interface Prop { m: string; side?: number; p: Vec; q?: Vec; s?: number; gain?: number }
export function toss(m: string, side: number, t: number, t0: number, t1: number, from: Vec, to: Vec, k: number, end?: Vec): Prop | null;
export function spinQ(t: number, k?: number): Vec;
export function pip(n: number, turn?: number): Vec;
export function reverse(f: FxKit, t: number, from: number, to: number, p: Vec, a: Vec, c: Vec, radius?: number): void;
