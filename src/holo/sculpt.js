// Turns a figure's soft shapes into a compact mesh (36 bytes a corner) plus the points used when it dissolves.
import { join, scatter } from './rig.js';
import { FIG } from './figures.js';

function pack(v) {
  const n = v.length / 18, out = new ArrayBuffer(n * 36), f = new Float32Array(out), h = new Int16Array(out), u = new Uint16Array(out), b = new Uint8Array(out), MAT = [2, 4, 2, 2];
  for (let i = 0; i < n; i++) {
    const s = i * 18, o = i * 36;
    for (let k = 0; k < 3; k++) { f[o / 4 + k] = v[s + k]; h[o / 2 + 6 + k] = Math.round(Math.max(-1, Math.min(1, v[s + 3 + k])) * 32767); }
    for (let k = 0; k < 4; k++) { u[o / 2 + 10 + k] = Math.round(Math.max(0, Math.min(1, v[s + 6 + k] / MAT[k])) * 65535); b[o + 28 + k] = v[s + 10 + k]; }
    let left = 255, top = 0; for (let k = 0; k < 4; k++) { const w = Math.round(v[s + 14 + k] * 255); b[o + 32 + k] = w; left -= w; if (w > b[o + 32 + top]) top = k; } b[o + 32 + top] += left; // the weights must add up to exactly one
  } return out;
}
export function sculpt(name) {
  const { parts, ...meta } = FIG[name](), m = join(parts); return { name, meta, v: pack(m.v), i: m.i, p: pack(scatter(m, meta.rig ? 26000 : 900, 7)) };
}
