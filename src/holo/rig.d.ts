import type { Vec } from './show.js';
export const V: { add(a: Vec, b: Vec): Vec; sub(a: Vec, b: Vec): Vec; mul(a: Vec, s: number): Vec; mix(a: Vec, b: Vec, t: number): Vec; len(a: Vec): number };
export function clamp(x: number, lo?: number, hi?: number): number;
export function lerp(a: number, b: number, t: number): number;
export function smooth(a: number, b: number, x: number): number;
export function restRig(shoulder: number): unknown;
export const CHE: number, HEA: number, HAR: number, HAL: number, OFF: number, WEP: number;
