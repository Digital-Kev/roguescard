// Shared shapes for the hologram battles.
import type { FxKit, Label, Prop, Show, Track, Vec } from './show.js';

/** A finished figure from the sculpting worker, ready for the graphics card. */
export interface Sculpture {
  name: string;
  meta: Record<string, unknown>;
  v: ArrayBuffer;
  i: Uint32Array;
  p: ArrayBuffer;
}

export interface Look {
  id: string;
  name: string;
}

export interface BattleSide {
  fig: string;
  /** Card shown on the table. */
  rank: string;
  suit: string;
  flipAt: number;
  riseAt: number;
  sinkAt?: number;
  backAt?: number;
  /** 0–1: how much colour has drained out (ability removed, spent). */
  drain?: (t: number) => number;
  charge?: (t: number) => number;
  size?: (t: number) => number;
  /** Set by the theme. */
  A: Vec;
  C: Vec;
}

export interface TableCard {
  rank: string;
  suit: string;
  p: Vec;
  k?: number;
  from: number;
  to?: number;
  flipAt: number;
  slide?: Vec;
  glow?: (t: number) => number;
}

/** Everything Show needs to play one duel. Built by compile.ts. */
export interface Battle {
  len: number;
  sides: [BattleSide, BattleSide];
  tracks: [Track, Track];
  /** The side that breaks apart at breakAt, if any. */
  lose: number | null;
  win: number;
  hitAt: number;
  breakAt: number;
  hit: Vec | ((s: Show) => Vec);
  push: number;
  blow: number;
  spin: number;
  slow: [from: number, to: number, rate: number][];
  clashes: { t: number; p: Vec | ((s: Show) => Vec); pow: number; c: string; ring?: number }[];
  cam: [time: number, eye: Vec, at: Vec][];
  trail: number[];
  extra: TableCard[];
  models: string[];
  /** Move a striker so the blow lands: [who, contact, from, to, target bone, gap, own bone]. */
  fit: [number, number, number, number, number, number, number?][];
  twin?: { side: number; from: number; dx: number; dz: number };
  props: (t: number, s: Show) => (Prop | null)[];
  rolls: (Omit<Label, 'p'> & { p: () => Vec })[];
  fx: (f: FxKit, t: number, s: Show) => void;
}
