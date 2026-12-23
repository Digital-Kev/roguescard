import type { Look } from './types';
export const LOOKS: Look[];
export function cardFace(card: { rank: string; suit: string }, look: Look): HTMLCanvasElement;
export function cardBack(look: Look): HTMLCanvasElement;
