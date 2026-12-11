// Tiny canvas particle system: bursts, shatters, confetti, streams.

interface P {
  x: number; y: number; vx: number; vy: number; life: number; max: number; size: number; color: string;
  shape: 'dot' | 'rect' | 'star' | 'shard'; rot: number; vr: number; g: number; tx?: number; ty?: number;
}

let canvas: HTMLCanvasElement | null = null;
let ctx: CanvasRenderingContext2D | null = null;
const parts: P[] = [];
let raf = 0;

function ensure() {
  if (canvas) return;
  canvas = document.createElement('canvas');
  canvas.className = 'fx-canvas';
  document.body.appendChild(canvas);
  ctx = canvas.getContext('2d');
  const resize = () => {
    canvas!.width = innerWidth * devicePixelRatio;
    canvas!.height = innerHeight * devicePixelRatio;
    ctx!.setTransform(devicePixelRatio, 0, 0, devicePixelRatio, 0, 0);
  };
  resize();
  addEventListener('resize', resize);
}

let last = 0;

function loop(now: number) {
  if (!ctx || !canvas) return;
  // time-based: lifetimes are in 60fps frames even if the tab throttles
  const dt = last ? Math.min(6, (now - last) / 16.67) : 1;
  last = now;
  ctx.clearRect(0, 0, innerWidth, innerHeight);
  for (let i = parts.length - 1; i >= 0; i--) {
    const p = parts[i];
    p.life += dt;
    if (p.tx !== undefined && p.ty !== undefined) {
      // homing stream
      const k = Math.min(1, p.life / p.max);
      p.vx += (p.tx - p.x) * 0.02 * k;
      p.vy += (p.ty - p.y) * 0.02 * k;
      p.vx *= 0.9;
      p.vy *= 0.9;
    } else {
      p.vy += p.g;
      p.vx *= 0.99;
    }
    p.x += p.vx;
    p.y += p.vy;
    p.rot += p.vr;
    const a = 1 - p.life / p.max;
    if (a <= 0) {
      parts.splice(i, 1);
      continue;
    }
    ctx.save();
    ctx.globalAlpha = Math.min(1, a * 1.5);
    ctx.translate(p.x, p.y);
    ctx.rotate(p.rot);
    ctx.fillStyle = p.color;
    ctx.shadowColor = p.color;
    ctx.shadowBlur = p.shape === 'dot' ? 8 : 0;
    if (p.shape === 'dot') {
      ctx.beginPath();
      ctx.arc(0, 0, p.size, 0, Math.PI * 2);
      ctx.fill();
    } else if (p.shape === 'rect') {
      ctx.fillRect(-p.size, -p.size / 2, p.size * 2, p.size);
    } else if (p.shape === 'shard') {
      ctx.beginPath();
      ctx.moveTo(0, -p.size * 1.5);
      ctx.lineTo(p.size, p.size);
      ctx.lineTo(-p.size, p.size * 0.6);
      ctx.closePath();
      ctx.fill();
    } else {
      ctx.beginPath();
      for (let k = 0; k < 10; k++) {
        const r = k % 2 ? p.size * 0.45 : p.size;
        ctx.lineTo(Math.cos((k * Math.PI) / 5) * r, Math.sin((k * Math.PI) / 5) * r);
      }
      ctx.fill();
    }
    ctx.restore();
  }
  if (parts.length) raf = requestAnimationFrame(loop);
  else {
    raf = 0;
    last = 0;
    ctx.clearRect(0, 0, innerWidth, innerHeight);
  }
}

function kick() {
  if (!raf) raf = requestAnimationFrame(loop);
}

function rnd(a: number, b: number) {
  return a + Math.random() * (b - a);
}

export function burst(x: number, y: number, colors: string[], count = 40, shape: P['shape'] = 'dot', power = 6) {
  ensure();
  for (let i = 0; i < count; i++) {
    const ang = rnd(0, Math.PI * 2);
    const sp = rnd(power * 0.3, power);
    parts.push({ x, y, vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp, life: 0, max: rnd(30, 60), size: rnd(2, 5), color: colors[i % colors.length], shape, rot: rnd(0, 6), vr: rnd(-0.2, 0.2), g: 0.12 });
  }
  kick();
}

export function shatter(rect: DOMRect, colors: string[]) {
  ensure();
  const cx = rect.left + rect.width / 2;
  const cy = rect.top + rect.height / 2;
  for (let i = 0; i < 36; i++) {
    const x = rnd(rect.left, rect.right);
    const y = rnd(rect.top, rect.bottom);
    parts.push({ x, y, vx: (x - cx) * 0.08 + rnd(-1, 1), vy: (y - cy) * 0.08 - rnd(1, 4), life: 0, max: rnd(40, 70), size: rnd(4, 9), color: colors[i % colors.length], shape: 'shard', rot: rnd(0, 6), vr: rnd(-0.3, 0.3), g: 0.25 });
  }
  kick();
}

export function stream(from: { x: number; y: number }, to: { x: number; y: number }, colors: string[], count = 30) {
  ensure();
  for (let i = 0; i < count; i++) {
    parts.push({ x: from.x + rnd(-20, 20), y: from.y + rnd(-20, 20), vx: rnd(-6, 6), vy: rnd(-6, 2), life: -i, max: 70, size: rnd(2, 4), color: colors[i % colors.length], shape: 'dot', rot: 0, vr: 0, g: 0, tx: to.x, ty: to.y });
  }
  kick();
}

export function confetti(colors: string[], count = 160) {
  ensure();
  for (let i = 0; i < count; i++) {
    parts.push({ x: rnd(0, innerWidth), y: rnd(-200, -10), vx: rnd(-2, 2), vy: rnd(1, 4), life: 0, max: rnd(140, 220), size: rnd(4, 8), color: colors[i % colors.length], shape: i % 3 === 0 ? 'star' : 'rect', rot: rnd(0, 6), vr: rnd(-0.2, 0.2), g: 0.05 });
  }
  kick();
}

export function centerOf(el: Element | null | undefined): { x: number; y: number } {
  if (!el) return { x: innerWidth / 2, y: innerHeight / 2 };
  const r = el.getBoundingClientRect();
  return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
}
