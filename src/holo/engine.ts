// The one hologram renderer of the app, and the worker that sculpts its fighters.
// Kept outside React: a battle script mounts and unmounts the arena many times per game.
import { FIGURES, PROPS } from './moves';
import { Stage } from './stage.js';
import type { Sculpture } from './types';

let stage: Stage | null = null;
let canvas: HTMLCanvasElement | null = null;
let failures = 0;
let off = false; // no WebGL2 here, or it kept failing: classic arena for the rest of the visit
let scale = 1; // drawing resolution that keeps this device smooth
let workers: { w: Worker; busy: string | null }[] = [];
let queue: string[] = [];
const held = new Map<string, Sculpture>(); // sculpted before the renderer existed
const waiting = new Set<() => void>();

const poke = () => waiting.forEach((f) => f());
const has = (name: string) => held.has(name) || !!stage?.has(name);

/** Give up on hologram battles for this visit. */
export function switchOff(why: unknown) {
  if (!off) console.warn('Hologram battles are off, using the classic arena:', why);
  off = true;
  workers.forEach((x) => x.w.terminate());
  workers = [];
  queue = [];
  held.clear();
  drop();
  poke();
}

function drop() {
  if (stage) scale = stage.scale;
  stage = null;
  canvas?.remove();
  canvas = null;
}

/** One battle went wrong. The next one starts from a clean renderer; after three, stop trying. */
export function failed(why: unknown) {
  drop();
  if (++failures >= 3) switchOff(why);
  else console.warn('Hologram battle stopped, showing it in the classic arena:', why);
}

function feed() {
  for (const x of workers) {
    if (x.busy) continue;
    const next = queue.shift();
    if (!next) return;
    x.busy = next;
    x.w.postMessage(next);
  }
}

function hire() {
  const count = (navigator.hardwareConcurrency ?? 2) >= 4 ? 2 : 1;
  while (workers.length < count) {
    const x = { w: new Worker(new URL('./sculpt.worker.js', import.meta.url), { type: 'module' }), busy: null as string | null };
    x.w.onmessage = (e: MessageEvent<Sculpture>) => {
      x.busy = null;
      if (stage) stage.put(e.data.name, e.data);
      else held.set(e.data.name, e.data);
      feed();
      poke();
      if (!queue.length && workers.every((y) => !y.busy)) {
        workers.forEach((y) => y.w.terminate()); // all done: give the memory back
        workers = [];
      }
    };
    x.w.onerror = (e) => switchOff(e.message || 'the sculpting worker failed');
    workers.push(x);
  }
}

/** Ask for figures; the ones in `first` jump the queue. */
function request(names: string[], first: boolean) {
  const need = names.filter((n) => !has(n) && !workers.some((x) => x.busy === n));
  if (!need.length) return;
  queue = first ? [...need, ...queue.filter((q) => !need.includes(q))] : [...queue, ...need.filter((x) => !queue.includes(x))];
  hire();
  feed();
}

function open(): Stage {
  if (stage) return stage;
  canvas = document.createElement('canvas');
  canvas.className = 'holo3d-canvas';
  stage = new Stage(canvas);
  stage.scale = scale;
  held.forEach((d, name) => stage!.put(name, d));
  held.clear();
  return stage;
}

/** Browsers may take the graphics away between battles (switching apps on a tablet): start clean then. */
function renew() {
  if (stage?.gl.isContextLost()) drop();
}

/**
 * Draw one small picture with the shared renderer, off the page. `paint` gets the canvas to copy from.
 * 'busy' = a battle is on it right now; 'gone' = this renderer was replaced, ask for ready() again.
 */
export function borrow(from: Stage, w: number, h: number, paint: (canvas: HTMLCanvasElement) => void): 'drawn' | 'busy' | 'gone' {
  if (stage !== from || !canvas || from.gl.isContextLost()) return 'gone';
  if (canvas.isConnected) return 'busy';
  from.force = [w, h];
  try {
    paint(canvas);
  } finally {
    from.force = null;
  }
  return 'drawn';
}

/** Start sculpting ahead of the first battle. Safe to call again and again. */
export function warmUp() {
  if (off) return;
  try {
    renew();
    open();
    request([...PROPS, ...FIGURES], false);
  } catch (e) {
    switchOff(e);
  }
}

/** The fighters aren't sculpted yet. Nothing is broken: only this battle plays in the classic arena. */
export class NotReady extends Error {}

export const holoAvailable = () => !off;

/** Resolves once these fighters can be drawn. Rejects when they can't be in time. */
export function ready(names: string[], patience = 6000): Promise<{ stage: Stage; canvas: HTMLCanvasElement }> {
  return new Promise((resolve, reject) => {
    const need = [...PROPS, ...names];
    renew();
    let timer = 0;
    const end = (go: () => void) => { waiting.delete(check); clearTimeout(timer); go(); };
    const check = () => {
      if (off) return end(() => reject(new Error('holograms are off')));
      try {
        const s = open();
        if (need.every((n) => s.has(n))) end(() => resolve({ stage: s, canvas: canvas! }));
      } catch (e) {
        end(() => { switchOff(e); reject(e as Error); });
      }
    };
    timer = window.setTimeout(() => end(() => reject(new NotReady('not sculpted in time'))), patience);
    waiting.add(check);
    if (!off) {
      request(need, true);
      request([...PROPS, ...FIGURES], false); // the rest of the cast, if a lost renderer took it along
    }
    check();
  });
}
