// Whole-screen effects for the flat battles: lights, shockwaves, cracks, lightning, slashes and flying debris.
// Only transform and opacity move. Glows are small pictures scaled up, so they cost old devices little memory.
import type { Rank } from '../engine/types';
import { ART, type ArtName } from './art';
import { FLAT_BLAST } from './moves';

export interface Point { x: number; y: number }
type Frame = { t: string; o?: number; at?: number };

const BASE = 240; // layout size of every scaled-up picture
const FLASH_GAP = 500; // ms between bright flashes: never more than two a second
const MOST = 90; // pieces on screen at once
let lastFlash = -1e9;
let load = 1; // share of the pieces this device can draw smoothly; only ever goes down

const rnd = (a: number, b: number) => a + Math.random() * (b - a);
const put = (p: Point, turn = 0, sx = 1, sy = sx) => `translate(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px) translate(-50%, -50%) rotate(${turn}deg) scale(${sx.toFixed(3)}, ${sy.toFixed(3)})`;
/** Folds a path back into the screen, so pieces bounce off its edges. */
export const fold = (v: number, max: number) => {
  const m = ((v % (2 * max)) + 2 * max) % (2 * max);
  return m > max ? 2 * max - m : m;
};
/** Where a flying piece is after 0..1 of its life. It leaves through the floor at the end. */
export const flight = (p: Point, vx: number, vy: number, W: number, H: number, u: number): Point => ({
  x: fold(p.x + vx * u, W),
  y: Math.abs(p.y + vy * u + H * 1.5 * u * u),
});

export function createScreen(o: { box: HTMLElement; back: HTMLElement; front: HTMLElement; speed: number; calm: boolean; compact: boolean }) {
  const { box, back, front, speed: S, calm } = o;
  // Fast speed packs the blows close together: only the winning blow lights the screen there, and it fades at a calmer pace
  const quick = S < 0.7;
  let bright = false; // inside a winning blow
  let live = 0, raf = 0, stopped = false;
  const size = () => { const W = box.clientWidth, H = box.clientHeight; return { W, H, D: Math.hypot(W, H) }; };
  const count = (n: number) => (calm ? 0 : Math.max(2, Math.round(n * load * (o.compact ? 0.5 : 1) * (quick ? 0.7 : 1))));

  // slow frames mean fewer pieces from here on
  let before = 0, avg = 16, checked = 0;
  const watch = (now: number) => {
    const dt = now - before;
    if (before && dt < 250) avg += (dt - avg) * 0.08;
    before = now;
    if (avg > 28 && now - checked > 600) {
      checked = now;
      load = Math.max(0.3, load * 0.75);
    }
    raf = requestAnimationFrame(watch);
  };
  raf = requestAnimationFrame(watch);

  const make = (where: HTMLElement, cls: string, side: number, html = '', w = BASE, h = w) => {
    const el = document.createElement('div');
    el.className = `flat-scr ${cls} side-${side}`;
    el.style.width = `${w}px`;
    el.style.height = `${h}px`;
    el.innerHTML = html;
    where.append(el);
    return el;
  };
  const go = (el: HTMLElement, frames: Frame[], ms: number, easing = 'cubic-bezier(.15,.8,.3,1)', delay = 0) => {
    live++;
    const S = bright ? Math.max(o.speed, 0.75) : o.speed;
    el.animate(frames.map((f) => ({ transform: f.t, opacity: f.o ?? 1, ...(f.at === undefined ? {} : { offset: f.at }) })), { duration: ms * S, delay: delay * S, easing, fill: 'both' });
    // a timer, not the animation's end: covered windows pause animations
    setTimeout(() => { live--; el.remove(); }, (ms + delay) * S + 30);
  };

  // ---------- light ----------
  /** The whole screen lights up for a moment. Peaks together with light, edges and the fireball (~170 ms), so a blow is one flash, not three. */
  const flash = (p: Point, side: number, a = 0.8) => {
    const now = performance.now();
    if (calm || stopped || now - lastFlash < FLASH_GAP) return;
    lastFlash = now;
    const s = (size().D / BASE) * 2.1;
    go(make(front, 'scr-flash', side), [{ t: put(p, 0, s * 0.8), o: 0 }, { t: put(p, 0, s), o: a, at: 0.24 }, { t: put(p, 0, s * 0.9), o: 0 }], 720, 'linear');
  };
  /** A lamp at p that reaches across the screen. */
  const light = (p: Point, side: number, k = 1, ms = 900) => {
    if (quick && !bright) return;
    const s = (size().D / BASE) * 1.5 * k;
    go(make(back, 'scr-glow', side), [{ t: put(p, 0, s * 0.35), o: 0 }, { t: put(p, 0, s), o: 0.7, at: 0.2 }, { t: put(p, 0, s * 1.1), o: 0 }], ms, 'ease-out');
  };
  /** Colour glows in from all four edges of the screen. */
  const edges = (side: number, a = 0.6, ms = 800, cls = '') => {
    const { W, H } = size(), t = put({ x: W / 2, y: H / 2 }, 0, W / BASE + 0.02, H / BASE + 0.02);
    go(make(front, `scr-edges ${cls}`, side), [{ t, o: 0 }, { t, o: a, at: 0.25 }, { t, o: 0 }], ms, 'ease-out');
  };
  const rays = (p: Point, side: number, ms = 1300, a = 0.75) => {
    const s = (size().D / BASE) * 1.7, wedge = Array.from({ length: 12 }, (_, n) => {
      const b = (n / 12) * Math.PI * 2, w = n % 2 ? 0.07 : 0.13;
      return `M0 0L${(Math.cos(b - w) * 60).toFixed(1)} ${(Math.sin(b - w) * 60).toFixed(1)}L${(Math.cos(b + w) * 60).toFixed(1)} ${(Math.sin(b + w) * 60).toFixed(1)}Z`;
    }).join('');
    go(make(back, 'scr-rays', side, `<svg viewBox="-60 -60 120 120"><path d="${wedge}"/></svg>`), [{ t: put(p, 0, s * 0.2), o: 0 }, { t: put(p, 14, s), o: a, at: 0.25 }, { t: put(p, calm ? 14 : 40, s), o: 0 }], ms, 'ease-out');
  };

  // ---------- blows ----------
  /** A shockwave that runs off every side of the screen. */
  const shock = (p: Point, side: number, k = 1, delay = 0, ms = 720) => {
    const s = (size().D / BASE) * 2.1 * k;
    go(make(back, 'scr-shock', side), [{ t: put(p, 0, 0.1), o: 0 }, { t: put(p, 0, s * 0.12), o: 0.7, at: 0.08 }, { t: put(p, 0, s), o: 0 }], ms, 'cubic-bezier(.2,.6,.4,1)', delay);
  };
  const lines = (where: HTMLElement, cls: string, side: number, d: string, ms: number, delay = 0, hold = 0.5) => {
    const { W, H } = size(), t = put({ x: W / 2, y: H / 2 });
    go(make(where, cls, side, `<svg viewBox="0 0 ${W} ${H}"><path class="wide" d="${d}"/><path d="${d}"/></svg>`, W, H), [{ t, o: 0 }, { t, o: 1, at: 0.06 }, { t, o: 0.85, at: hold }, { t, o: 0 }], ms, 'linear', delay);
  };
  /** The glass of the screen cracks from p out to its edges. */
  const crack = (p: Point, side: number, k = 1) => {
    const { D } = size(), arms = o.compact ? 7 : 10, ends: Point[][] = [];
    let d = '';
    for (let n = 0; n < arms; n++) {
      let a = (n / arms) * Math.PI * 2 + rnd(-0.2, 0.2), x = p.x, y = p.y;
      const reach = D * rnd(0.22, 0.6) * k, arm: Point[] = [];
      d += `M${x.toFixed(0)} ${y.toFixed(0)}`;
      for (let j = 0; j < 5; j++) {
        a += rnd(-0.28, 0.28);
        x += (Math.cos(a) * reach) / 5;
        y += (Math.sin(a) * reach) / 5;
        arm.push({ x, y });
        d += `L${x.toFixed(0)} ${y.toFixed(0)}`;
      }
      ends.push(arm);
    }
    // a few threads between the arms, like a web
    for (let n = 0; n < arms; n++) for (const j of [0, 2]) if (Math.random() < 0.7) {
      const a = ends[n][j], b = ends[(n + 1) % arms][j];
      d += `M${a.x.toFixed(0)} ${a.y.toFixed(0)}L${b.x.toFixed(0)} ${b.y.toFixed(0)}`;
    }
    lines(front, 'scr-crack', side, d, 1150, 0, 0.6);
  };
  /** Lightning from the top of the screen down to p. */
  const bolt = (p: Point, side: number, delay = 0) => {
    const { W, H } = size(), top = Math.min(W, Math.max(0, p.x + rnd(-0.4, 0.4) * W)), n = 9;
    let d = `M${top.toFixed(0)} -10`, twig = '';
    for (let j = 1; j <= n; j++) {
      const u = j / n, x = top + (p.x - top) * u + (j < n ? rnd(-1, 1) * W * 0.06 : 0), y = p.y * u;
      d += `L${x.toFixed(0)} ${y.toFixed(0)}`;
      if (j === 3 || j === 6) twig += `M${x.toFixed(0)} ${y.toFixed(0)}l${(rnd(-1, 1) * W * 0.12).toFixed(0)} ${(H * 0.07).toFixed(0)}l${(rnd(-1, 1) * W * 0.08).toFixed(0)} ${(H * 0.06).toFixed(0)}`;
    }
    lines(front, 'scr-bolt', side, d + twig, 620, delay, 0.45);
  };
  /** One cut from edge to edge. */
  const slash = (p: Point, side: number, turn: number, delay = 0, k = 1) => {
    const long = (size().D / BASE) * 2.2;
    go(make(front, 'scr-slash', side, '', BASE, 26), [{ t: put(p, turn, 0.02, 0.5 * k), o: 1 }, { t: put(p, turn, long, 1.1 * k), o: 1, at: 0.22 }, { t: put(p, turn, long, 0.8 * k), o: 1, at: 0.5 }, { t: put(p, turn, long, 0), o: 0 }], 640, 'linear', delay);
  };
  /** A pillar of light from the top of the screen to the bottom. */
  const pillar = (x: number, side: number, wide: number, delay = 0, cls = '') => {
    if (quick && !bright) return;
    const { H } = size(), p = { x, y: H / 2 }, sy = H / BASE + 0.1, sx = wide / BASE;
    go(make(back, `scr-pillar ${cls}`, side), [{ t: put(p, 0, sx * 0.05, sy), o: 0 }, { t: put(p, 0, sx, sy), o: 0.75, at: 0.2 }, { t: put(p, 0, sx * 0.9, sy), o: 0.6, at: 0.6 }, { t: put(p, 0, sx * 0.1, sy), o: 0 }], 1200, 'ease-out', delay);
  };

  /** A ball of fire bursts at p and rolls outwards. */
  const fireball = (p: Point, side: number, k = 1) => {
    const { W, H } = size(), s = (Math.min(W, H) / BASE) * k, puffs = Math.max(calm ? 0 : 4, count(11));
    for (let j = 0; j < puffs; j++) {
      const a = (j / puffs) * Math.PI * 2 + rnd(-0.3, 0.3), far = Math.min(W, H) * rnd(0.2, 0.46) * k, z = s * rnd(0.3, 0.62);
      const end = { x: p.x + Math.cos(a) * far, y: p.y + Math.sin(a) * far - H * 0.03 };
      go(make(front, `scr-puff heat-${j % 3}`, side), [{ t: put(p, 0, z * 0.2), o: 1 }, { t: put({ x: p.x + (end.x - p.x) * 0.75, y: p.y + (end.y - p.y) * 0.75 }, 0, z), o: 0.9, at: 0.26 }, { t: put(end, 0, z * 1.25), o: 0 }], 660, 'linear');
    }
    go(make(front, 'scr-core', side), [{ t: put(p, 0, s * 0.15), o: 1 }, { t: put(p, 0, s * 0.95), o: 1, at: 0.28 }, { t: put(p, 0, s * 1.2), o: 0 }], 620, 'linear');
  };

  // ---------- pieces ----------
  /** Pieces fly from p over the whole screen and bounce off its edges. */
  const debris = (p: Point, side: number, n: number, kind = 'shard', force = 1) => {
    const { W, H } = size(), total = count(n);
    for (let j = 0; j < total && live < MOST; j++) {
      const a = (j / total) * Math.PI * 2 + rnd(-0.3, 0.3), v = rnd(0.45, 1.25) * force, px = rnd(12, 32) * (o.compact ? 0.6 : 1);
      const vx = Math.cos(a) * W * v, vy = Math.sin(a) * H * 0.8 * v - H * 0.45 * force, spin = rnd(-900, 900);
      const el = make(front, `scr-bit ${kind} tint-${j % 4}`, side, '', px, kind === 'spark' ? px * 0.3 : px);
      go(el, [0, 0.12, 0.26, 0.42, 0.6, 0.8, 1].map((u) => ({ t: put(flight(p, vx, vy, W, H, u), spin * u, 1 - u * 0.4), o: u > 0.7 ? (1 - u) * 3 : 1, at: u })), rnd(900, 1500), 'linear');
    }
  };
  /** Streaks pulled in from the edges of the screen, before a big blow. */
  const gather = (p: Point, side: number) => {
    const { D } = size(), total = count(14);
    for (let j = 0; j < total; j++) {
      const a = (j / total) * Math.PI * 2 + rnd(-0.2, 0.2), far = D * rnd(0.4, 0.62), deg = (a * 180) / Math.PI;
      const from = { x: p.x + Math.cos(a) * far, y: p.y + Math.sin(a) * far }, near = { x: p.x + Math.cos(a) * 40, y: p.y + Math.sin(a) * 40 };
      go(make(back, 'scr-bit streak', side, '', 90, 4), [{ t: put(from, deg, 0.4, 1), o: 0 }, { t: put({ x: (from.x + near.x) / 2, y: (from.y + near.y) / 2 }, deg, 1.4, 1), o: 0.9, at: 0.6 }, { t: put(near, deg, 0.2, 1), o: 0 }], 380, 'ease-in', rnd(0, 90));
    }
  };
  /** Drawings fall over the whole width of the screen. */
  const rain = (art: ArtName, side: number, n: number, px: number) => {
    const { W, H } = size(), total = count(n);
    for (let j = 0; j < total && live < MOST; j++) {
      const x = ((j + rnd(0.1, 0.9)) / total) * W, w = px * rnd(0.7, 1.3), turn = rnd(-260, 260);
      go(make(front, 'scr-art', side, ART[art], w), [{ t: put({ x, y: -w }, 0) }, { t: put({ x: x + rnd(-40, 40), y: H * 0.7 }, turn * 0.7), at: 0.7 }, { t: put({ x: x + rnd(-60, 60), y: H + w }, turn), o: 0.2 }], rnd(900, 1500), 'ease-in', rnd(0, 260));
    }
  };
  /** Drawings blow across the whole screen, from the attacker's side to the other. */
  const storm = (art: ArtName, side: number, n: number, px: number) => {
    const { W, H } = size(), total = count(n), k = side ? -1 : 1;
    for (let j = 0; j < total && live < MOST; j++) {
      const y = ((j + rnd(0.1, 0.9)) / total) * H, w = px * rnd(0.7, 1.3), from = side ? W + w : -w;
      go(make(front, 'scr-art', side, ART[art], w), [{ t: put({ x: from, y }, 0) }, { t: put({ x: from + k * (W / 2 + w), y: y - H * 0.08 }, k * 300), at: 0.5 }, { t: put({ x: from + k * (W + 2 * w), y: y + H * 0.05 }, k * 620) }], rnd(620, 950), 'linear', rnd(0, 260));
    }
  };
  /** One huge drawing slams onto the screen. */
  const slam = (art: ArtName, p: Point, side: number, turn = 0, k = 0.8) => {
    const { W, H } = size(), s = (Math.min(W, H) * k) / BASE;
    go(make(front, 'scr-art', side, ART[art]), [{ t: put(p, turn, s * 2), o: 0 }, { t: put(p, turn, s), o: 0.8, at: 0.2 }, { t: put(p, turn, s * 0.97), o: 0.6, at: 0.5 }, { t: put(p, turn, s), o: 0 }], 820, 'ease-out');
  };
  /** A drawing bounces off the edges of the screen, sparking at each one. */
  const ricochet = (art: ArtName, p: Point, side: number, px: number) => {
    if (calm) return;
    const { W, H } = size(), k = side ? 1 : -1, wall = side ? W - px / 2 : px / 2; // back past its owner
    const stops: Point[] = [p, { x: p.x + (W / 2 - p.x) * 0.6, y: px / 2 }, { x: wall, y: H * 0.42 }, { x: wall - k * W * 0.35, y: H + px }];
    go(make(front, 'scr-art', side, ART[art], px), stops.map((q, n) => ({ t: put(q, -k * 280 * n), at: [0, 0.3, 0.6, 1][n] })), 1000, 'linear');
    for (const n of [1, 2]) setTimeout(() => { if (!stopped) { debris(stops[n], side, 5, 'spark', 0.4); light(stops[n], side, 0.35, 420); } }, [0, 300, 600][n] * S);
  };
  const dome = (p: Point, side: number, k = 1, ms = 1200) => {
    const s = (Math.min(size().W, size().H) / BASE) * 1.05 * k;
    go(make(back, 'scr-dome', side), [{ t: put(p, 0, s * 0.2), o: 0 }, { t: put(p, 0, s * 1.06), o: 1, at: 0.2 }, { t: put(p, 0, s), o: 0.8, at: 0.7 }, { t: put(p, 0, s * 1.5), o: 0 }], ms, 'ease-out');
  };
  const shake = (px: number) => {
    if (calm) return;
    const n = o.compact ? px * 0.4 : px;
    box.animate([[0, 0], [1, -0.6], [-0.9, 0.7], [0.7, 0.4], [-0.5, -0.4], [0.25, 0.2], [0, 0]].map(([x, y]) => ({ transform: `translate(${x * n}px, ${y * n}px) rotate(${x * n * 0.03}deg)` })), { duration: 460 * S });
  };

  // ---------- spotlights ----------
  const lamps: (HTMLElement | null)[] = [null, null];
  /** A lamp above each card, swaying a little. */
  const spot = (i: number, p: Point | null, wide = 0) => {
    lamps[i]?.remove();
    lamps[i] = null;
    if (!p) return;
    const el = (lamps[i] = make(back, 'scr-spot', i, `<svg viewBox="0 0 100 100" preserveAspectRatio="none"><defs><linearGradient id="flat-lamp" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".55"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient></defs><path d="M44 0H56L100 100H0Z" fill="url(#flat-lamp)"/></svg>`));
    const t = (r: number) => `translate(${p.x - BASE / 2}px, -12px) rotate(${r}deg) scale(${(wide / BASE).toFixed(3)}, ${((p.y + wide * 0.6) / BASE).toFixed(3)})`;
    el.style.transform = t(0);
    el.animate([{ opacity: 0 }, { opacity: 0.5 }], { duration: 400 * S });
    if (!calm) el.animate([{ transform: t(-4) }, { transform: t(4) }], { duration: 2600, direction: 'alternate', iterations: Infinity, easing: 'ease-in-out' });
  };
  const dim = (i: number, a: number) => { if (lamps[i]) lamps[i]!.style.opacity = String(a); };

  // ---------- put together ----------
  /** A blow that was stopped: sparks and a short light. */
  const block = (p: Point, side: number) => {
    light(p, side, 0.6, 600);
    shock(p, 1 - side, 0.45, 0, 520);
    debris(p, 1 - side, 10, 'spark', 0.7);
    shake(7);
  };
  /** The winning blow: a full-screen explosion with the card's own signature. */
  const blast = (rank: Rank, p: Point, side: number) => {
    const { W, H } = size(), k = side ? -1 : 1, px = Math.min(W, H) * 0.09;
    bright = true;
    flash(p, side);
    fireball(p, side);
    light(p, side, 1.1, 1100);
    edges(side);
    shock(p, side);
    shake(16);
    for (const b of FLAT_BLAST[rank]) {
      switch (b) {
        case 'shards': debris(p, side, 24); break;
        case 'confetti': debris(p, side, 40, 'confetti', 1.2); break;
        case 'sparks': debris(p, side, 22, 'spark', 1.2); break;
        case 'crack': crack(p, side); break;
        case 'rays': rays(p, side); break;
        case 'lance': slash(p, side, 0, 0, 2.2); slash(p, side, 0, 90, 0.8); break;
        case 'cut': slash(p, side, k * 38, 0, 1.6); break;
        case 'backcut': slash(p, side, -k * 38, 0, 1.4); break;
        case 'cross': slash(p, side, 40, 0, 1.2); slash(p, side, -40, 50, 1.2); break;
        case 'claws': for (const n of [-1, 0, 1]) slash({ x: p.x + n * W * 0.13, y: p.y }, side, k * 62, (n + 1) * 20, 1.1); break;
        case 'bolts': for (const n of [0, 1, 2]) bolt({ x: p.x + (n - 1) * W * 0.12, y: p.y }, side, n * 60); break;
        case 'pillar': pillar(p.x, side, W * 0.5, 0, 'gold'); break;
        case 'heaven': for (const n of [0, 1, 2, 3, 4]) pillar(W * (0.1 + n * 0.2), side, W * 0.22, Math.abs(n - 2) * 90, 'gold'); break;
        case 'waves': for (const n of [1, 2, 3]) shock(p, side, 1, n * 150, 900); break;
        case 'nova': rays(p, side, 1500, 0.95); slam('star', p, side, 20, 1); break;
        case 'hand': slam('hand', { x: W / 2, y: H * 0.48 }, side, k * 14, 0.9); break;
        case 'd20': slam('d20', p, side, k * 12, 0.7); break;
        case 'dome': dome(p, side, 1.1, 900); break;
        case 'cards': storm('cards', side, 16, px); break;
        case 'dice': rain('die', side, 10, px * 0.8); break;
        case 'crowns': rain('crown', side, 9, px); break;
        case 'stars': storm('magic', side, 12, px * 0.8); break;
        case 'halos': rain('halo', side, 9, px); break;
        case 'quake': shock({ x: p.x, y: H }, side, 0.9, 120); setTimeout(() => { if (!stopped) shake(12); }, 480 * S); break;
      }
    }
    bright = false;
  };

  return {
    flash, fireball, light, edges, rays, shock, crack, bolt, slash, pillar, debris, gather, rain, storm, slam, ricochet, dome, shake, spot, dim, block, blast,
    stop: () => { stopped = true; cancelAnimationFrame(raf); back.replaceChildren(); },
  };
}

let warmed = false;
/** Draws every kind of effect once, almost invisibly and one at a time, so the first explosion doesn't stutter. */
export function warmFlat() {
  if (warmed) return;
  warmed = true;
  const line = '<svg viewBox="0 0 100 100"><path class="wide" d="M0 0L50 60L100 20"/><path d="M0 0L50 60L100 20"/></svg>';
  const kinds = ['scr-flash', 'scr-glow', 'scr-edges', 'scr-core', 'scr-puff heat-0', 'scr-puff heat-1', 'scr-puff heat-2', 'scr-shock', 'scr-dome', 'scr-rays', 'scr-crack', 'scr-bolt', 'scr-slash', 'scr-pillar', 'scr-pillar gold', 'scr-bit shard', 'scr-bit spark', 'scr-bit streak', 'scr-bit confetti', 'scr-art'];
  kinds.forEach((kind, n) => setTimeout(() => {
    const el = document.createElement('div');
    el.className = `flat-scr flat-warm ${kind}`;
    el.innerHTML = kind === 'scr-art' ? ART.impact + ART.star : /rays|crack|bolt/.test(kind) ? line : '';
    document.body.append(el);
    el.animate([{ transform: 'translate(20px, 20px) rotate(3deg) scale(.5)' }, { transform: 'translate(60px, 60px) rotate(9deg) scale(4)' }], 160);
    setTimeout(() => el.remove(), 170);
  }, 100 + n * 90));
}
