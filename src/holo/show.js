import { V, M, clamp, lerp, smooth, rng, PEL, CHE, HAR, HAL, WEP, OFF, CLA, CLB, CLC, NB, solve, col } from './rig.js';
import { cardBack, cardFace, setTheme } from './looks.js';
// Hologram choreography: poses, footsteps, camera and light, all pure functions of battle time.
const EASE = { io: t => t * t * (3 - 2 * t), in: t => t * t * t, out: t => 1 - (1 - t) ** 3, lin: t => t, snap: t => 1 - (1 - t) ** 5 };
const BASE = { x: -1.75, h: .965, yaw: 0, pit: 0, rol: 0, cy: 0, cp: 0, cr: 0, hy: -.3, hp: 0, hr: 0, rh: [.1, .98, .3], re: [-1, -.3, .5], lh: [.1, .95, -.3], le: [-1, -.3, -.5], w: [0, 1, 0], lw: [0, 1, 0], sn: [1, 0, 0], two: 0, flip: 0, ly: 0 };
// where the feet go for each kind of stance, measured from the body: standing, guard, lunge, wide squat
const FEET = [{ l: [.09, -.11, -.2, 0], r: [-.08, .13, -.7, 0] }, { l: [.30, -.12, -.1, 0], r: [-.2, .15, -.85, 0] }, { l: [.42, -.11, 0, 0], r: [-.62, .16, -.75, -.6] }, { l: [.2, -.22, .25, 0], r: [-.12, .25, -.75, 0] }];
class Track {
  // keys: [time, changes, ease]; changes build on the previous key
  constructor(keys, start, steps) { let p = { ...BASE, ...start }; this.k = keys.map(([t, o, e]) => ({ t, p: p = { ...p, ...o }, e: EASE[e || 'io'] })); this.auto = !steps; if (steps) { this.steps = steps.feet; this.f0 = steps.start; } else this.plan(); }
  // walk: turn the body's movement into alternating steps
  plan() {
    const at = (p, n) => { const f = FEET[p.wide || 0][n]; return F(p.x + f[0], f[1], f[2], f[3]); }, K = this.k, now = {}; this.f0 = { l: now.l = at(K[0].p, 'l'), r: now.r = at(K[0].p, 'r') }; this.steps = [];
    for (let i = 1; i < K.length; i++) { const a = K[i - 1], b = K[i], D = b.t - a.t, L = at(b.p, 'l'), R = at(b.p, 'r'), far = Math.max(Math.abs(L[0] - now.l[0]), Math.abs(R[0] - now.r[0])), air = a.p.ly > .02 || b.p.ly > .02; if (far < .05 && Math.abs(L[4] - now.l[4]) < .2 && Math.abs(R[4] - now.r[4]) < .2) continue; const go = (n, u, v, to, up) => { this.steps.push([a.t + D * u, a.t + D * v, n, to, up]); now[n] = to; };
      if (air) { go('l', 0, 1, L, 0); go('r', 0, 1, R, 0); continue; } const fwd = L[0] >= now.l[0], o = fwd ? ['l', 'r'] : ['r', 'l'], T = { l: L, r: R }, S = { l: now.l, r: now.r }, n = clamp(Math.round(far / .55), 1, 3); for (let k = 0; k < n; k++) for (const z of [0, 1]) go(o[z], (k + z * .45) / n, Math.min(1, (k + z * .45 + .55) / n), V.mix(S[o[z]], T[o[z]], (k + 1) / n), D < .3 ? .05 : .085); }
  }
  shift(t0, t1, dx) { for (const k of this.k) if (k.t >= t0 && k.t <= t1) k.p = { ...k.p, x: k.p.x + dx }; if (this.auto) this.plan(); }
  foot(n, t) { let a = this.f0[n]; for (const s of this.steps) { if (s[2] !== n || t < s[0]) continue; const b = s[3]; if (t >= s[1]) { a = b; continue; } const q = EASE.io((t - s[0]) / (s[1] - s[0])), r = a.map((x, i) => lerp(x, b[i], q)); r[2] += Math.sin(q * Math.PI) * (s[4] ?? .09); return r; } return a; }
  at(t) {
    const K = this.k; let i = 0; while (i + 1 < K.length && K[i + 1].t <= t) i++; const a = K[i], b = K[i + 1]; let P = a.p;
    if (b && t > a.t) { const q = b.e((t - a.t) / (b.t - a.t)); P = {}; for (const k in a.p) { const x = a.p[k], y = b.p[k]; P[k] = Array.isArray(x) ? V.mix(x, y, q) : lerp(x, y, q); } } else P = { ...P };
    const s = Math.sin(t * 2.1); P.h += s * .004; P.cp += s * .012; P.rh = V.add(P.rh, [0, s * .006, 0]); P.lh = V.add(P.lh, [0, Math.sin(t * 2.1 + .5) * .006, 0]); P.rf = this.foot('r', t); P.lf = this.foot('l', t); if (P.ly > 0) { P.rf = [...P.rf]; P.lf = [...P.lf]; const q = Math.min(1, P.ly * 4); P.h += P.ly; for (const f of [P.rf, P.lf]) { f[2] += P.ly + (f === P.rf ? .12 : .02) * q; f[3] = lerp(f[3], -.75, q); f[0] = lerp(f[0], P.x + (f === P.rf ? -.22 : -.06), q); f[1] = lerp(f[1], f === P.rf ? .08 : -.08, q); } } return P;
  }
}
// foot = [x, z, lift, toe pitch, yaw]
const F = (x, z, yaw = 0, pitch = 0, y = 0) => [x, z, y, pitch, yaw];

const RISE = .95; // seconds a fighter takes to rise from its card
const ACE_G = { h: .90, yaw: -.55, pit: .06, cy: -.12, cp: .05, hy: -.12, hp: .04, rh: [-.02, 1.12, .33], re: [-1, .1, .7], w: [1, .10, -.16], lh: [.36, 1.2, -.12], le: [-.3, -1, -.6], sn: [1, .05, .28], lw: [0, 1, 0] };
const KING_G = { h: .905, yaw: -.62, pit: .05, cy: -.1, cp: .06, hy: -.1, hp: .05, rh: [.30, 1.06, .16], re: [-.5, -.6, 1], le: [-.4, -.7, -.7], w: [.42, .92, .02], two: 1 };
const QUEEN_G = { h: .955, yaw: -.35, cy: -.1, hy: -.15, rh: [.14, 1.1, .44], re: [-.7, -.7, .6], w: [.04, 1, .16], lh: [.16, 1.02, -.27], le: [-.6, -.8, -.6], lw: [.1, 1, -.5] };
const JEST_G = { h: .90, yaw: -.4, cy: -.1, pit: .05, hy: -.3, hr: .08, rh: [.26, 1.22, .36], re: [-.6, -1, .5], w: [.2, .4, 1], lh: [.3, 1.24, -.2], le: [-.6, -1, -.5], lw: [.2, .4, -1] };

const ST = { h: .962, yaw: -.45, hy: -.4 };
const G = {
  ace: ACE_G, king: KING_G, queen: QUEEN_G, jester: JEST_G,
  jack: { h: .92, yaw: -.5, cy: -.12, pit: .04, hy: -.25, rh: [.36, 1.12, .42], re: [-.7, -.8, .4], w: [-.55, 1, 0], lh: [.24, 1.05, -.26], le: [-.7, -.6, -.6] },
  ten: { h: .92, yaw: -.55, cy: -.1, hy: -.15, rh: [.12, 1.22, .42], re: [-.7, -.8, .6], w: [.25, 1, .1], lh: [.36, 1.02, -.16], le: [-.4, -.8, -.7], sn: [1, 0, .35], lw: [0, 1, 0] },
  nine: { h: .82, yaw: -.5, pit: .3, cp: .16, cy: -.1, hy: -.2, hp: .02, rh: [.40, 1.12, .30], re: [-.4, -.9, .7], w: [-.1, 1, .3], lh: [.46, 1.02, -.18], le: [-.4, -.9, -.7], lw: [-.1, 1, -.3] },
  eight: { h: .94, yaw: -.5, cy: -.05, hy: -.25, hp: .03, rh: [.24, 1.12, .36], re: [-.7, -.8, .5], w: [.3, .6, 1], lh: [.34, 1.2, -.12], le: [-.5, -.8, -.6], lw: [0, 1, 0], sn: [.35, .1, 1] },
  seven: { h: .955, yaw: -.4, cy: -.05, hy: -.2, hp: .05, rh: [.28, 1.14, .34], re: [-.7, -.7, .6], w: [.03, 1, .04], lh: [.3, 1.2, -.18], le: [-.6, -.9, -.6], lw: [.1, 1, -.4] },
  six: { h: .85, yaw: -.65, cy: -.1, pit: .03, hy: -.05, rh: [.12, 1.35, .42], re: [-.7, .2, .8], w: [1, .02, -.22], lh: [.38, 1.2, -.12], le: [-.3, -1, -.5], sn: [1, 0, .3], lw: [0, 1, 0] },
  five: { h: .93, yaw: -.5, hy: -.3, rh: [.28, 1.16, .30], re: [-.5, -.7, 1], w: [.18, 1, .05], lh: [.3, .98, -.3], le: [-.5, -.7, -.8] },
  four: { h: .84, yaw: -.45, pit: .12, cy: -.1, hy: -.25, rh: [.32, .92, .40], re: [-.6, -.3, 1], w: [.2, .4, 1], lh: [.38, 1.06, -.28], le: [-.5, -.5, -.9], wide: 3 },
  three: { h: .955, yaw: -.5, hy: -.3, rh: [.26, .98, .32], re: [-.8, -.4, .6], w: [.02, 1, .05], lh: [.26, 1.12, -.26], le: [-.7, -.8, -.5], lw: [.2, .5, -1] },
  two: { h: .93, yaw: -.5, hy: -.2, rh: [.24, 1.12, .32], re: [-.7, -.8, .6], w: [.55, .85, .0], lh: [.0, .98, -.30], le: [-1, -.2, -.6] },
  one: { h: .90, yaw: -.55, cy: -.05, hy: -.15, pit: .05, rh: [-.02, 1.15, .42], re: [-.9, .1, .6], w: [.5, .9, .1], lh: [.34, 1.16, -.12], le: [-.4, -.9, -.6], sn: [1, 0, .4], lw: [0, 1, 0] },
  zero: { h: .955, yaw: -.5, cp: -.05, hy: -.3, rh: [.26, 1.12, .34], re: [-.7, -.7, .7], w: [0, .4, 1], lh: [.26, 1.08, -.30], le: [-.7, -.7, -.7], lw: [0, .4, -1], wide: 3 },
  angel: { h: .96, yaw: -.4, cy: 0, hy: -.3, rh: [.30, 1.16, .17], re: [-.5, -.8, .8], w: [.2, .2, 1], lh: [.30, 1.16, -.17], le: [-.5, -.8, -.8], lw: [.2, .2, -1], ly: .2, spread: 0 },
};
const HURT = { h: .87, pit: -.08, cp: -.28, hp: -.32, rh: [.0, 1.22, .56], lh: [.0, 1.26, -.56], w: [-.3, 1, .4], two: 0, cy: -.1 };
const REST = { jack: { rh: [.18, 1.02, .42], w: [1, .3, .2], lh: [.0, .98, -.3] }, ten: { rh: [.2, 1.12, .36], w: [0, 1, 0], lh: [.24, 1.0, -.28], sn: [.8, 0, .6] }, nine: { rh: [.2, 1.02, .32], lh: [.2, 1.02, -.3], w: [0, 1, .3], lw: [0, 1, -.3] }, eight: { lh: [.3, 1.14, -.14], sn: [.35, .1, 1], rh: [.1, 1.0, .32], w: [.3, .6, 1] }, five: { rh: [.28, 1.06, .32], w: [0, 1, 0], lh: [.12, .92, -.42] }, four: { rh: [.22, .95, .44], w: [.2, .4, 1], lh: [.1, .92, -.44] }, king: { rh: [.34, 1.02, .06], re: [-.4, -.6, 1], le: [-.4, -.6, -1], w: [.05, -1, 0], lh: [.33, 1.07, -.05], lw: [.05, -1, 0] }, ace: { rh: [.2, 1.15, .36], re: [-.6, -.7, .8], w: [.02, 1, .02], lh: [.2, 1.08, -.27], sn: [.85, 0, .5] }, queen: { rh: [.1, 1.12, .44], re: [-.7, -.7, .6], w: [0, 1, .12], lh: [.17, 1.04, -.2], lw: [.3, 1, .2] }, jester: { rh: [.12, 1.08, .5], re: [-.6, -1, .5], lh: [.18, 1.1, -.42], le: [-.6, -1, -.5], w: [.2, .6, 1], lw: [.2, .6, -1], hr: .1 } };
const Q = { // small quaternion kit for the dice
  ax: (a, t) => { a = V.norm(a); const s = Math.sin(t / 2); return [a[0] * s, a[1] * s, a[2] * s, Math.cos(t / 2)]; },
  mul: (a, b) => [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0], a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]],
  m: ([x, y, z, w], o) => M.frame([1 - 2 * (y * y + z * z), 2 * (x * y + w * z), 2 * (x * z - w * y)], [2 * (x * y - w * z), 1 - 2 * (x * x + z * z), 2 * (y * z + w * x)], [2 * (x * z + w * y), 2 * (y * z - w * x), 1 - 2 * (x * x + y * y)], o),
};
const FACE_UP = { 1: [[0, 1, 0], 0], 6: [[1, 0, 0], Math.PI], 2: [[0, 0, 1], Math.PI / 2], 5: [[0, 0, 1], -Math.PI / 2], 3: [[1, 0, 0], -Math.PI / 2], 4: [[1, 0, 0], Math.PI / 2] };
class Show {
  constructor(st, b) { this.st = st; this.b = b; this.m = b.sides.map(s => st.model(s.fig)); this.pm = {}; for (const n of b.models || []) this.pm[n] = st.model(n);
    if (b.fit && !b.fitted) { b.fitted = 1; for (const [who, t, t0, t1, bone, gap, from] of b.fit) for (let n = 0; n < 3; n++) { const a = from === undefined ? this.tip(who, t)[0][0] : this.at(who, from, t)[0], d = this.at(1 - who, bone, t)[0], sg = who ? -1 : 1; b.tracks[who].shift(t0, t1, (d - sg * gap - a) * sg / (this.m[who].k || 1)); } }
    for (const c of b.clashes) if (typeof c.p === 'function') c.p = c.p(this); if (typeof b.hit === 'function') b.hit = b.hit(this); this.lose = b.lose === undefined ? 1 - b.win : b.lose; }
  // whole-figure size: small heroes and big brutes share one skeleton
  size(i, W, t) { const k = (this.m[i].k || 1) * (this.b.sides[i].size ? this.b.sides[i].size(t) : 1); if (k !== 1) for (let n = 0; n < NB; n++) if (W[n]) { const m = W[n] = new Float32Array(W[n]); for (let c = 0; c < 12; c++) m[c] *= k; m[12] = -1.75 + (m[12] + 1.75) * k; m[13] *= k; m[14] *= k; } return W; }
  at(i, bone, t, o = [0, 0, 0]) { return this.world(i, M.pt(this.size(i, solve(this.m[i].rig, this.b.tracks[i].at(t)), t)[bone], o)); }
  dispose() { const gl = this.st.gl; (this.cardTex || []).concat(this.back || [], this.xTex || []).forEach(t => gl.deleteTexture(t)); this.cardTex = this.xTex = this.back = this.T = null; }
  theme(T) { if (this.T === T) return; const gl = this.st.gl; (this.cardTex || []).concat(this.back || [], this.xTex || []).forEach(t => gl.deleteTexture(t)); this.T = setTheme(T, this.b); this.cardTex = this.b.sides.map(s => this.st.tex(cardFace(s, T))); this.back = this.st.tex(cardBack(T)); this.xTex = (this.b.extra || []).map(c => this.st.tex(cardFace(c, T))); }
  bones(i, t) {
    const tr = this.b.tracks[i], rig = this.m[i].rig, W = solve(rig, tr.at(t)), cloth = (dt, k) => { const P = tr.at(t - dt), Q0 = tr.at(t), v = P.x - Q0.x, up = M.euler(P.yaw + P.cy * .4, P.pit * k, 0, [Q0.x + v * 1.15, P.h * .5 + Q0.h * .5, 0]); return P.flip && P.flip < 6.28 ? W[PEL] : up; };
    W[CLA] = cloth(.05, .7); W[CLB] = cloth(.12, .4); W[CLC] = cloth(.2, .15); if (this.m[i].wings) { const P = tr.at(t), sp = P.spread || 0, fl = Math.sin(t * 2.6) * .10 - .05 + Math.sin(t * 9) * .10 * sp; W[WEP] = M.mul(W[CHE], M.euler(-.62 + .2 * sp, 0, -.12 - fl - .16 * sp, [-.09, .32, .05])); W[OFF] = M.mul(W[CHE], M.euler(1.2 - .1 * sp, 0, .3 + fl * .5, [-.09, .32, -.05])); } return this.size(i, W, t);
  }
  pack(W, rig) { const o = new Float32Array(NB * 16); for (let i = 0; i < NB; i++) { const m = i === HAR || i === HAL || i === WEP || i === OFF ? W[i] : i === CLA || i === CLB || i === CLC ? M.mul(W[i], M.rigidInv(M.frame([1, 0, 0], [0, 1, 0], [0, 0, 1], [0, .965, 0]))) : M.mul(W[i], rig.inv[i]); o.set(m, i * 16); } return o; }
  world(i, p) { return i ? [-p[0], p[1], p[2]] : p; }
  tip(i, t, W) { W = W || this.size(i, solve(this.m[i].rig, this.b.tracks[i].at(t)), t); return [this.world(i, M.pt(W[WEP], this.m[i].tip)), this.world(i, M.pt(W[WEP], this.m[i].base))]; }
  state(t, look) {
    const b = this.b, T = this, key = V.norm([.25, .75, .75]); const W = [0, 1].map(i => this.bones(i, t)), cl = b.clashes;
    const figs = b.sides.map((s, i) => { const lose = i === this.lose, ht = t - b.hitAt, W0 = W[i], rise = t < s.riseAt ? 0 : s.sinkAt && t > s.sinkAt ? lerp(2.4, -.1, EASE.io(clamp((t - s.sinkAt) / 1.3))) : t > s.riseAt + RISE ? 9 : lerp(-.05, 2.6, EASE.io((t - s.riseAt) / RISE)), dr = s.drain ? s.drain(t) : 0, gr = [.30, .31, .35]; return { m: this.m[i], B: this.pack(W0, this.m[i].rig), side: i ? -1 : 1, A: dr ? V.mix(s.A, gr, dr) : s.A, C: dr ? V.mix(s.C, V.mul(gr, 1.6), dr) : s.C, charge: s.charge ? s.charge(t) : 0, rise, dis: lose && t > b.breakAt ? (t - b.breakAt) * .95 : 0, hit: [...b.hit, b.push * (i ? 1 : -1)], blow: b.blow, spin: b.spin, glitch: (lose && ht > 0 ? .9 * Math.exp(-ht * 2) + .35 : 0) + .5 * Math.exp(-Math.abs(t - s.riseAt - RISE + .05) * 14) + cl.reduce((a, c) => a + (t > c.t && t < c.t + .3 && c.t < b.hitAt ? .22 * (1 - (t - c.t) / .3) : 0), 0), hurt: lose && ht > 0 ? Math.exp(-ht * 5) : 0, foot: [this.world(i, [b.tracks[i].at(t).x, 0, 0])[0], 0], light: smooth(s.riseAt, s.riseAt + RISE * .8, t) * (lose ? 1 - smooth(b.breakAt + .4, b.breakAt + 2, t) : 1) * (s.sinkAt ? 1 - smooth(s.sinkAt + .3, s.sinkAt + 1.2, t) : 1), gain: 1 }; });
    if (b.twin && t > b.twin.from) { const w = b.twin, q = EASE.out(clamp((t - w.from) / .7)), g = figs[w.side], B = new Float32Array(g.B); for (let n = 0; n < NB; n++) { B[n * 16 + 12] += w.dx * q; B[n * 16 + 14] += w.dz * q; } figs.push({ ...g, B, glitch: Math.max(g.glitch, (1 - q) * .8), dis: g.dis * .92, hit: [g.hit[0] - w.dx * (w.side ? 1 : -1), g.hit[1], g.hit[2] + w.dz, g.hit[3]] }); }
    const cards = b.sides.map((s, i) => { const q = EASE.io(clamp((t - s.flipAt) / .55)) - (s.backAt ? EASE.io(clamp((t - s.backAt) / .55)) : 0), x = i ? 1.75 : -1.75, a = Math.PI * (1 - q) * (i ? -1 : 1), y = .012 + Math.sin(q * Math.PI) * .42; const g = Math.exp(-Math.max(0, t - s.riseAt) * .8) * smooth(s.riseAt - .15, s.riseAt + .2, t); return { m: M.frame([Math.cos(a), Math.sin(a), 0], [-Math.sin(a), Math.cos(a), 0], [0, 0, 1], [x, y, .05]), front: this.cardTex[i], back: this.back, l: V.mad([.5, .5, .62], s.A, .5 * figs[i].light), g: g * 1.5 }; });
    (b.extra || []).forEach((c, i) => { if (t < c.from || t > (c.to || 99)) return; const q = EASE.io(clamp((t - c.flipAt) / .45)), e = EASE.out(clamp((t - c.from) / .5)) * (1 - smooth((c.to || 99) - .3, c.to || 99, t)), a = Math.PI * (1 - q), k = (c.k || 1) * Math.max(e, .001), sl = c.slide ? V.mul(c.slide, 1 - e) : [0, 0, 0], tl = c.tilt || 0, y = c.p[1] + Math.sin(q * Math.PI) * .3 * k + sl[1], X = [Math.cos(a), Math.sin(a), 0], Y0 = [-Math.sin(a), Math.cos(a), 0], rx = v => [v[0], v[1] * Math.cos(tl) - v[2] * Math.sin(tl), v[1] * Math.sin(tl) + v[2] * Math.cos(tl)], g = c.glow ? c.glow(t) : 0; cards.push({ m: M.frame(V.mul(rx(X), k), rx(Y0), V.mul(rx([0, 0, 1]), k), [c.p[0] + sl[0], y, c.p[2] + sl[2]]), front: this.xTex[i], back: this.back, l: [.9 + g, .9 + g, 1 + g], g: .3 + g * 1.4 }); });
    const rings = new Float32Array(16); let ri = 0; for (const c of cl) if (c.ring && ri < 4) { rings.set([c.p[0], c.p[2], (t - c.t) / 1.1, c.ring], 4 * ri++); }
    const dice = [], dome = null;
    if (b.props) for (const d of b.props(t, this)) { if (!d || d.s < .01) continue; const m = Q.m(d.q || [0, 0, 0, 1], d.p); for (let i = 0; i < 12; i++) if (i % 4 < 3) m[i] *= d.s ?? 1; const B = new Float32Array(NB * 16); for (let i = 0; i < NB; i++) B.set(m, i * 16); const s = b.sides[d.side || 0]; dice.push({ m: this.pm[d.m], B, side: 1, A: s.A, C: V.mix(s.C, [1, .97, .9], .3), rise: 9, dis: d.dis || 0, hit: [...d.p, 0], gain: d.gain ?? 1.1, die: 1 }); }
    // camera
    const C = b.cam; let i = 0; while (i + 1 < C.length && C[i + 1][0] <= t) i++; const a = C[i], n = C[i + 1] || a, q = n === a ? 0 : EASE.io((t - a[0]) / (n[0] - a[0])), eye = V.mix(a[1], n[1], q), at = V.mix(a[2], n[2], q); let sh = 0; for (const c of cl) if (t > c.t) sh += c.pow * .3 * Math.exp(-(t - c.t) * 7); sh = this.calm ? 0 : Math.min(sh, 1.2);
    at[0] += Math.sin(t * 71) * sh * .018; at[1] += Math.sin(t * 83 + 1) * sh * .018;
    return {
      t, look, key, labels: (b.rolls || []).filter(r => t > r.at && t < (r.to || 99)).map(r => ({ ...r, p: r.p(t, this) })), theme: this.T.u, figs, cards, rings, dice, dome, eye, at, shake: sh, fov: asp => { const hz = .80; return asp > 1.35 ? 2 * Math.atan(Math.tan(hz / 2) / 1.35 * 1.0) * 1.12 : 2 * Math.atan(Math.tan(hz / 2 * 1.12) / asp); },
      fx: f => {
        b.sides.forEach((s, i) => { // lift-off beam
          const k = t - s.riseAt; if (k > -.1 && k < RISE + .3) { const a = smooth(-.1, .25, k) * (1 - smooth(RISE * .7, RISE + .3, k)), x = i ? 1.75 : -1.75; for (let n = 0; n < 26; n++) { const g = n / 26 * 6.2832 + t * .7, w = [x + Math.cos(g) * .46, .02, .05 + Math.sin(g) * .6], u = V.add(w, [Math.cos(g) * .12, .55 + .9 * Math.abs(Math.sin(n * 7.3 + t * 2)), Math.sin(g) * .12]); f.line(w, u, .012, s.A, a * .5, 0); } f.glow([x, .1, .05], 1.0, s.A, a * .5); }
        });
        if (b.fx) b.fx(f, t, T);
        for (const i of b.trail || [0, 1]) { const L = []; let pv = null; for (let n = 0; n < 16; n++) { const tt = t - n * .011, [p, q0] = T.tip(i, tt), v = pv ? V.len(V.sub(p, pv)) / .011 : 0; pv = p; L.push({ t: p, b: q0, a: smooth(3.2, 9, v) * (1 - n / 16) ** 1.4 * .55 }); } if (L[1]) L[0].a = L[1].a; if (!(i === T.lose && t > b.breakAt) && !(b.sides[i].sinkAt && t > b.sides[i].sinkAt)) f.ribbon(L, V.mix(b.sides[i].A, b.sides[i].C, .4)); }
        for (const c of cl) { f.burst(c.p, t - c.t, c.t * 1e3, Math.round(c.pow * 34), col(c.c), c.pow); }
        if (b.hitAt < t && T.lose !== null) { const k = t - b.hitAt; f.glow(b.hit, .5, [1, .95, .9], Math.exp(-k * 3) * .7); }
        const am = { flame: [130, .45, .012, .6], jelly: [40, .16, .035, .5], steam: [36, .12, .16, .10], ghost: [40, .06, .10, .10], divine: [90, .05, .010, .6], rays: [70, .05, .010, .7], pow: [0], speed: [0], vector: [0], stars: [30, .02, .012, .4] }[T.T.style] || [60, .07, .013, .3]; for (let n = 0; n < am[0]; n++) { const r = rng(n + 1000), y = (r() * 3 + t * am[1] * (.6 + r() * .8)) % 3; f.glow([(r() - .5) * 7 + Math.sin(t * .8 + n) * am[1] * .3, y, (r() - .5) * 4 - .5], am[2] * (.8 + r()), T.T.u.uT3, am[3] * Math.sin(y / 3 * 3.14)); }
      },
    };
  }
}
// ---------- props and signature effects ----------
const spinQ = (t, k = 0) => Q.mul(Q.ax([1, .4, k - 1], t * 5 + k), Q.ax([.2, 1, .5], t * 4));
function toss(m, side, t, t0, t1, a, b, k, end) { if (t < t0) return null; const D = t1 - t0, u = clamp((t - t0) / D), e = 1 - (1 - u) ** 1.7, p = V.mix(a, b, e), f = .55; p[1] = u < f ? lerp(a[1], .13, (u / f) ** 2) + Math.sin(u / f * Math.PI) * .55 : u < .85 ? .13 + Math.sin((u - f) / (.85 - f) * Math.PI) * .26 : lerp(.13, b[1], (u - .85) / .15); const q = Q.mul(Q.ax([.5, .3, 1], (1 - e) * 15), end || Q.ax([.3, 1, .2], .7 + k)); if (u >= 1) p[1] += .008 * Math.sin(t * 2 + k); return { m, side, p, q, s: 1, gain: 1.2 }; }
const pip = (n, y = 0) => Q.mul(Q.ax([1, 0, 0], 1.02), Q.mul(Q.ax([0, 1, 0], y), Q.ax(...FACE_UP[n])));
const reverse = (f, t, a, b, p, A, C, R = .95) => { const k = smooth(a, a + .5, t) * (1 - smooth(b - .3, b, t)); if (k <= 0) return; f.ring(p, [0, 0, 1], R, .014, A, k * .8, { arrows: 3, dir: 1, turn: t * 2.4 }); f.ring(p, [0, 0, 1], R * .8, .006, C, k * .55, { gap: 4, turn: t * 1.2 }); for (let i = 0; i < 12; i++) { const g = i * .5236, d = [Math.sin(g), Math.cos(g), 0]; f.line(V.mad(p, d, R * .66), V.mad(p, d, R * .75), .009, C, k * .7, k * .7); } f.line(p, V.mad(p, [Math.sin(-t * 5 * -1), Math.cos(t * 5), 0], R * .6), .012, C, k * .8, k * .25); f.line(p, V.mad(p, [Math.sin(t * 1.3), Math.cos(t * 1.3), 0], R * .4), .016, A, k * .8, k * .25); };
export { BASE, EASE, G, HURT, Q, REST, ST, Show, Track, pip, reverse, spinQ, toss };
