import type { Frame, Vec } from './show.js';
import type { Sculpture } from './types';
/** WebGL2 renderer. Throws when the browser can't provide one. */
export class Stage {
  readonly gl: WebGL2RenderingContext;
  constructor(canvas: HTMLCanvasElement);
  /** Drawing resolution, 1 = full. Lowered on slow devices. */
  scale: number;
  /** Fixed drawing size in pixels; null = follow the canvas on the page. */
  force: [number, number] | null;
  has(name: string): boolean;
  model(name: string): unknown;
  put(name: string, s: Sculpture): void;
  draw(frame: Frame): void;
  /** World point → CSS pixels on the canvas. */
  project(p: Vec): [number, number];
}
