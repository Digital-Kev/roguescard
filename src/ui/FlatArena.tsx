// Flat battles, for players who switch 3D off: the real cards leave the table and fight each other with
// drawn weapons (src/flat). Plays the same scripts as the hologram arenas and never decides a rule.
// Only position, turn, size and opacity are animated, which old devices handle well.
import { useContext, useEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { duckMusic, sfx, type Sfx } from '../audio/audio';
import { CARD_INFO, cardName } from '../engine/cards';
import { youText } from '../engine/text';
import type { Card, ClashResult, GameEvent, Rank, Roll } from '../engine/types';
import { ART, type ArtName } from '../flat/art';
import { FLAT_GUARD, FLAT_MOVES } from '../flat/moves';
import { createScreen } from '../flat/screen';
import type { ResultKind } from '../holo/compile';
import type { ArenaResume } from './Arena';
import { Corner, RESULT } from './BattleHud';
import { CardView } from './CardView';
import { DieFace, DieLabel, RANGE } from './DiceTray';
import { ThemeCtx } from './themeCtx';

interface Props {
  script: GameEvent[];
  names: string[];
  speed: number;
  compact?: boolean; // theme gallery / card guide preview
  onDone: () => void;
  initialWar?: number;
  resume?: ArenaResume | null;
  onDocked?: (docked: boolean) => void;
}

interface Fighter { card: Card; zero: Card | null; pid: number; key: number }
/** Centre x / y, turn in degrees, size, sideways squeeze, opacity. */
interface Spot { x: number; y: number; r?: number; s?: number; w?: number; o?: number }
interface Thrown { key: number; roll: Roll; from: Spot; to: Spot; size: number; delay: number }

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
const css = (p: Spot) => `translate(${p.x}px, ${p.y}px) translate(-50%, -50%) rotate(${p.r ?? 0}deg) scale(${(p.s ?? 1) * (p.w ?? 1)}, ${p.s ?? 1})`;
const HEIGHT = 1.42; // card height / width
const OUT = 'cubic-bezier(.2,.8,.3,1)', IN = 'cubic-bezier(.6,0,.9,.4)', SOFT = 'cubic-bezier(.45,0,.25,1)';

export function FlatArena({ script, names, speed, compact, onDone, initialWar = 0, resume, onDocked }: Props) {
  const theme = useContext(ThemeCtx);
  const [sides, setSides] = useState<[Fighter | null, Fighter | null]>([null, null]);
  const [faceUp, setFaceUp] = useState(false);
  const [grey, setGrey] = useState([false, false]);
  const [clash, setClash] = useState<ClashResult | null>(null);
  const [valuesShown, setValuesShown] = useState(false);
  const [result, setResult] = useState<ResultKind | null>(null);
  const [banner, setBanner] = useState<{ text: string; kind: string } | null>(null);
  const [war, setWar] = useState(initialWar);
  const [dice, setDice] = useState<Thrown[]>([]);
  const [phase, setPhase] = useState<'wait' | 'on' | 'leave'>('wait');
  const root = useRef<HTMLDivElement>(null);
  const fx = useRef<HTMLDivElement>(null);
  const back = useRef<HTMLDivElement>(null);
  const els = useRef<(HTMLDivElement | null)[]>([null, null]);
  const done = useRef(false);
  const fns = useRef({ onDone, onDocked });
  useEffect(() => {
    fns.current = { onDone, onDocked };
  });

  const finish = () => {
    if (done.current) return;
    done.current = true;
    if (!compact) duckMusic(false);
    fns.current.onDone();
  };

  useEffect(() => {
    const box = root.current!, layer = fx.current!;
    const S = speed, quick = speed < 0.7;
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const scr = createScreen({ box, back: back.current!, front: layer, speed, calm, compact: !!compact }); // whole-screen effects
    const hidden: HTMLElement[] = [];
    const at: (Spot | null)[] = [null, null]; // where each card is now
    let stop = false, key = 0, docked = false, slapped = false, met = false, decided = false;
    let foes: [Fighter | null, Fighter | null] = [null, null];

    const wait = (ms: number) => sleep(ms * S);
    const s = (n: Sfx) => { if (!stop) sfx(n); };
    /** Rejects quietly once the battle is skipped or closed, so no later step runs. */
    const alive = () => { if (stop) throw STOPPED; };

    // ---------- layout ----------
    const size = () => ({ W: box.clientWidth, H: box.clientHeight });
    const cardW = () => {
      const { W, H } = size();
      return compact ? Math.min(H * 0.27, W * 0.2) : Math.min(170, W * 0.22, H * 0.2);
    };
    const home = (i: number): Spot => {
      const { W, H } = size();
      return { x: W / 2 + (i ? 1 : -1) * Math.min(W * 0.26, cardW() * 1.75), y: H * (compact ? 0.56 : 0.47) };
    };
    const dir = (i: number) => (i ? -1 : 1); // towards the opponent
    const fit = () => box.style.setProperty('--dock-card', `${cardW()}px`);

    // ---------- motion ----------
    const play = async (el: Element | null, frames: Spot[], ms: number, easing = SOFT, offsets?: number[]) => {
      if (!el || stop) return;
      const last = frames[frames.length - 1];
      (el as HTMLElement).style.transform = css(last);
      (el as HTMLElement).style.opacity = String(last.o ?? 1);
      const a = el.animate(frames.map((f, i) => ({ transform: css(f), opacity: f.o ?? 1, ...(offsets ? { offset: offsets[i] } : {}) })), { duration: Math.max(1, ms * S), easing });
      // a covered window pauses animations; the timer keeps the battle going there
      await Promise.race([a.finished.catch(() => undefined), sleep(ms * S + 300)]);
    };
    /** Move card i through these spots (it starts from where it is). */
    const card = async (i: number, to: Spot[], ms: number, easing?: string, offsets?: number[]) => {
      const from = at[i] ?? to[0];
      at[i] = { ...to[to.length - 1], o: 1 };
      await play(els.current[i], [from, ...to], ms, easing, offsets);
    };
    /** A drawing in the effects layer; gone again when its animation ends. */
    const draw = async (name: ArtName, side: number, px: number, frames: Spot[], ms: number, o: { easing?: string; offsets?: number[]; pivot?: string; delay?: number; stay?: boolean } = {}) => {
      if (o.delay) await wait(o.delay);
      if (stop) return null;
      const el = document.createElement('div');
      el.className = `flat-fx side-${side} art-${name}`;
      el.style.width = el.style.height = `${px}px`;
      if (o.pivot) el.style.transformOrigin = o.pivot;
      el.innerHTML = ART[name];
      layer.append(el);
      await play(el, frames, ms, o.easing, o.offsets);
      if (!o.stay) el.remove();
      return el;
    };
    const boom = (p: Spot, side: number, k = 1) => {
      const w = cardW() * k;
      void draw('impact', side, w, [{ ...p, s: 0.2 }, { ...p, s: 1.15, r: 20 }, { ...p, s: 1.3, r: 30, o: 0 }], 380, { easing: OUT });
      void draw('ring', side, w, [{ ...p, s: 0.3 }, { ...p, s: 2.1, o: 0 }], 520, { easing: OUT });
      for (let n = 0; n < (calm ? 0 : 7); n++) {
        const a = (n / 7) * Math.PI * 2 + 0.3;
        void draw('star', side, w * 0.17, [{ ...p }, { x: p.x + Math.cos(a) * w * 1.1, y: p.y + Math.sin(a) * w * 1.1, r: 220, s: 0.4, o: 0 }], 520, { easing: OUT });
      }
    };
    const lamp = (i: number) => scr.spot(i, foes[i] ? home(i) : null, cardW() * 2.3);
    const say = async (text: string, kind: string, ms: number) => {
      setBanner({ text: youText(text), kind });
      await wait(ms);
      if (!stop) setBanner(null);
    };

    // ---------- the table ----------
    const spotOf = (el: Element | null | undefined): Spot | null => {
      if (!el) return null;
      const r = el.getBoundingClientRect(), R = box.getBoundingClientRect();
      if (r.width < 4) return null;
      // a seat scrolled out of view: come in from the nearest edge
      return { x: Math.min(R.width, Math.max(0, r.left - R.left + r.width / 2)), y: Math.min(R.height, Math.max(0, r.top - R.top + r.height / 2)), s: r.width / cardW() };
    };
    const onTable = (sel: string, ok: (e: Element) => boolean): HTMLElement | null => {
      if (compact) return null;
      return ([...(box.closest('.game')?.querySelectorAll(sel) ?? [])].find((e) => !e.closest('.arena') && ok(e)) as HTMLElement) ?? null;
    };
    const lift = (el: HTMLElement | null) => {
      const p = spotOf(el);
      if (el) {
        el.style.visibility = 'hidden';
        hidden.push(el);
      }
      return p;
    };
    const open = () => {
      if (docked) return;
      docked = true;
      setPhase('on');
      if (!compact) fns.current.onDocked?.(true);
    };

    const setFoes = (a: Fighter | null, d: Fighter | null, up: boolean) => {
      foes = [a, d];
      flushSync(() => {
        setSides([a, d]);
        setFaceUp(up);
        setGrey([false, false]);
      });
    };
    const fighter = (c: Card, zero: Card | null, pid: number): Fighter => ({ card: c, zero, pid, key: ++key });
    const rankOf = (i: number): Rank => (foes[i]!.zero ? '0' : foes[i]!.card.rank);
    const setGreyAt = (i: number) => setGrey((g) => g.map((v, n) => v || n === i));
    const clear = () => {
      setClash(null);
      setValuesShown(false);
      setResult(null);
      setDice([]);
    };

    // ---------- arriving ----------
    const enter = async (e: Extract<GameEvent, { type: 'attack' }>) => {
      clear();
      met = slapped = decided = false;
      setFoes(fighter(e.card, e.zeroCard, e.attackerId), null, false);
      const src = onTable(`[data-cid="${CSS.escape(e.card.id)}"]`, (c) => !!c.closest('.my-hand') || !!c.closest(`[data-seat-pid="${e.attackerId}"]`));
      const h = home(0), from = lift(src) ?? { x: -cardW(), y: h.y, s: 1 };
      at[0] = from;
      s('play');
      await card(0, [{ ...from, y: from.y - 18, s: (from.s ?? 1) * 1.12 }], 200, OUT);
      alive();
      open();
      s('whoosh');
      const mid = { x: (from.x + h.x) / 2, y: Math.min(from.y, h.y) - cardW() * 0.4, r: -9, s: 1 };
      await card(0, [mid, { ...h, s: 1.12 }, h], 620, SOFT, [0, 0.5, 0.86, 1]);
      alive();
      lamp(0);
      scr.shock(h, 0, 0.6);
    };
    const reveal = async (e: Extract<GameEvent, { type: 'reveal' }>) => {
      open();
      setFoes(foes[0], fighter(e.card, null, e.playerId), false);
      const src = onTable(`[data-row-slot="${e.playerId}:${e.slot}"] .card`, () => true);
      const h = home(1), from = lift(src) ?? { x: size().W + cardW(), y: h.y, s: 1 };
      at[1] = from;
      s('whoosh');
      const mid = { x: (from.x + h.x) / 2, y: Math.min(from.y, h.y) - cardW() * 0.4, r: 9, s: 1 };
      await card(1, [mid, { ...h, s: 1.08 }, h], 560, SOFT, [0, 0.5, 0.86, 1]);
      alive();
      // turn over: squeeze to an edge, swap the face, open again
      s('flip');
      await card(1, [{ ...h, y: h.y - 16, w: 0.04 }], 170, IN);
      alive();
      flushSync(() => setFaceUp(true));
      await card(1, [{ ...h, y: h.y - 16, w: 1, s: 1.12 }, h], 260, OUT);
      s('reveal');
      alive();
      lamp(1);
      scr.light(h, 1, 0.7);
      scr.shock(h, 1, 0.6);
    };
    const squareUp = async () => {
      if (met) return;
      met = true;
      // a nod: both cards lean back, then settle into a stance
      await Promise.all([0, 1].map((i) => foes[i] && card(i, [{ ...home(i), x: home(i).x - dir(i) * 10, r: -dir(i) * 7 }, { ...home(i), r: dir(i) * 3 }], 300)));
    };

    // ---------- guarding ----------
    const guard = async (i: number, hold = 900) => {
      const h = home(i), w = cardW(), name = FLAT_GUARD[rankOf(i)];
      const p = { x: h.x + dir(i) * w * 0.68, y: h.y };
      const tilt = name === 'sword' || name === 'sabre' || name === 'staff' ? dir(i) * 24 : 0;
      await draw(name, i, w * 0.95, [{ ...p, x: h.x, s: 0.3, o: 0, r: tilt }, { ...p, s: 1.1, r: tilt }, { ...p, r: tilt }, { ...p, x: p.x - dir(i) * 8, r: tilt }, { ...p, s: 0.9, o: 0, r: tilt }], hold + 280, { offsets: [0, 0.25, 0.4, 0.75, 1] });
    };
    /** The target's answer to a blow. */
    const recoil = async (i: number, power: number) => {
      const h = home(i), w = cardW();
      await card(i, [{ ...h, x: h.x - dir(i) * w * 0.22 * power, r: -dir(i) * 11 * power }, { ...h, x: h.x + dir(i) * w * 0.04, r: dir(i) * 3 }, h], 380, OUT);
    };

    // ---------- attacking ----------
    /** Card i attacks; `hit` runs at the blow. A blocked piece bounces off the guard. */
    const attack = async (i: number, blocked: boolean, hit: () => void | Promise<void>) => {
      const m = FLAT_MOVES[rankOf(i)], f = 1 - i, k = dir(i), w = cardW(), h = home(i), t = home(f);
      const px = w * (m.size ?? 1), n = m.n ?? 1;
      const edge = { x: t.x - k * w * (blocked ? 0.95 : 0.35), y: t.y }; // where the blow lands
      const after: (void | null | HTMLElement | Promise<unknown>)[] = [];
      const land = () => {
        if (stop) return;
        boom(edge, i, blocked ? 0.75 : 1.15);
        if (blocked) scr.block(edge, i);
        else scr.blast(rankOf(i), edge, i);
        after.push(hit());
      };
      if (!blocked) scr.gather(h, i);
      const windUp = () => card(i, [{ ...h, x: h.x - k * w * 0.16, r: -k * 13 }], 240, OUT);
      const settle = () => card(i, [h], 300);
      switch (m.how) {
        case 'throw': {
          const hand = { x: h.x + k * w * 0.1, y: h.y - w * 0.95 };
          const turn = k * 360 * (m.spin ?? 0);
          const held = Promise.all(Array.from({ length: n }, (_, j) => {
            const off = (j - (n - 1) / 2) * px * 0.8;
            return draw(m.art, i, px, [{ x: hand.x + off, y: hand.y + 14, s: 0.2, o: 0 }, { x: hand.x + off, y: hand.y }], 300, { easing: OUT, stay: true });
          }));
          await Promise.all([held, windUp()]);
          alive();
          s('swing');
          void card(i, [{ ...h, x: h.x + k * w * 0.2, r: k * 14 }, h], 480, OUT);
          const pieces = await held;
          const flights = pieces.map(async (el, j) => {
            const off = (j - (n - 1) / 2) * px;
            const a = { x: hand.x + off * 0.8, y: hand.y };
            if (j) await wait(j * 60);
            const aim = m.art === 'lance' ? k * 14 : 0;
            await play(el, [{ ...a }, { x: (a.x + edge.x) / 2, y: Math.min(a.y, edge.y) - w * 0.16 + off * 0.3, r: turn / 2 }, { x: edge.x, y: edge.y + off * 0.4, r: turn + aim }], 300, 'linear');
            if (!j) land();
            if (blocked && !j) scr.ricochet(m.art, edge, i, px); // knocked away, off the edges of the screen
            el?.remove();
          });
          await Promise.all(flights);
          break;
        }
        case 'swing': {
          // step in so the blade meets the target, then turn it from behind the card to the front
          const gap = Math.abs(edge.x - h.x), step = { x: h.x + k * Math.max(0, gap - px * 0.78 - w * 0.2), y: h.y };
          const grip = { x: step.x + k * w * 0.3, y: h.y + w * 0.1 };
          const blade = { x: grip.x, y: grip.y - px * 0.4 };
          s('swing');
          const blades = Array.from({ length: n }, (_, j) => draw(m.art, i, px, [
            { ...blade, r: -k * 30, s: 0.3, o: 0 }, { ...blade, r: -k * (55 + j * 18) }, { ...blade, r: -k * (62 + j * 18) }, { ...blade, r: k * (86 - j * 24) }, { ...blade, r: k * (96 - j * 24) }, { ...blade, r: k * 70, s: 0.7, o: 0 },
          ], 860, { offsets: [0, 0.24, 0.4, 0.56, 0.75, 1], pivot: '50% 90%', easing: 'linear' }));
          void card(i, [{ ...h, x: h.x - k * w * 0.12, r: -k * 10 }, { ...step, r: k * 9 }, { ...step, r: k * 6 }, h], 860, 'linear', [0, 0.28, 0.54, 0.7, 1]);
          await wait(860 * 0.55);
          land();
          await Promise.all(blades);
          break;
        }
        case 'roll': {
          const floor = h.y + w * HEIGHT * 0.5 - px * 0.3;
          await Promise.all([windUp(), draw(m.art, i, px, [{ x: h.x, y: h.y, s: 0.2, o: 0 }, { x: h.x + k * w * 0.65, y: h.y - w * 0.2 }, { x: h.x + k * w * 0.8, y: floor }], 420, { easing: 'ease-in' })]);
          alive();
          s('swing');
          void card(i, [{ ...h, x: h.x + k * w * 0.14, r: k * 10 }, h], 460, OUT);
          const spin = k * 360 * (m.spin ?? 1);
          edge.y = floor;
          await draw(m.art, i, px, [{ x: h.x + k * w * 0.8, y: floor }, { x: edge.x, y: floor, r: spin }], 360, { easing: 'linear' });
          land();
          await draw(m.art, i, px, blocked
            ? [{ ...edge, r: spin }, { x: edge.x - k * w * 0.7, y: floor, r: spin - k * 200, o: 0 }]
            : [{ ...edge, r: spin }, { x: i ? -px : size().W + px, y: floor, r: spin + k * 500 }], 420, { easing: 'linear' });
          break;
        }
        case 'drop': {
          edge.x = t.x;
          edge.y = t.y - w * (m.art === 'crown' ? 0.62 : 0.2);
          void windUp();
          s('rise');
          const falls = Array.from({ length: n }, (_, j) => {
            const y = edge.y + (j - (n - 1) / 2) * w * 0.6, top = { x: t.x, y: t.y - w * 2.1 };
            return draw(m.art, i, px, [{ ...top, s: 0.3, o: 0 }, { ...top, y: top.y + 6, s: 1.1 }, { x: t.x, y }, { x: t.x, y, s: 0.92 }, { x: t.x, y, s: blocked ? 1.3 : 0.84, o: 0 }], 1050, { offsets: [0, 0.32, 0.56, 0.8, 1], delay: j * 70, easing: 'linear' });
          });
          await wait(1050 * 0.55);
          land();
          await Promise.all([...falls, settle()]);
          break;
        }
        case 'claw':
        case 'slap': {
          const near = { x: t.x - k * w * 1.25, y: h.y };
          const from = m.how === 'slap' ? -k * 80 : 0;
          await windUp();
          alive();
          s('swing');
          await card(i, [{ ...near, r: k * 10 }], 200, IN);
          alive();
          if (m.how === 'slap') {
            await draw(m.art, i, px, [{ x: near.x + k * w * 0.2, y: near.y - w * 0.8, r: from, s: 0.6 }, { ...edge, y: edge.y - w * 0.1, r: k * 22 }], 170, { easing: IN });
            land();
            await draw(m.art, i, px, [{ ...edge, y: edge.y - w * 0.1, r: k * 22 }, { ...edge, y: edge.y + w * 0.2, r: k * 60, o: 0 }], 320);
          } else {
            land();
            await draw(m.art, i, px, [{ x: t.x - k * 12, y: t.y - 18, s: 0.4 }, { x: t.x, y: t.y }, { x: t.x, y: t.y, s: 1.06, o: 0 }], 420, { offsets: [0, 0.3, 1] });
          }
          await settle();
          break;
        }
        case 'wave': {
          const foot = { x: h.x + k * w * 0.72, y: h.y - w * 0.1 };
          await Promise.all([windUp(), draw(m.art, i, px, [{ ...foot, y: foot.y - w * 0.5, s: 0.4, o: 0 }, { ...foot, y: foot.y - w * 0.55 }, { ...foot, y: foot.y + w * 0.1 }], 420, { easing: 'ease-in' })]);
          alive();
          s('rise');
          void draw(m.art, i, px, [{ ...foot, y: foot.y + w * 0.1 }, { ...foot, y: foot.y + w * 0.1 }, { ...foot, y: foot.y, o: 0 }], 700);
          void settle();
          const waves = [0, 1, 2].map((j) => draw('ring', i, w * 0.9, [{ ...foot, s: 0.3 }, { ...edge, s: 1.25 }, { x: t.x, y: t.y, s: 1.6, o: 0 }], 430, { delay: j * 90, easing: 'linear' }));
          await wait(300);
          land();
          await Promise.all(waves);
          break;
        }
        case 'leap': {
          await windUp();
          alive();
          s('swing');
          edge.x = t.x - k * w * (blocked ? 0.75 : 0.3);
          edge.y = t.y - w * 0.3;
          await card(i, [{ x: (h.x + t.x) / 2, y: h.y - w * 1.5, r: k * 160, s: 1.2 }, { x: edge.x - k * w * 0.4, y: edge.y - w * 0.2, r: k * 360, s: 1.1 }], 520, 'linear', [0, 0.55, 1]);
          land();
          void draw(m.art, i, px, [{ ...edge, s: 0.3 }, { ...edge, s: 1.3, r: k * 90, o: 0 }], 520, { easing: OUT });
          at[i] = { ...at[i]!, r: 0 };
          await card(i, [{ x: (h.x + edge.x) / 2, y: h.y - w * 0.5, r: -k * 12 }, h], 420, OUT);
          break;
        }
      }
      await Promise.all(after);
      alive();
    };

    // ---------- the fight ----------
    /** The loser is cut in two; the halves fly to the edges of the screen, hit them and drop. */
    const breakUp = async (i: number) => {
      const el = els.current[i], h = { ...(at[i] ?? home(i)) }, w = cardW();
      if (!el || stop) return;
      s('dissolve');
      const cuts = ['polygon(0 0, 100% 0, 100% 38%, 0 62%)', 'polygon(0 62%, 100% 38%, 100% 100%, 0 100%)'];
      const halves = cuts.map((cut) => {
        const c = el.cloneNode(true) as HTMLElement;
        c.querySelectorAll('[data-cid]').forEach((x) => x.removeAttribute('data-cid'));
        c.style.clipPath = cut;
        layer.append(c);
        return c;
      });
      el.style.opacity = '0';
      if (at[i]) at[i]!.o = 0;
      await Promise.all(halves.map(async (c, n) => {
        const d = n ? 1 : -1, { W, H } = size(), out = -dir(i);
        // the lower half goes to the near side wall, the upper one to the top
        const wall = n ? { x: out > 0 ? W - w * 0.4 : w * 0.4, y: h.y + w * 0.5 } : { x: h.x + dir(i) * w * 0.5, y: w * 0.4 };
        setTimeout(() => { if (!stop) scr.debris(wall, i, 8, 'shard', 0.5); }, 900 * 0.46 * S);
        await play(c, [h, { ...h, x: h.x + d * w * 0.12, y: h.y + d * 5, r: d * 5 }, { ...h, ...wall, r: d * 150 }, { ...h, x: wall.x + (n ? dir(i) * w * 0.7 : dir(i) * w * 0.3), y: H + w, r: d * 330 }], 900, 'linear', [0, 0.16, 0.46, 1]);
        c.remove();
      }));
    };
    const cheer = async (i: number) => {
      const h = home(i), w = cardW();
      scr.dim(1 - i, 0.1);
      scr.dim(i, 0.9);
      if (!quick) scr.rays(h, i, 1700, 0.6);
      void draw('ring', i, w * 1.6, [{ ...h, s: 0.5 }, { ...h, s: 1.7, o: 0 }], 800, { easing: OUT });
      await card(i, [{ ...h, y: h.y - w * 0.3, s: 1.16, r: -6 }, { ...h, s: 1.1, r: 4 }, { ...h, y: h.y - w * 0.1, s: 1.14 }, { ...h, s: 1.08 }], 760, OUT);
    };
    let ending: Promise<unknown> = Promise.resolve(); // the loser falling while the result is shown
    const decide = async (win: number) => {
      const lose = 1 - win;
      decided = true;
      await attack(win, false, () => {
        s(rankOf(win) === 'J' ? 'slap' : 'clash');
        s('blast');
        const h = home(lose);
        ending = card(lose, [{ ...h, x: h.x - dir(lose) * cardW() * 0.2, r: -dir(lose) * 12 }], 150, OUT).then(() => breakUp(lose));
      });
      ending = Promise.all([ending, cheer(win)]);
    };

    const powers = async (r: ClashResult) => {
      const list = [r.attacker, r.defender], w = cardW();
      if (r.zeroCard) {
        s('m-0');
        const h = home(0);
        scr.rays(h, 0, 1200, 0.6);
        scr.edges(0, 0.6);
        for (let n = 0; n < 3; n++) void draw('ring', 0, w * 1.5, [{ ...h, s: 0.4 }, { ...h, s: 1.7, o: 0 }], 700, { delay: n * 150, easing: OUT });
        await card(0, [{ ...h, s: 1.18 }, h], 560);
      }
      for (const i of [0, 1]) {
        const side = list[i], h = home(i);
        if (!side.ability || (r.zeroCard && i === 0) || side.card.rank === '6') continue;
        alive();
        s(`m-${side.card.rank}` as Sfx);
        scr.light(h, i, 0.8, 800);
        scr.pillar(h.x, i, w * 1.6);
        const art = side.card.rank === '5' || side.card.rank === '3' ? null : FLAT_MOVES[side.card.rank].art;
        if (side.card.rank === '2') {
          // Double: a twin card steps out and back in
          const el = els.current[i]?.cloneNode(true) as HTMLElement | undefined;
          if (el) {
            el.querySelectorAll('[data-cid]').forEach((x) => x.removeAttribute('data-cid'));
            layer.append(el);
            void play(el, [{ ...h, o: 0.8 }, { ...h, x: h.x - dir(i) * w * 0.7, y: h.y - w * 0.2, o: 0.8 }, { ...h, o: 0 }], 900).then(() => el.remove());
          }
        } else if (art) void draw(art, i, w * 0.8, [{ ...h, s: 0.3, o: 0 }, { ...h, y: h.y - w * 1.0, s: 1.1 }, { ...h, y: h.y - w * 1.0 }, { ...h, y: h.y - w * 1.15, s: 1.2, o: 0 }], 900, { offsets: [0, 0.3, 0.7, 1] });
        await card(i, [{ ...h, y: h.y - w * 0.12, s: 1.12 }, h], 420, OUT);
      }
      if (r.reverse) {
        const mid = { x: size().W / 2, y: home(0).y };
        for (const n of [0, 1]) scr.shock(mid, n, 0.8, n * 200, 900);
        await draw('reverse', r.attacker.ability && (r.attacker.card.rank === '5' || r.attacker.card.rank === '3') ? 0 : 1, w * 1.1, [{ ...mid, s: 0.3, o: 0 }, { ...mid, s: 1.1, r: -120 }, { ...mid, r: -360 }, { ...mid, s: 1.4, r: -420, o: 0 }], 900, { offsets: [0, 0.25, 0.8, 1] });
      }
      for (const i of [0, 1]) if (list[i].stripped) {
        // its power drains away
        const h = home(i);
        setGreyAt(i);
        scr.dim(i, 0.12);
        void draw('ring', 1 - i, w * 1.5, [{ ...h, s: 1.7, o: 0 }, { ...h, s: 0.5 }, { ...h, s: 0.2, o: 0 }], 460);
        await card(i, [{ ...h, r: 6, s: 0.94 }, { ...h, r: -4, s: 0.94 }, h], 340);
      }
    };

    const throwDice = async (r: ClashResult) => {
      const list = [r.attacker, r.defender], w = cardW(), out: Thrown[] = [];
      // Low Ball: the 4 bowls first, and the target's die pops out
      for (const i of [0, 1]) if (list[i].rolls.some((x) => x.die === 'low') && FLAT_MOVES[rankOf(1 - i)].how === 'roll') await attack(1 - i, true, () => { s('parry'); return recoil(i, 0.8); });
      list.forEach((side, i) => {
        const px = Math.min(w * 0.42, 46), h = home(i), n = side.rolls.length, per = Math.min(px * 1.25, (w * 1.9) / Math.max(1, n));
        side.rolls.forEach((roll, j) => out.push({ key: ++key, roll, size: Math.min(px, per * 0.9), delay: j * 90 * S, from: { x: h.x, y: h.y }, to: { x: h.x + (j - (n - 1) / 2) * per, y: h.y + w * HEIGHT * 0.5 + px * 0.85 } }));
      });
      s('dice');
      setDice(out);
      const last = 900 + Math.max(...out.map((d) => d.delay / S));
      for (const t of [380, 640]) setTimeout(() => s('bounce'), t * S);
      await wait(last);
      s('dieLand');
      for (const i of [0, 1]) if (list[i].rolls.length) scr.shock({ x: home(i).x, y: home(i).y + w * 0.95 }, i, 0.35, 0, 480);
      await wait(240);
    };

    /** 9: nine shields in a ring; the blow does nothing. */
    const nineLives = async () => {
      const w = cardW(), h = home(1);
      s('m-9');
      scr.dome(h, 1, 1, 2100);
      const lives = Array.from({ length: 9 }, (_, n) => {
        const a = (n / 9) * Math.PI * 2 - Math.PI / 2, p = { x: h.x + Math.cos(a) * w * 0.85, y: h.y + Math.sin(a) * w * 0.98 };
        return draw('shield', 1, w * 0.42, [{ ...h, s: 0.2, o: 0 }, { ...p, s: 1.15 }, { ...p }, { ...p }, { x: h.x + Math.cos(a) * w * 1.5, y: h.y + Math.sin(a) * w * 1.6, o: 0 }], 2100, { offsets: [0, 0.18, 0.25, 0.85, 1], delay: n * 35 });
      });
      await wait(560);
      alive();
      await attack(0, true, () => { s('parry'); return recoil(1, 0.3); });
      setValuesShown(true);
      setGreyAt(0);
      const a = home(0);
      ending = Promise.all([...lives, card(0, [{ ...a, y: a.y + w * 0.1, r: -14, s: 0.94 }], 420)]);
    };

    const fight = async (r: ClashResult) => {
      await squareUp();
      setClash(r);
      if (slapped) {
        setValuesShown(true);
        return decide(r.outcome === 'win' ? 0 : 1);
      }
      await powers(r);
      alive();
      if (r.outcome === 'void') return nineLives();
      if (r.attacker.rolls.length + r.defender.rolls.length > 0) await throwDice(r);
      else if (!quick && !r.autoWin) {
        const g = guard(1);
        await attack(0, true, () => { s('parry'); return recoil(1, 0.6); });
        await g;
      }
      alive();
      setValuesShown(true);
      await wait(620);
      alive();
      if (r.outcome !== 'tie') return decide(r.outcome === 'win' ? 0 : 1);
      // a tie: both charge and bump in the middle
      const mid = size().W / 2, w = cardW();
      await Promise.all([0, 1].map((i) => { const h = home(i); return card(i, [{ ...h, x: h.x - dir(i) * w * 0.2, r: -dir(i) * 9 }, { ...h, x: mid - dir(i) * w * 0.56, r: dir(i) * 10 }], 420, 'ease-in', [0, 0.45, 1]); }));
      alive();
      s('clash');
      s('blast');
      const hub = { x: mid, y: home(0).y };
      boom(hub, 0, 1.4);
      // both colours meet along a bright seam
      scr.flash(hub, 0);
      scr.fireball(hub, 0, 1.15);
      scr.pillar(mid, 0, w * 1.4);
      for (const i of [0, 1]) { scr.light(home(i), i); scr.shock(hub, i, 1, i * 110); scr.debris(hub, i, 14, 'spark', 1.1); }
      scr.crack(hub, 1);
      scr.shake(14);
      await Promise.all([0, 1].map((i) => { const h = home(i); return card(i, [{ ...h, x: h.x - dir(i) * w * 0.15, r: -dir(i) * 8 }, h], 420, OUT); }));
    };

    const outcome = async (e: Extract<GameEvent, { type: 'outcome' }>) => {
      const kind: ResultKind = e.fullDefense ? 'fullDefense' : e.war && e.outcome === 'win' ? 'warWin' : e.war && e.outcome === 'lose' ? 'warLose' : e.outcome;
      // a slap game can end the battle without a clash: its winner still strikes
      if (slapped && !decided && foes[0] && foes[1] && (e.outcome === 'win' || e.outcome === 'lose')) await decide(e.outcome === 'win' ? 0 : 1);
      alive();
      setResult(kind);
      s(kind === 'warWin' ? 'war' : kind === 'warLose' ? 'lose' : kind);
      if (kind === 'warWin') setTimeout(() => s('win'), 250 * S);
      if (kind === 'fullDefense') {
        const h = home(1), w = cardW();
        setGreyAt(0);
        scr.dome(h, 1, 1.25, 1500);
        scr.rays(h, 1, 1500);
        scr.edges(1, 0.7, 1300);
        void draw('shield', 1, w * 2, [{ ...h, s: 0.3, o: 0 }, { ...h, s: 1.1, o: 0.95 }, { ...h, o: 0.95 }, { ...h, s: 1.2, o: 0 }], 1300, { offsets: [0, 0.2, 0.75, 1] });
        if (foes[0] && at[0]) void card(0, [{ ...home(0), y: home(0).y + w * 0.1, r: -10, s: 0.94 }], 420);
        await say('FULL DEFENSE', 'shield', 1300);
        return;
      }
      await Promise.all([ending, wait(kind === 'tie' ? 600 : kind === 'warWin' || kind === 'warLose' ? 1400 : 1000)]);
    };

    const redirect = async (e: Extract<GameEvent, { type: 'redirect' }>) => {
      await squareUp();
      const text = say(`FLIP! ${names[e.fromId]} redirects to ${names[e.toId]}`, 'redirect', 1900);
      const h = home(1), w = cardW();
      if (foes[1]) {
        await attack(0, true, async () => {
          s('m-6');
          scr.shock(h, 1, 1, 80);
          scr.edges(1, 0.6);
          void draw('reverse', 1, w * 1.5, [{ ...h, s: 0.4 }, { ...h, r: 300, s: 1.15 }, { ...h, r: 420, s: 1.4, o: 0 }], 800);
          await card(1, [{ ...h, r: -360 }], 620, OUT);
          at[1] = h;
        });
        scr.spot(1, null);
        await card(1, [{ x: size().W / 2, y: -w, r: 90, s: 0.6 }], 420, IN);
      } else s('m-6');
      await text;
    };

    const slapStart = async () => {
      await squareUp();
      const jack = foes[0]!.card.rank === 'J' && !foes[0]!.zero ? 0 : 1;
      const other = foes[1 - jack] !== null;
      const w = cardW(), mid = { x: size().W / 2, y: home(0).y - w * 0.1 };
      await draw('hand', jack, w * 1.6, [{ ...mid, y: mid.y - w * 1.6, r: -20, s: 0.6, o: 0 }, { ...mid, y: mid.y - w * 1.5, r: -20 }, { ...mid }], 520, { easing: IN, offsets: [0, 0.5, 1] });
      alive();
      s('slap');
      boom(mid, jack, 1.5);
      scr.flash(mid, jack);
      scr.light(mid, jack, 1.1);
      scr.shock(mid, jack);
      scr.crack(mid, jack, 1.1);
      scr.debris(mid, jack, 14, 'spark');
      scr.shake(14);
      void draw('hand', jack, w * 1.6, [{ ...mid }, { ...mid, s: 0.95 }, { ...mid, o: 0 }], 900);
      if (other) void recoil(1 - jack, 0.8);
      await say('SLAP JACK!', 'slap', 1200);
    };

    const kingSwing = async () => {
      open(); // the table may be showing after a score
      if (foes[1]) setFoes(foes[0], null, false);
      clear();
      met = decided = false;
      scr.spot(1, null);
      lamp(0);
      const h = home(0), w = cardW(), px = w * 1.7;
      scr.gather(h, 0);
      scr.edges(0, 0.7, 1000);
      scr.slash(h, 0, -24, 330, 1.3);
      scr.shock(h, 0, 1, 380, 800);
      const text = say('BIG SWING!', 'swing', 1050);
      s('m-K');
      const p = { x: h.x, y: h.y - px * 0.4 };
      void draw('sword', 0, px, [{ ...p, r: -60, s: 0.4, o: 0 }, { ...p, r: -60 }, { ...p, r: 300 }, { ...p, r: 330, o: 0 }], 950, { offsets: [0, 0.2, 0.8, 1], pivot: '50% 90%' });
      void draw('ring', 0, w * 2, [{ ...h, s: 0.5 }, { ...h, s: 1.9, o: 0 }], 800, { delay: 260, easing: OUT });
      await card(0, [{ ...h, r: -12 }, { ...h, r: 16, s: 1.1 }, h], 900);
      await text;
    };

    /** Queen: a hand of cards and a face-down row trade places. */
    const queenSwitch = async (e: Extract<GameEvent, { type: 'queenSwitch' }>) => {
      open();
      const w = cardW(), { W } = size(), mid = home(0).y;
      s('switch');
      scr.light({ x: W / 2, y: mid }, 0, 1.1, 1300);
      scr.storm('magic', 0, 9, w * 0.4);
      const y = [mid - w * 1.35, mid + w * 1.35];
      for (let row = 0; row < 2; row++) for (let n = 0; n < 5; n++) {
        const x = W / 2 + (n - 2) * w * 0.62, bend = (row ? 1 : -1) * w * 0.5;
        void draw(row ? 'back' : 'cards', row, w * 0.7, [{ x, y: y[row], s: 0.4, o: 0 }, { x, y: y[row] }, { x: x + bend, y: mid, r: row ? 14 : -14 }, { x, y: y[1 - row] }, { x, y: y[1 - row], o: 0 }], 1200, { offsets: [0, 0.18, 0.5, 0.82, 1], delay: n * 40 });
      }
      await say(`SWITCH! ${names[e.playerId]} swaps hand ↔ row`, 'switch', 1400);
    };

    const score = async (e: Extract<GameEvent, { type: 'score' }>) => {
      s('score');
      if (compact) scr.dim(0, 0.3);
      const i = foes[0]?.pid === e.playerId ? 0 : foes[1]?.pid === e.playerId ? 1 : null;
      const p = i === null ? { x: size().W / 2, y: size().H / 2 } : home(i);
      const target = compact ? null : spotOf(document.querySelector(`[data-score-pid="${e.playerId}"]`));
      const el = document.createElement('div');
      el.className = 'flat-points';
      el.textContent = `+${e.points}`;
      layer.append(el);
      const up = { x: p.x, y: p.y - cardW() * 0.95 };
      if (target) {
        // the table comes back into view so the points can fly to the player's score
        setPhase('leave');
        fns.current.onDocked?.(false);
        docked = false;
      }
      await play(el, [{ ...p, s: 0.4 }, { ...up, s: 1.35 }, { ...up, s: 1.2 }, target ? { ...target, s: 0.5 } : { ...up, y: up.y - 14, s: 1.1 }], 900, SOFT, [0, 0.25, 0.5, 1]);
      if (target) void draw('ring', i ?? 0, cardW(), [{ ...target, s: 0.2 }, { ...target, s: 1.2, o: 0 }], 360, { easing: OUT });
      el.remove();
    };

    const run = async () => {
      await sleep(0); // leave React's commit phase so flushSync can draw the cards right away
      alive();
      fit();
      if (resume) {
        setFoes(fighter(resume.attackCard, resume.zeroCard, resume.attackerId), resume.defCard ? fighter(resume.defCard, null, resume.defenderId) : null, true);
        open();
        await Promise.all([0, 1].map((i) => {
          at[i] = { ...home(i), x: home(i).x - dir(i) * cardW() * 0.6, o: 0 };
          lamp(i);
          return foes[i] && card(i, [home(i)], 260, OUT);
        }));
      }
      for (const e of script) {
        alive();
        switch (e.type) {
          case 'attack': await enter(e); break;
          case 'reveal':
            // a new target for the same attacker
            if (foes[1]) { clear(); met = decided = false; }
            await reveal(e);
            break;
          case 'redirect': await redirect(e); break;
          case 'slapStart': await slapStart(); break;
          case 'slap':
            slapped = true;
            await say(`SLAP! ${names[e.winnerId]} wins${e.falseSlap ? ' (false slap)' : ''}`, 'slap', 1000);
            break;
          case 'clash': await fight(e.result); break;
          case 'outcome': await outcome(e); break;
          case 'war':
            setWar(e.depth);
            s('war');
            scr.edges(0, 0.8, 1100, 'red');
            for (const n of [0, 1]) scr.bolt({ x: size().W * (0.3 + n * 0.4), y: size().H * 0.85 }, n, n * 90);
            scr.shake(14);
            await say(`WAR! ×${e.depth}`, 'war', 1100);
            break;
          case 'score': await score(e); break;
          case 'kingSwing': await kingSwing(); break;
          case 'queenSwitch': await queenSwitch(e); break;
          case 'reshuffleDiscard':
            s('reshuffle');
            await say('Discard pile reshuffled', 'info', 900);
            break;
        }
      }
      alive();
      await wait(compact ? 900 : 150);
      alive();
      finish();
    };

    if (!compact) duckMusic(true);
    run().catch((e) => {
      if (e === STOPPED || stop) return;
      // whatever went wrong, the game must go on
      console.error('flat battle failed', e);
      finish();
    });
    const onResize = () => {
      fit();
      for (const i of [0, 1]) {
        const el = els.current[i];
        if (!docked || !el || !at[i]) continue;
        at[i] = { ...home(i), o: at[i]!.o };
        el.style.transform = css(at[i]!);
        lamp(i);
      }
    };
    addEventListener('resize', onResize);
    return () => {
      stop = true;
      removeEventListener('resize', onResize);
      scr.stop();
      layer.replaceChildren();
      hidden.forEach((el) => (el.style.visibility = ''));
      fns.current.onDocked?.(false);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [script]);

  const [atk, def] = sides;
  const cardStyle = { ['--w' as string]: 'var(--dock-card)' };
  return (
    <div className={`arena holo3d flat ${compact ? 'compact' : ''} ${phase} ${result ? `res-${result}` : ''}`} ref={root} data-noflip data-t={theme.id}>
      <div className="flat-bg" />
      <div className="flat-layer flat-back" ref={back} />
      {[atk, def].map((f, i) => f && (
        <div key={f.key} className={`flat-card ${grey[i] ? 'grey' : ''}`} ref={(el) => { els.current[i] = el; }} style={{ opacity: 0 }}>
          <CardView card={f.card} faceUp={i === 0 || faceUp} size="lg" cid={`flat-${f.card.id}`} style={cardStyle} />
          {f.zero && <CardView card={f.zero} faceUp size="sm" className="zero-combo" cid={`flat-${f.zero.id}`} />}
        </div>
      ))}
      {dice.map((d) => <FlatDie key={d.key} d={d} speed={speed} />)}
      <div className="flat-layer" ref={fx} />
      {phase !== 'wait' && (
        <>
          {atk && (
            <Corner side="atk" name={names[atk.pid]} title={atk.zero ? `Zero to Hero + ${cardName(atk.card)}` : cardName(atk.card)} move={CARD_INFO[atk.zero ? '0' : atk.card.rank].move}
              info={clash?.attacker} shown={valuesShown} lost={result === 'lose' || result === 'warLose' || result === 'fullDefense'} />
          )}
          {def && faceUp && (
            <Corner side="def" name={names[def.pid]} title={cardName(def.card)} move={CARD_INFO[def.card.rank].move}
              info={clash?.defender} shown={valuesShown} lost={result === 'win' || result === 'warWin'} />
          )}
          {war > 0 && <div className="holo3d-war">WAR ×{war}</div>}
          {clash && valuesShown && (
            <div className="clash-reason">
              {clash.reverse && <span className="badge rev">⇄ Reverse</span>}
              <span>{clash.reason}</span>
            </div>
          )}
        </>
      )}
      {result && <div className={`result-tag r-${result}`}>{RESULT[result]}</div>}
      {banner && <div className={`arena-banner b-${banner.kind}`}>{banner.text}</div>}
      {!compact && (
        <button className="skip-btn" onClick={finish}>
          Skip ⏭
        </button>
      )}
    </div>
  );
}

const STOPPED = Symbol('battle closed');

/** A flat die: hops out of its owner's card, flickers through numbers and stops on the rolled one. */
function FlatDie({ d, speed }: { d: Thrown; speed: number }) {
  const el = useRef<HTMLDivElement>(null);
  const [value, setValue] = useState(d.roll.value);
  useEffect(() => {
    const [lo, hi] = RANGE[d.roll.die], { from, to } = d, side = to.x < from.x ? -1 : 1;
    const ms = 850 * speed;
    const a = el.current!.animate([
      { transform: css({ ...from, s: 0.3 }), opacity: 0 },
      { transform: css({ x: (from.x + to.x) / 2, y: from.y - d.size * 2.4, r: side * 200, s: 1.25 }), opacity: 1, offset: 0.3 },
      { transform: css({ x: to.x, y: to.y, r: side * 380 }), opacity: 1, offset: 0.6 },
      { transform: css({ x: to.x, y: to.y - d.size * 0.6, r: side * 520 }), opacity: 1, offset: 0.76 },
      { transform: css({ x: to.x, y: to.y, r: side * 720 }), opacity: 1 },
    ], { duration: ms, delay: d.delay, fill: 'backwards', easing: 'linear' });
    let n = 0;
    const roll = setInterval(() => setValue(lo + ((d.roll.value + ++n * 3) % (hi - lo + 1))), Math.max(50, 80 * speed)); // only for show; the engine rolled it
    const land = setTimeout(() => {
      clearInterval(roll);
      setValue(d.roll.value);
    }, d.delay + ms * 0.8);
    return () => {
      a.cancel();
      clearInterval(roll);
      clearTimeout(land);
    };
  }, [d, speed]);
  return (
    <div className={`flat-die die die-${d.roll.die}`} ref={el} style={{ ['--dz' as string]: `${d.size}px`, transform: css(d.to) }}>
      <DieFace die={d.roll.die} value={value} />
      <DieLabel die={d.roll.die} />
    </div>
  );
}
