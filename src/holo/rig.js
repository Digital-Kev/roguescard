// Hologram engine: maths, body sculpting and skeleton. Everything is generated in code; no models, images or libraries.
const V = {
  add: (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]], sub: (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
  mul: (a, s) => [a[0] * s, a[1] * s, a[2] * s], mad: (a, b, s) => [a[0] + b[0] * s, a[1] + b[1] * s, a[2] + b[2] * s],
  dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], len: a => Math.hypot(a[0], a[1], a[2]),
  cross: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
  norm: a => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; },
  mix: (a, b, t) => a.map((x, i) => x + (b[i] - x) * t),
  orth: (a, n) => V.norm(V.mad(a, n, -V.dot(a, n))),
};
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), lerp = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, x) => { x = clamp((x - a) / (b - a)); return x * x * (3 - 2 * x); };
const rng = s => () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
// column-major 4x4
const M = {
  mul(a, b) { const o = new Float32Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3]; return o; },
  frame: (x, y, z, o) => new Float32Array([...x, 0, ...y, 0, ...z, 0, ...o, 1]),
  rigidInv(m) { const o = new Float32Array(16); for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) o[i * 4 + j] = m[j * 4 + i]; for (let j = 0; j < 3; j++) o[12 + j] = -(m[j * 4] * m[12] + m[j * 4 + 1] * m[13] + m[j * 4 + 2] * m[14]); o[15] = 1; return o; },
  pt: (m, p) => [m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12], m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13], m[2] * p[0] + m[6] * p[1] + m[10] * p[2] + m[14]],
  dir: (m, p) => [m[0] * p[0] + m[4] * p[1] + m[8] * p[2], m[1] * p[0] + m[5] * p[1] + m[9] * p[2], m[2] * p[0] + m[6] * p[1] + m[10] * p[2]],
  // yaw about y (+ = to the figure's left), pitch (+ = lean forward), roll about x
  euler(yaw, pitch, roll, o) {
    const cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(-pitch), sp = Math.sin(-pitch), cr = Math.cos(roll), sr = Math.sin(roll);
    const R = (x, y, z) => { [y, z] = [y * cr - z * sr, y * sr + z * cr];[x, y] = [x * cp - y * sp, x * sp + y * cp]; return [x * cy + z * sy, y, -x * sy + z * cy]; };
    return M.frame(R(1, 0, 0), R(0, 1, 0), R(0, 0, 1), o);
  },
  persp(f, asp, n, r) { const t = 1 / Math.tan(f / 2), k = 1 / (n - r); return new Float32Array([t / asp, 0, 0, 0, 0, t, 0, 0, 0, 0, (n + r) * k, -1, 0, 0, 2 * n * r * k, 0]); },
  look(e, c) { const z = V.norm(V.sub(e, c)), x = V.norm(V.cross([0, 1, 0], z)), y = V.cross(z, x); return M.rigidInv(M.frame(x, y, z, e)); },
};

// ---------- sculpting: soft shapes blended together, then turned into a mesh (surface nets) ----------
const PEL = 0, CHE = 1, HEA = 2, UAR = 3, FAR = 4, HAR = 5, UAL = 6, FAL = 7, HAL = 8, THR = 9, SHR = 10, FTR = 11, THL = 12, SHL = 13, FTL = 14, WEP = 15, OFF = 16, CLA = 17, CLB = 18, CLC = 19, NB = 20;
class Sculpt {
  constructor() { this.p = []; }
  // mat = [accent colour, pattern, glow]
  cone(b, a, c, r1, r2, k = .03, m = [0, 0, 0]) {
    const ba = V.sub(c, a), l2 = V.dot(ba, ba) || 1e-9; let t;
    this.p.push({ b, k, m, f: (x, y, z) => { x -= a[0]; y -= a[1]; z -= a[2]; t = (x * ba[0] + y * ba[1] + z * ba[2]) / l2; t = t < 0 ? 0 : t > 1 ? 1 : t; x -= ba[0] * t; y -= ba[1] * t; z -= ba[2] * t; return Math.sqrt(x * x + y * y + z * z) - r1 - (r2 - r1) * t; } }); return this;
  }
  ell(b, c, r, k = .03, m = [0, 0, 0], sub = false) {
    if (!r.length) r = [r, r, r]; const mn = Math.min(...r);
    this.p.push({ b, k, m, sub, f: (x, y, z) => { x = (x - c[0]) / r[0]; y = (y - c[1]) / r[1]; z = (z - c[2]) / r[2]; const k0 = Math.sqrt(x * x + y * y + z * z); x /= r[0]; y /= r[1]; z /= r[2]; const k1 = Math.sqrt(x * x + y * y + z * z); return k1 < 1e-6 ? -mn : k0 * (k0 - 1) / k1; } }); return this;
  }
  box(b, c, h, r, k = .001, m = [0, 0, 0], sub = false) { this.p.push({ b, k, m, sub, f: (x, y, z) => { x = Math.abs(x - c[0]) - h[0] + r; y = Math.abs(y - c[1]) - h[1] + r; z = Math.abs(z - c[2]) - h[2] + r; return Math.hypot(Math.max(x, 0), Math.max(y, 0), Math.max(z, 0)) + Math.min(Math.max(x, y, z), 0) - r; } }); return this; }
  // ring around the y axis, elliptical in x/z
  ring(b, c, rx, rz, r, h, k = .004, m = [1, 0, .3]) { this.p.push({ b, k, m, f: (x, y, z) => { x -= c[0]; y = Math.max(Math.abs(y - c[1]) - h, 0); z -= c[2]; const q = Math.hypot(x / rx, z / rz), d = (q - 1) * Math.min(rx, rz); return Math.hypot(d, y) - r; } }); return this; }
  // hoop of radius R around direction n
  tor(b, c, n, R, r, k = .004, m = [1, 0, .3]) { n = V.norm(n); this.p.push({ b, k, m, f: (x, y, z) => { x -= c[0]; y -= c[1]; z -= c[2]; const h = x * n[0] + y * n[1] + z * n[2]; return Math.hypot(Math.sqrt(Math.max(x * x + y * y + z * z - h * h, 0)) - R, h) - r; } }); return this; }
  // flat round plate facing direction n
  disc(b, c, n, R, h, k = .004, m = [0, 0, 0], sub = false) { n = V.norm(n); this.p.push({ b, k, m, sub, f: (x, y, z) => { x -= c[0]; y -= c[1]; z -= c[2]; const q = x * n[0] + y * n[1] + z * n[2], a = Math.sqrt(Math.max(x * x + y * y + z * z - q * q, 0)) - R + h * .6, e = Math.abs(q) - h * .4; return Math.hypot(Math.max(a, 0), Math.max(e, 0)) + Math.min(Math.max(a, e), 0) - h * .6; } }); return this; }
  chain(b, pts, k = .01, m = [0, 0, 0]) { for (let i = 0; i + 1 < pts.length; i++) this.cone(b, pts[i].slice(0, 3), pts[i + 1].slice(0, 3), pts[i][3], pts[i + 1][3], k, m); return this; }
  both(fn) { fn(1); fn(-1); return this; }
  d(x, y, z) {
    let d = 1e3; const P = this.p;
    for (let i = 0; i < P.length; i++) {
      const q = P[i], e = q.f(x, y, z), k = q.k;
      if (q.sub) { const h = Math.max(k - Math.abs(d + e), 0) / k; d = Math.max(d, -e) + h * h * k * .25; } else if (e < d + k) { const h = Math.max(k - Math.abs(d - e), 0) / k; d = Math.min(d, e) - h * h * k * .25; }
    } return d;
  }
  mesh(lo, hi, s, matFn) {
    const n = [0, 1, 2].map(i => Math.ceil((hi[i] - lo[i]) / s) + 1), [nx, ny, nz] = n, F = new Float32Array(nx * ny * nz), B = 6, at = (i, j, k) => i + nx * (j + ny * k), half = B * s * .5, lim = half * 1.75 * 1.7;
    for (let c = 0; c < nz; c += B) for (let b = 0; b < ny; b += B) for (let a = 0; a < nx; a += B) {
      const dc = this.d(lo[0] + a * s + half, lo[1] + b * s + half, lo[2] + c * s + half), far = Math.abs(dc) > lim;
      for (let k = c; k < Math.min(c + B, nz); k++) for (let j = b; j < Math.min(b + B, ny); j++) for (let i = a; i < Math.min(a + B, nx); i++) F[at(i, j, k)] = far ? dc : this.d(lo[0] + i * s, lo[1] + j * s, lo[2] + k * s);
    }
    const id = new Int32Array(F.length).fill(-1), verts = [], idx = [], o = this.p;
    for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
      let mask = 0; const g = []; for (let c = 0; c < 8; c++) { const v = F[at(i + (c & 1), j + (c >> 1 & 1), k + (c >> 2))]; g.push(v); if (v < 0) mask |= 1 << c; }
      if (mask === 0 || mask === 255) continue;
      let x = 0, y = 0, z = 0, m = 0; for (let c = 0; c < 8; c++) for (const bit of [1, 2, 4]) if (!(c & bit)) { const e = c | bit; if ((g[c] < 0) !== (g[e] < 0)) { const t = g[c] / (g[c] - g[e]); x += (c & 1) + (bit === 1 ? t : 0); y += (c >> 1 & 1) + (bit === 2 ? t : 0); z += (c >> 2) + (bit === 4 ? t : 0); m++; } }
      id[at(i, j, k)] = verts.length; verts.push([lo[0] + (i + x / m) * s, lo[1] + (j + y / m) * s, lo[2] + (k + z / m) * s]);
    }
    for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
      const a = F[at(i, j, k)] < 0; const q = (p, r, t, u, f) => { if (p < 0 || r < 0 || t < 0 || u < 0) return; f ? idx.push(p, r, t, p, t, u) : idx.push(p, t, r, p, u, t); };
      if (a !== F[at(i + 1, j, k)] < 0) q(id[at(i, j - 1, k - 1)], id[at(i, j, k - 1)], id[at(i, j, k)], id[at(i, j - 1, k)], a);
      if (a !== F[at(i, j + 1, k)] < 0) q(id[at(i - 1, j, k - 1)], id[at(i - 1, j, k)], id[at(i, j, k)], id[at(i, j, k - 1)], a);
      if (a !== F[at(i, j, k + 1)] < 0) q(id[at(i - 1, j - 1, k)], id[at(i, j - 1, k)], id[at(i, j, k)], id[at(i - 1, j, k)], a);
    }
    const out = [], e = s * .6;
    for (const p of verts) {
      const [x, y, z] = p, nr = V.norm([this.d(x + e, y, z) - this.d(x - e, y, z), this.d(x, y + e, z) - this.d(x, y - e, z), this.d(x, y, z + e) - this.d(x, y, z - e)]);
      const ds = o.map(q => q.sub ? 9 : q.f(x, y, z)); let mi = 0; ds.forEach((d, i) => { if (d < ds[mi] + (i > mi ? 1e-4 : 0)) mi = i; });
      const w = new Float64Array(NB); ds.forEach((d, i) => { if (d < .12) w[o[i].b] = Math.max(w[o[i].b], Math.exp(-(d - ds[mi]) / .016)); });
      const top = [...w.keys()].sort((a, b) => w[b] - w[a]).slice(0, 4), sum = top.reduce((a, b) => a + w[b], 0) || 1;
      const m = matFn ? matFn(p, o[mi].m, nr) : o[mi].m;
      out.push(...p, ...nr, m[0], m[1], m[2], 0, ...top, ...top.map(b => w[b] / sum));
    }
    return { v: out, i: idx };
  }
}
// explicit surface from rows of points; bones(u,v) gives [[bone,weight]...]
function grid(nu, nv, pos, mat, bones, cloth = () => 0) {
  const v = [], idx = [], P = []; for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) P.push(pos(i / nu, j / nv));
  const W = nu + 1, g = (i, j) => P[clamp(j, 0, nv) * W + clamp(i, 0, nu)];
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
    const n = V.norm(V.cross(V.sub(g(i + 1, j), g(i - 1, j)), V.sub(g(i, j + 1), g(i, j - 1)))), b = bones(i / nu, j / nv); while (b.length < 4) b.push([0, 0]);
    const m = mat(i / nu, j / nv); v.push(...g(i, j), ...n, ...m, cloth(i / nu, j / nv), ...b.map(q => q[0]), ...b.map(q => q[1]));
    if (i < nu && j < nv) { const a = j * W + i; idx.push(a, a + 1, a + W, a + 1, a + W + 1, a + W); }
  } return { v, i: idx };
}
// hard-edged blade: diamond cross-section along +y. rows = [y, halfWidth(x), halfThick(z)]
function blade(rows, bone, mat) {
  const v = [], idx = []; const c = (r, s) => [[r[1], r[0], 0], [0, r[0], r[2]], [-r[1], r[0], 0], [0, r[0], -r[2]]][s % 4];
  for (let k = 0; k + 1 < rows.length; k++) for (let s = 0; s < 4; s++) {
    const q = [c(rows[k], s), c(rows[k], s + 1), c(rows[k + 1], s + 1), c(rows[k + 1], s)], n = V.norm(V.cross(V.sub(q[1], q[0]), V.sub(V.mix(q[2], q[3], .5), q[0]))), b = v.length / 18;
    q.forEach((p, i) => v.push(...p, ...V.mul(n, -1), mat[0], mat[1], (i === 0 || i === 3) === (s % 2 === 0) ? mat[2] : mat[2] * .25, 0, bone, 0, 0, 0, 1, 0, 0, 0)); idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
  } return { v, i: idx };
}
function join(parts) { const v = [], i = []; for (const p of parts) { const b = v.length / 18; for (const x of p.v) v.push(x); for (const x of p.i) i.push(x + b); } return { v: new Float32Array(v), i: new Uint32Array(i) }; }
// even random points over the surface, for the light-particle effects
function scatter(m, N, seed) {
  const r = rng(seed), T = m.i.length / 3, cum = new Float64Array(T); let s = 0; const g = i => [m.v[i * 18], m.v[i * 18 + 1], m.v[i * 18 + 2]];
  for (let t = 0; t < T; t++) { const a = g(m.i[t * 3]), b = g(m.i[t * 3 + 1]), c = g(m.i[t * 3 + 2]); s += V.len(V.cross(V.sub(b, a), V.sub(c, a))); cum[t] = s; }
  const o = new Float32Array(N * 18); for (let n = 0; n < N; n++) { const x = r() * s; let lo = 0, hi = T - 1; while (lo < hi) { const q = lo + hi >> 1; cum[q] < x ? lo = q + 1 : hi = q; } let u = r(), w = r(); if (u + w > 1) { u = 1 - u; w = 1 - w; } const [a, b, c] = [0, 1, 2].map(k => m.i[lo * 3 + k] * 18); for (let k = 0; k < 10; k++) o[n * 18 + k] = m.v[a + k] * (1 - u - w) + m.v[b + k] * u + m.v[c + k] * w; for (let k = 10; k < 18; k++) o[n * 18 + k] = m.v[a + k]; } return o;
}

// ---------- skeleton ----------
const UA = .285, FA = .255, TH = .435, SHN = .42, ARM = [0, -.77, .638];
function restRig(sw) {
  const j = {}, L = (s) => [ARM[0], ARM[1], ARM[2] * s];
  j.SR = [0, 1.455, sw]; j.SL = [0, 1.455, -sw]; j.ER = V.mad(j.SR, L(1), UA); j.EL = V.mad(j.SL, L(-1), UA); j.WR = V.mad(j.ER, L(1), FA); j.WL = V.mad(j.EL, L(-1), FA);
  j.HR = [0, .94, .092]; j.HL = [0, .94, -.092]; j.KR = [0, .94 - TH, .1]; j.KL = [0, .94 - TH, -.1]; j.AR = [0, .085, .1]; j.AL = [0, .085, -.1];
  const f = (o, d, p) => limb(o, V.norm(d), p), I = M.frame([1, 0, 0], [0, 1, 0], [0, 0, 1], [0, 0, 0]), T = o => M.frame([1, 0, 0], [0, 1, 0], [0, 0, 1], o), R = Array(NB).fill(I);
  R[PEL] = T([0, .98, 0]); R[CHE] = T([0, 1.1, 0]); R[HEA] = T([0, 1.55, 0]); R[UAR] = f(j.SR, L(1), [-1, 0, 0]); R[FAR] = f(j.ER, L(1), [-1, 0, 0]); R[UAL] = f(j.SL, L(-1), [-1, 0, 0]); R[FAL] = f(j.EL, L(-1), [-1, 0, 0]);
  R[THR] = f(j.HR, V.sub(j.KR, j.HR), [1, 0, 0]); R[SHR] = f(j.KR, V.sub(j.AR, j.KR), [1, 0, 0]); R[THL] = f(j.HL, V.sub(j.KL, j.HL), [1, 0, 0]); R[SHL] = f(j.KL, V.sub(j.AL, j.KL), [1, 0, 0]); R[FTR] = T(j.AR); R[FTL] = T(j.AL);
  R[CLA] = R[CLB] = R[CLC] = R[PEL];
  return { j, sw, inv: R.map(M.rigidInv), R };
}
function limb(o, y, pole) { const x = V.orth(pole, y); return M.frame(x, y, V.cross(x, y), o); }
function ik(S, T, l1, l2, pole) {
  let d = V.sub(T, S), L = V.len(d); const mx = (l1 + l2) * .9985; if (L > mx) { d = V.mul(d, mx / L); L = mx; } if (L < Math.abs(l1 - l2) + .02) L = Math.abs(l1 - l2) + .02;
  const n = V.norm(d), p = V.orth(pole, n), a = (l1 * l1 - l2 * l2 + L * L) / (2 * L), h = Math.sqrt(Math.max(l1 * l1 - a * a, 0)), E = V.mad(V.mad(S, n, a), p, h), W = V.mad(S, n, L); return { E, W, p };
}
// pose → bone matrices. The figure faces +x with +z toward the camera; side=-1 mirrors it.
function solve(rig, P, k = 1) {
  const W = [], root = [P.x, 0, P.z || 0], bones = Array(NB);
  const pel = M.euler(P.yaw, P.pit, P.rol, [P.x, P.h, P.z || 0]);
  const wp = M.pt(pel, [0, .12, 0]), che = M.euler(P.yaw + P.cy, P.pit + P.cp, P.rol + P.cr, wp), neck = M.pt(che, [0, .45, 0]), hea = M.euler(P.hy, P.hp, P.hr, neck);
  W[PEL] = pel; W[CHE] = che; W[HEA] = hea;
  const arm = (s, tgt, pole, grip, u, f, h) => {
    const T = V.add(root, tgt), lift = clamp((T[1] - 1.45) * .25, 0, .07); let S = M.pt(che, [0.0, .355 + lift, rig.sw * s - lift * .5 * s]), wr = T, r;
    for (let i = 0; i < 3; i++) { r = ik(S, wr, UA, FA, pole); const x = V.orth(V.sub(r.W, r.E), grip); wr = V.mad(T, x, -.08); }
    r = ik(S, wr, UA, FA, pole); const x = V.orth(V.sub(r.W, r.E), grip), o = V.mad(r.W, x, .08); W[u] = limb(S, V.norm(V.sub(r.E, S)), r.p); W[f] = limb(r.E, V.norm(V.sub(r.W, r.E)), r.p); W[h] = M.frame(x, grip, V.cross(x, grip), o); return o;
  };
  const w = V.norm(P.w), hr = arm(1, P.rh, P.re, w, UAR, FAR, HAR); W[WEP] = W[HAR];
  if (P.two > .001) { const on = V.sub(V.mad(hr, w, -.17), root); arm(-1, V.mix(P.lh, on, P.two), P.le, V.norm(V.mix(P.lw, w, P.two)), UAL, FAL, HAL); } else arm(-1, P.lh, P.le, V.norm(P.lw), UAL, FAL, HAL);
  const n = V.norm(P.sn), y = V.orth(P.lw, n), hl = W[HAL]; W[OFF] = M.frame(n, y, V.cross(n, y), V.mad([hl[12], hl[13], hl[14]], n, .055));
  const leg = (s, F, t, sh, ft) => {
    const H = M.pt(pel, [0, -.04, .092 * s]), pit = F[3], yaw = F[4], ax = [Math.cos(yaw), 0, -Math.sin(yaw)], A = [F[0] - ax[0] * .085 * Math.sin(-pit) * .3, F[2] + .085 + Math.max(-pit, 0) * .11, F[1]];
    const r = ik(H, A, TH, SHN, V.add(ax, [0, .1, .12 * s])); W[t] = limb(H, V.norm(V.sub(r.E, H)), r.p); W[sh] = limb(r.E, V.norm(V.sub(r.W, r.E)), r.p); W[ft] = M.euler(yaw, -pit, 0, r.W);
  };
  leg(1, P.rf, THR, SHR, FTR); leg(-1, P.lf, THL, SHL, FTL);
  if (P.flip) { const c = [P.x, P.h + .1, P.z || 0], a = P.flip, R = M.frame([Math.cos(a), Math.sin(a), 0], [-Math.sin(a), Math.cos(a), 0], [0, 0, 1], [0, 0, 0]), o = M.pt(R, c); R[12] = c[0] - o[0]; R[13] = c[1] - o[1]; R[14] = c[2] - o[2]; for (let i = 0; i < W.length; i++) if (W[i]) W[i] = M.mul(R, W[i]); }
  if (k !== 1) for (let i = 0; i < W.length; i++) if (W[i]) { }
  return W;
}

export const col = h => [1, 3, 5].map(i => (parseInt(h.slice(i, i + 2), 16) / 255) ** 2.0);
export { V, M, clamp, lerp, smooth, rng, PEL, CHE, HEA, UAR, FAR, HAR, UAL, FAL, HAL, THR, SHR, FTR, THL, SHL, FTL, WEP, OFF, CLA, CLB, CLC, NB, Sculpt, grid, blade, join, scatter, restRig, solve };
