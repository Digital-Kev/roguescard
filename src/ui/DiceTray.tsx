// Dice thrown into the arena: 3D cubes fly in from their owner's side, bounce off the
// screen edges like the walls of a box, tumble to a stop showing the rolled face, then
// glide to their owner's value line. Every throw takes a new random path (cosmetic
// randomness only: the rolled values come from the engine).
import { useEffect, useRef, useState } from 'react';
import type { Roll } from '../engine/types';
import { sfx } from '../audio/audio';

export interface TrayDie {
  roll: Roll;
  side: 'atk' | 'def';
  slot: number; // index within its owner's rolls
}

export const RANGE: Record<Roll['die'], [number, number]> = { d6: [1, 6], d20: [1, 20], high: [8, 15], low: [0, 5] };
const DIE_LABEL: Record<Roll['die'], string> = { d6: 'd6', d20: 'd20', high: '8–15', low: '0–5' };

const rnd = (a: number, b: number) => a + Math.random() * (b - a);

/** Six face values: the rolled value in front (face 0), random others around it. */
function faceValues(roll: Roll): number[] {
  const [lo, hi] = RANGE[roll.die];
  const pool: number[] = [];
  for (let v = lo; v <= hi; v++) if (v !== roll.value) pool.push(v);
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  return [roll.value, ...Array.from({ length: 5 }, (_, i) => pool[i % pool.length])];
}

const PIPS: Record<number, number[]> = { 1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] };

export function DieFace({ die, value }: { die: Roll['die']; value: number }) {
  if (die === 'd6' && PIPS[value]) {
    return (
      <span className="die-pips">
        {Array.from({ length: 9 }, (_, i) => <i key={i} className={PIPS[value].includes(i) ? 'on' : ''} />)}
      </span>
    );
  }
  return <span className="num">{value}</span>;
}

/** The small label under a die: its range. */
export function DieLabel({ die }: { die: Roll['die'] }) {
  return <small>{DIE_LABEL[die]}</small>;
}

export function DiceTray({ dice, speed, onSettled }: { dice: TrayDie[]; speed: number; onSettled: () => void }) {
  const box = useRef<HTMLDivElement>(null);
  const els = useRef<(HTMLDivElement | null)[]>([]);
  const [faces] = useState(() => dice.map((d) => faceValues(d.roll)));
  const doneRef = useRef(onSettled);
  useEffect(() => {
    doneRef.current = onSettled;
  }, [onSettled]);

  useEffect(() => {
    const root = box.current;
    if (!root) return;
    const S = Math.max(speed, 0.3);
    const R = root.getBoundingClientRect();
    const W = R.width;
    const H = R.height;
    const D = els.current[0]?.offsetWidth || 48;
    const top = H * 0.24;
    const bottom = H * 0.8 - D;
    const left = 6;
    const right = W - D - 6;
    let lastSound = 0;

    const st = dice.map((d, i) => {
      const fromLeft = d.side === 'atk';
      return {
        x: fromLeft ? -D * 1.4 : W + D * 0.4,
        y: rnd(top, bottom),
        vx: (fromLeft ? 1 : -1) * rnd(1.05, 1.6) * Math.max(W, 420),
        vy: rnd(-0.9, 0.9) * (bottom - top) * 1.6,
        rx: rnd(0, 360),
        ry: rnd(0, 360),
        rz: rnd(-25, 25),
        spin: rnd(0.8, 1.25), // how freely this die tumbles
        delay: i * 140 + rnd(0, 120),
        inside: false,
        settled: false,
        squash: 0,
      };
    });

    const draw = (i: number) => {
      const el = els.current[i];
      const s = st[i];
      if (!el) return;
      const q = 1 - s.squash * 0.18;
      el.style.transform = `translate(${s.x}px, ${s.y}px) scale(${2 - q}, ${q})`;
      const cube = el.firstElementChild as HTMLElement | null;
      if (cube) cube.style.transform = `rotateZ(${s.rz}deg) rotateX(${s.rx}deg) rotateY(${s.ry}deg)`;
      el.style.opacity = '1';
    };

    let raf = 0;
    let start = 0;
    let prev = 0;
    let finished = false;
    const timers: number[] = [];
    const nearest = (a: number) => Math.round(a / 360) * 360;

    const glide = () => {
      // each die flies to its owner's slot under the value line
      const anims: Promise<unknown>[] = [];
      dice.forEach((d, i) => {
        const el = els.current[i];
        const slot = root.parentElement?.querySelector(`[data-die-slot="${d.side}-${d.slot}"]`);
        if (!el || !slot) return;
        const r = slot.getBoundingClientRect();
        const k = r.width / D;
        const s = st[i];
        const a = el.animate(
          [
            { transform: `translate(${s.x}px, ${s.y}px) scale(1)` },
            { transform: `translate(${r.left - R.left - (D - r.width) / 2}px, ${r.top - R.top - (D - r.height) / 2}px) scale(${k})` },
          ],
          { duration: 420 * S, easing: 'cubic-bezier(.3,.7,.3,1)', fill: 'forwards' },
        );
        anims.push(a.finished.catch(() => undefined));
      });
      Promise.all(anims).then(() => doneRef.current());
    };

    const tick = (now: number) => {
      if (!start) start = prev = now;
      const dt = Math.min(0.05, (now - prev) / 1000) / S;
      prev = now;
      const t = (now - start) / S;
      let allSettled = true;
      st.forEach((s, i) => {
        if (s.settled) return;
        allSettled = false;
        if (t < s.delay) return;
        s.x += s.vx * dt;
        s.y += s.vy * dt;
        // a die is inside the box once it has fully entered; from then on the edges are walls
        if (!s.inside && s.x > left && s.x < right) s.inside = true;
        let hit = false;
        if (s.inside) {
          if (s.x < left) { s.x = left; s.vx = Math.abs(s.vx) * rnd(0.62, 0.82); s.vy += rnd(-90, 90); hit = true; }
          if (s.x > right) { s.x = right; s.vx = -Math.abs(s.vx) * rnd(0.62, 0.82); s.vy += rnd(-90, 90); hit = true; }
        }
        if (s.y < top) { s.y = top; s.vy = Math.abs(s.vy) * rnd(0.6, 0.8); hit = true; }
        if (s.y > bottom) { s.y = bottom; s.vy = -Math.abs(s.vy) * rnd(0.6, 0.8); hit = true; }
        if (hit) {
          s.squash = 1;
          s.rz += rnd(-30, 30);
          if (now - lastSound > 60) {
            lastSound = now;
            sfx('bounce');
          }
        }
        s.squash = Math.max(0, s.squash - dt * 7);
        const v = Math.hypot(s.vx, s.vy);
        // rolling friction; the last stretch brakes harder so every throw lands in time
        const k = v > 140 ? 1.25 : 5.5;
        const f = Math.exp(-k * dt);
        s.vx *= f;
        s.vy *= f;
        if (v > 140) {
          // tumble: a cube rolling a distance D turns about 90°
          s.ry += ((s.vx * dt) / D) * 90 * s.spin;
          s.rx -= ((s.vy * dt) / D) * 90 * s.spin;
        } else {
          // come to rest flat with the rolled face up
          const e = Math.min(1, dt * 9);
          s.rx += (nearest(s.rx) - s.rx) * e;
          s.ry += (nearest(s.ry) - s.ry) * e;
          s.rz += (0 - s.rz) * e;
          if (v < 8 && Math.abs(nearest(s.rx) - s.rx) < 1 && Math.abs(nearest(s.ry) - s.ry) < 1) {
            s.rx = nearest(s.rx);
            s.ry = nearest(s.ry);
            s.rz = 0;
            s.squash = 0;
            s.settled = true;
            sfx('dieLand');
          }
        }
        draw(i);
      });
      if (allSettled || t > 5000) {
        if (finished) return;
        finished = true;
        st.forEach((s, i) => {
          s.rx = nearest(s.rx);
          s.ry = nearest(s.ry);
          s.rz = 0;
          s.squash = 0;
          draw(i);
          els.current[i]?.classList.add('landed');
        });
        // hold so everyone can read the dice, then hand them to their owners
        timers.push(window.setTimeout(glide, 650 * S));
        return;
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      timers.forEach(clearTimeout);
    };
    // the tray is mounted once per roll
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="dice-tray" ref={box} aria-hidden="true">
      {dice.map((d, i) => (
        <div key={i} className={`tray-die die-${d.roll.die} side-${d.side}`} ref={(el) => { els.current[i] = el; }}>
          <div className="cube">
            {faces[i].map((v, f) => (
              <div key={f} className={`face f${f}`}>
                <DieFace die={d.roll.die} value={v} />
                {d.roll.die !== 'd6' && <small>{DIE_LABEL[d.roll.die]}</small>}
              </div>
            ))}
          </div>
          <div className="die-shadow" />
        </div>
      ))}
    </div>
  );
}
