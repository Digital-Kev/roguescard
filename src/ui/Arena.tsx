// Hologram battle. Plays a script of GameEvents:
//   1. the attacker's card lifts off the table and a hologram figure rises out of it,
//   2. the figure travels to the defender's face-down card and taps it,
//   3. the card flips and the defender's figure rises out of it,
//   4. both glide to the middle of the screen and duel (swing, block, clash),
//   5. the loser dissolves; points stream to the winner's score chip.
// When a table anchor can't be found (gallery demos, a hidden seat) the same steps play
// on the central stage. Everything is timed by `speed`; Instant never mounts the arena.
import { useContext, useEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { youText } from '../engine/text';
import { DiceTray, DieFace, DieLabel, type TrayDie } from './DiceTray';
import { sfx, duckMusic, type Sfx } from '../audio/audio';
import { CARD_INFO } from '../engine/cards';
import type { Card, ClashResult, ClashSide, GameEvent, Roll } from '../engine/types';
import { CardView } from './CardView';
import { HoloFigure } from './HoloFigure';
import { ThemeCtx } from './themeCtx';
import { burst, centerOf, shatter, stream } from './particles';

export const ARENA_EVENTS = new Set<GameEvent['type']>(['attack', 'reveal', 'redirect', 'clash', 'outcome', 'war', 'score', 'kingSwing', 'queenSwitch', 'slapStart', 'slap', 'reshuffleDiscard']);

interface HoloCard {
  card: Card;
  zero?: Card | null;
  name: string;
  pid: number;
  key: number;
}

/** A battle already in progress when this script starts (after a slap, a redirect or a King swing). */
export interface ArenaResume {
  attackerId: number;
  defenderId: number;
  attackCard: Card;
  zeroCard: Card | null;
  defCard: Card | null;
}

interface Props {
  script: GameEvent[];
  names: string[];
  speed: number; // multiplier, >0
  onDone: () => void;
  compact?: boolean; // gallery / guide embed
  /** War depth already reached before this script (war continuing across actions). */
  initialWar?: number;
  resume?: ArenaResume | null;
  /** Told when the duel takes the middle of the screen (the table dims) or hands it back. */
  onDocked?: (docked: boolean) => void;
}

type Pos = { x: number; y: number; k: number };
type Side = 'a' | 'd';
type Fate = '' | 'dissolve' | 'grey';

const FEET = 160 / 168; // the figure's feet, as a fraction of its box height (viewBox 0 -8 120 168)
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const T = (p: Pos) => `translate(${p.x}px, ${p.y}px) scale(${p.k})`;

/** Which swing a card throws in the duel. */
function attackPose(side: ClashSide): string {
  const r = side.card.rank;
  if (!side.ability) return 'strike';
  if (r === 'K') return 'swing';
  if (r === 'A') return 'thrust';
  if (r === 'J') return 'slap'; // a Jack in a war has no ability, so it never gets here
  if (r === 'Q' || r === 'JESTER' || r === '00' || r === '7' || r === '8' || r === '1' || r === '3') return 'cast';
  return 'strike';
}

export function Arena({ script, names, speed, onDone, compact, initialWar = 0, resume, onDocked }: Props) {
  const theme = useContext(ThemeCtx);
  const [atk, setAtk] = useState<HoloCard | null>(null);
  const [def, setDef] = useState<HoloCard | null>(null);
  const [pose, setPose] = useState<{ a: string; d: string }>({ a: 'idle', d: 'idle' });
  const [fate, setFate] = useState<{ a: Fate; d: Fate }>({ a: '', d: '' });
  const [docked, setDockedState] = useState(!!compact);
  const [atkFx, setAtkFx] = useState<string | null>(null);
  const [defFx, setDefFx] = useState<string | null>(null);
  const [clash, setClash] = useState<ClashResult | null>(null);
  const [rollsShown, setRollsShown] = useState(false);
  const [tray, setTray] = useState<{ dice: TrayDie[]; key: number } | null>(null);
  const trayDone = useRef<(() => void) | null>(null);
  const [valuesShown, setValuesShown] = useState(false);
  const [result, setResult] = useState<string | null>(null);
  const [banner, setBanner] = useState<{ text: string; kind: string } | null>(null);
  const [pop, setPop] = useState<string | null>(null);
  const [warDepth, setWarDepth] = useState(initialWar);
  const root = useRef<HTMLDivElement>(null);
  const actor = {
    aFig: useRef<HTMLDivElement>(null),
    aCard: useRef<HTMLDivElement>(null),
    dFig: useRef<HTMLDivElement>(null),
    dCard: useRef<HTMLDivElement>(null),
  };
  const dFlip = useRef<HTMLDivElement>(null);
  const anchor = {
    aFig: useRef<HTMLDivElement>(null),
    aCard: useRef<HTMLDivElement>(null),
    dFig: useRef<HTMLDivElement>(null),
    dCard: useRef<HTMLDivElement>(null),
  };
  const done = useRef(false);
  const keyRef = useRef(0);
  const onDockedRef = useRef(onDocked);
  useEffect(() => {
    onDockedRef.current = onDocked;
  }, [onDocked]);

  const finish = () => {
    if (done.current) return;
    done.current = true;
    if (!compact) duckMusic(false);
    onDone();
  };

  useEffect(() => {
    let cancelled = false;
    const S = speed;
    const wait = (ms: number) => sleep(ms * S);
    const colors = [theme.holo.a, theme.holo.b, '#ffffff'];
    const s = (n: Sfx) => !cancelled && sfx(n);
    const pos = new Map<HTMLElement, Pos>();
    const hidden: HTMLElement[] = [];
    const anims: Animation[] = [];
    let isDocked = !!compact;
    const game = root.current?.closest('.game') ?? null;

    // ---------- geometry ----------
    const rootRect = () => root.current!.getBoundingClientRect();
    const rel = (r: DOMRect) => {
      const R = rootRect();
      return { x: r.left - R.left, y: r.top - R.top, w: r.width, h: r.height };
    };
    const box = (el: HTMLElement | null) => (el ? rel(el.getBoundingClientRect()) : { x: 0, y: 0, w: 1, h: 1 });
    const figSize = () => box(anchor.aFig.current); // both figure anchors share a size
    const cardSize = () => box(anchor.aCard.current);
    const dockOf = (which: 'aFig' | 'aCard' | 'dFig' | 'dCard'): Pos => {
      const b = box(anchor[which].current);
      return { x: b.x, y: b.y, k: 1 };
    };
    /** The position that puts a figure of scale k with its feet at (cx, feetY). */
    const figAt = (cx: number, feetY: number, k: number): Pos => {
      const f = figSize();
      return { x: cx - (f.w * k) / 2, y: feetY - f.h * k * FEET, k };
    };
    /** Scale for a figure standing on a table card of height h. */
    const figK = (h: number) => Math.min(150, Math.max(70, h * 1.75)) / figSize().h;

    // ---------- moving actors ----------
    const place = (el: HTMLElement | null, p: Pos) => {
      if (!el) return;
      el.style.transform = T(p);
      pos.set(el, p);
    };
    const show = (el: HTMLElement | null, on = true) => {
      if (el) el.style.opacity = on ? '1' : '0';
    };
    const move = async (el: HTMLElement | null, to: Pos, ms: number, arc = 0, easing = 'cubic-bezier(.45,0,.25,1)') => {
      if (!el) return;
      const from = pos.get(el) ?? to;
      place(el, to);
      if (cancelled || ms <= 0) return;
      const n = arc ? 10 : 1;
      const frames: Keyframe[] = [];
      for (let i = 0; i <= n; i++) {
        const t = i / n;
        frames.push({ transform: T({ x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t - arc * 4 * t * (1 - t), k: from.k + (to.k - from.k) * t }) });
      }
      const a = el.animate(frames, { duration: ms * S, easing });
      anims.push(a);
      try {
        await a.finished;
      } catch {
        /* cancelled by Skip */
      }
    };
    const hide = (el: HTMLElement) => {
      el.style.visibility = 'hidden';
      hidden.push(el);
    };
    const facing = (el: HTMLElement | null, left: boolean) => el?.classList.toggle('face-l', left);
    const setPoseFresh = (side: Side, p: string) => {
      // drop to a neutral pose first so the same pose can replay
      flushSync(() => setPose((o) => ({ ...o, [side]: 'none' })));
      setPose((o) => ({ ...o, [side]: p }));
    };
    const midpoint = () => {
      const a = box(actor.aFig.current);
      const d = box(actor.dFig.current);
      const R = rootRect();
      return { x: R.left + (a.x + a.w + d.x) / 2, y: R.top + a.y + a.h * 0.45 };
    };

    // ---------- table anchors ----------
    const notArena = (el: Element | null) => (el && !el.closest('.arena') ? (el as HTMLElement) : null);
    const findSource = (cardId: string, pid: number): HTMLElement | null => {
      if (!game || compact) return null;
      const cands = Array.from(game.querySelectorAll(`[data-cid="${CSS.escape(cardId)}"]`)).map(notArena).filter(Boolean) as HTMLElement[];
      const card = cands.find((c) => c.closest('.my-hand') || c.closest(`[data-seat-pid="${pid}"]`));
      return card ?? null;
    };
    const findSlot = (pid: number, slot: number): HTMLElement | null => {
      if (!game || compact) return null;
      return notArena(game.querySelector(`[data-row-slot="${pid}:${slot}"] .card`));
    };
    const onScreen = (el: HTMLElement) => {
      const r = el.getBoundingClientRect();
      if (r.width < 4) return false;
      const cx = r.left + r.width / 2;
      const cy = r.top + r.height / 2;
      if (cx < 0 || cy < 0 || cx > innerWidth || cy > innerHeight) return false;
      const sc = el.closest('.opponents');
      if (sc) {
        const q = sc.getBoundingClientRect();
        if (cx < q.left || cx > q.right) return false;
      }
      return true;
    };
    /** Scroll a seat card into view (phones scroll the opponents sideways). */
    const ensureVisible = async (el: HTMLElement | null) => {
      if (!el) return false;
      if (onScreen(el)) return true;
      const sc = el.closest('.opponents');
      if (sc) {
        const q = sc.getBoundingClientRect();
        const r = el.getBoundingClientRect();
        sc.scrollTo({ left: sc.scrollLeft + (r.left + r.width / 2) - (q.left + q.width / 2), behavior: S > 0.3 ? 'smooth' : 'auto' });
      } else el.scrollIntoView({ block: 'nearest', inline: 'center' });
      // wait for the scroll to land (smooth scrolling has no finished event everywhere)
      for (let t = 0; t < 1200 && !cancelled; t += 60) {
        await sleep(60);
        if (onScreen(el) && t >= 240) break;
      }
      return onScreen(el);
    };

    // ---------- the duel stage ----------
    const setDocked = (on: boolean) => {
      isDocked = on;
      flushSync(() => setDockedState(on));
      if (!compact) onDockedRef.current?.(on);
    };
    const dock = async () => {
      setDocked(true);
      s('whoosh');
      facing(actor.aFig.current, false);
      facing(actor.dFig.current, true);
      show(actor.aCard.current);
      await Promise.all([
        move(actor.aFig.current, dockOf('aFig'), 460, 40),
        move(actor.aCard.current, dockOf('aCard'), 460, 30),
        actor.dFig.current ? move(actor.dFig.current, dockOf('dFig'), 460, 40) : null,
        actor.dCard.current ? move(actor.dCard.current, dockOf('dCard'), 460, 30) : null,
      ]);
    };
    const undock = () => {
      setDocked(false);
      show(actor.aCard.current, false); // the card waits on the stage while its hologram travels
    };
    /** A figure materializing out of a card at table position r (or a stage anchor). */
    const rise = async (el: HTMLElement | null, cx: number, feetY: number, k: number) => {
      if (!el) return;
      place(el, figAt(cx, feetY + 6, k * 0.3));
      el.classList.add('rising');
      show(el);
      s('rise');
      await move(el, figAt(cx, feetY, k), 420, 0, 'cubic-bezier(.2,1.35,.4,1)');
      el.classList.remove('rising');
    };
    const flipDefCard = async () => {
      const f = dFlip.current;
      if (!f) return;
      s('flip');
      if (S > 0.05) {
        const a = f.animate([{ transform: 'rotateY(0deg)' }, { transform: 'rotateY(180deg)' }], { duration: 360 * S, easing: 'cubic-bezier(.4,0,.2,1)' });
        anims.push(a);
        f.style.transform = 'rotateY(180deg)';
        try {
          await a.finished;
        } catch {
          /* skipped */
        }
      } else f.style.transform = 'rotateY(180deg)';
      s('reveal');
    };

    /** Attacker card on the table → card lifts → figure rises. */
    const enterAttacker = async (e: Extract<GameEvent, { type: 'attack' }>) => {
      const src = findSource(e.card.id, e.attackerId);
      const cardEl = actor.aCard.current;
      const figEl = actor.aFig.current;
      const cs = cardSize();
      if (src && onScreen(src)) {
        const r = rel(src.getBoundingClientRect());
        const k = r.w / cs.w;
        place(cardEl, { x: r.x, y: r.y, k });
        show(cardEl);
        hide(src);
        s('play');
        await move(cardEl, { x: r.x, y: r.y - r.h * 0.3, k: k * 1.06 }, 180);
        await rise(figEl, r.x + r.w / 2, r.y - r.h * 0.3 + r.h * 0.2, figK(r.h));
        return;
      }
      // on the stage
      setDocked(true);
      place(cardEl, dockOf('aCard'));
      show(cardEl);
      s('play');
      const f = dockOf('aFig');
      const fs = figSize();
      await rise(figEl, f.x + fs.w / 2, f.y + fs.h * FEET, 1);
    };

    /** The attacker challenges the defender's face-down card; it flips; the defender rises. */
    const challenge = async (e: Extract<GameEvent, { type: 'reveal' }>) => {
      const tgt = findSlot(e.playerId, e.slot);
      const visible = tgt ? await ensureVisible(tgt) : false;
      if (cancelled) return;
      const figA = actor.aFig.current;
      const cs = cardSize();
      if (tgt && visible) {
        if (isDocked) undock();
        const r = rel(tgt.getBoundingClientRect());
        const k = figK(r.h);
        const fs = figSize();
        const cur = pos.get(figA!) ?? { x: 0, y: 0, k: 1 };
        const fromLeft = cur.x + (fs.w * cur.k) / 2 <= r.x + r.w / 2;
        const R = rootRect();
        const half = (fs.w * k) / 2;
        let cx = fromLeft ? r.x - fs.w * k * 0.3 : r.x + r.w + fs.w * k * 0.3;
        cx = Math.min(R.width - half, Math.max(half, cx));
        facing(figA, !fromLeft);
        s('whoosh');
        await move(figA, figAt(cx, r.y + r.h * 0.95, k), 480, 70);
        if (cancelled) return;
        setPoseFresh('a', 'tap');
        s('tap');
        await wait(150);
        const c = rel(tgt.getBoundingClientRect());
        if (S > 0.05) burst(R.left + c.x + c.w / 2, R.top + c.y + c.h / 2, colors, 14, 'dot', 4);
        place(actor.dCard.current, { x: r.x, y: r.y, k: r.w / cs.w });
        show(actor.dCard.current);
        hide(tgt);
        await wait(90);
        await flipDefCard();
        if (cancelled) return;
        facing(actor.dFig.current, fromLeft);
        await rise(actor.dFig.current, r.x + r.w / 2, r.y + r.h * 0.2, k);
        setPose((o) => ({ ...o, a: 'idle' }));
        await wait(60);
        await dock();
        return;
      }
      // on the stage
      if (!isDocked) await dock();
      place(actor.dCard.current, dockOf('dCard'));
      show(actor.dCard.current);
      setPoseFresh('a', 'tap');
      s('tap');
      await wait(200);
      await flipDefCard();
      facing(actor.dFig.current, true);
      const f = dockOf('dFig');
      const fs = figSize();
      await rise(actor.dFig.current, f.x + fs.w / 2, f.y + fs.h * FEET, 1);
      setPose((o) => ({ ...o, a: 'idle' }));
    };

    const resetDuel = () => {
      setTray(null);
      setClash(null);
      setResult(null);
      setRollsShown(false);
      setValuesShown(false);
      setPop(null);
      setAtkFx(null);
      setDefFx(null);
      setFate({ a: '', d: '' });
    };

    if (!compact) duckMusic(true);
    (async () => {
      await sleep(0); // leave React's commit phase so flushSync can render actors right away
      if (cancelled) return;
      // a battle that is already under way starts on the stage
      if (resume) {
        flushSync(() => {
          setAtk({ card: resume.attackCard, zero: resume.zeroCard, name: names[resume.attackerId], pid: resume.attackerId, key: ++keyRef.current });
          setDef(resume.defCard ? { card: resume.defCard, name: names[resume.defenderId], pid: resume.defenderId, key: ++keyRef.current } : null);
        });
        if (dFlip.current) dFlip.current.style.transform = 'rotateY(180deg)';
        setDocked(true);
        for (const w of ['aFig', 'aCard', 'dFig', 'dCard'] as const) {
          place(actor[w].current, dockOf(w));
          show(actor[w].current);
        }
        facing(actor.dFig.current, true);
        await wait(250);
      }
      for (const e of script) {
        if (cancelled) return;
        switch (e.type) {
          case 'attack': {
            resetDuel();
            flushSync(() => {
              setAtk({ card: e.card, zero: e.zeroCard, name: names[e.attackerId], pid: e.attackerId, key: ++keyRef.current });
              setDef(null);
              setPose({ a: 'idle', d: 'idle' });
            });
            for (const el of [actor.aFig.current, actor.aCard.current]) el?.classList.remove('face-l');
            await enterAttacker(e);
            await wait(80);
            break;
          }
          case 'reveal': {
            flushSync(() => {
              setDef({ card: e.card, name: names[e.playerId], pid: e.playerId, key: ++keyRef.current });
              setPose((o) => ({ ...o, d: 'idle' }));
              setFate((f) => ({ ...f, d: '' }));
            });
            if (dFlip.current) dFlip.current.style.transform = 'rotateY(0deg)';
            await challenge(e);
            await wait(80);
            break;
          }
          case 'redirect':
            setBanner({ text: youText(`FLIP! ${names[e.fromId]} redirects to ${names[e.toId]}`), kind: 'redirect' });
            setDefFx('6');
            setPoseFresh('d', 'cast');
            s('m-6');
            await wait(1100);
            setFate((f) => ({ ...f, d: 'dissolve' }));
            show(actor.dCard.current, false);
            await wait(500);
            setBanner(null);
            setDefFx(null);
            break;
          case 'kingSwing':
            resetDuel();
            setBanner({ text: 'BIG SWING!', kind: 'swing' });
            setPoseFresh('a', 'swing');
            s('m-K');
            await wait(900);
            setBanner(null);
            flushSync(() => setDef(null));
            show(actor.dCard.current, false);
            show(actor.dFig.current, false);
            break;
          case 'slapStart': {
            if (!isDocked) await dock();
            const aRank = actor.aFig.current?.dataset.rank;
            const side: Side = aRank === 'J' ? 'a' : 'd';
            const other: Side = side === 'a' ? 'd' : 'a';
            setPoseFresh(side, 'slap');
            s('swing');
            await wait(260);
            setPoseFresh(other, 'block');
            await wait(160);
            const m = midpoint();
            if (S > 0.05) burst(m.x, m.y, colors, 40, 'dot', 8);
            s('slap');
            setBanner({ text: 'SLAP JACK!', kind: 'slap' });
            await wait(1200);
            setBanner(null);
            break;
          }
          case 'clash': {
            const r = e.result;
            if (!isDocked) await dock();
            setClash(r);
            // step in
            const fs = figSize();
            const step = fs.w * 0.14;
            const da = dockOf('aFig');
            const dd = dockOf('dFig');
            await Promise.all([move(actor.aFig.current, { ...da, x: da.x + step }, 160), move(actor.dFig.current, { ...dd, x: dd.x - step }, 160)]);
            // the attacker swings, the defender blocks
            const ap = attackPose(r.attacker);
            setPoseFresh('a', ap);
            s(ap === 'cast' ? 'rise' : 'swing');
            if (r.attacker.ability || r.zeroCard) {
              setAtkFx(r.zeroCard ? '0' : r.attacker.card.rank);
              s(`m-${r.zeroCard ? '0' : r.attacker.card.rank}` as Sfx);
            }
            await wait(150);
            setPoseFresh('d', 'block');
            await wait(200);
            const m = midpoint();
            if (S > 0.05) burst(m.x, m.y, colors, 22, 'dot', 6);
            s('parry');
            if (r.defender.ability && r.defender.card.rank !== '6') {
              setDefFx(r.defender.card.rank);
              s(`m-${r.defender.card.rank}` as Sfx);
            }
            await wait(300);
            const anyRolls = r.attacker.rolls.length + r.defender.rolls.length > 0;
            if (anyRolls) {
              // the dice are thrown into the arena and bounce around before landing
              const dice: TrayDie[] = [
                ...r.attacker.rolls.map((roll, slot) => ({ roll, side: 'atk' as const, slot })),
                ...r.defender.rolls.map((roll, slot) => ({ roll, side: 'def' as const, slot })),
              ];
              s('dice');
              await new Promise<void>((res) => {
                trayDone.current = res;
                setTray({ dice, key: ++keyRef.current });
              });
              if (cancelled) return;
              setRollsShown(true);
              setTray(null);
              await wait(200);
            }
            setValuesShown(true);
            await wait(480);
            // the decisive exchange
            setPoseFresh('a', 'strike');
            setPoseFresh('d', 'strike');
            await wait(280);
            const m2 = midpoint();
            if (S > 0.05) burst(m2.x, m2.y, colors, 50, 'dot', 9);
            s('clash');
            root.current?.classList.add('shake-sm');
            await wait(300);
            root.current?.classList.remove('shake-sm');
            await Promise.all([move(actor.aFig.current, da, 160), move(actor.dFig.current, dd, 160)]);
            break;
          }
          case 'outcome': {
            const kind = e.fullDefense ? 'fullDefense' : e.war && e.outcome === 'win' ? 'warWin' : e.war && e.outcome === 'lose' ? 'warLose' : e.outcome;
            setResult(kind);
            const aRect = actor.aFig.current?.getBoundingClientRect();
            const dRect = actor.dFig.current?.getBoundingClientRect();
            const fx = S > 0.05;
            if (kind === 'win' || kind === 'warWin') {
              setPoseFresh('a', 'win');
              setFate({ a: '', d: 'dissolve' });
              s('dissolve');
              s(kind === 'warWin' ? 'war' : 'win');
              if (kind === 'warWin') setTimeout(() => s('win'), 250);
              if (dRect && fx) shatter(dRect, colors);
              if (kind === 'warWin' && fx) {
                const pot = root.current?.querySelector('.war-stack') ?? root.current?.querySelector('.arena-stage');
                if (pot) {
                  const c = centerOf(pot);
                  burst(c.x, c.y, [...colors, theme.vars['--accent']], 120, 'star', 12);
                }
              }
            } else if (kind === 'lose' || kind === 'warLose') {
              setPoseFresh('d', 'win');
              setFate({ a: kind === 'warLose' ? 'grey' : 'dissolve', d: '' });
              s('dissolve');
              s('lose');
              if (aRect && fx) shatter(aRect, ['#888', '#555', theme.holo.b]);
            } else if (kind === 'void') {
              setDefFx('9');
              setPoseFresh('d', 'block');
              setPoseFresh('a', 'hit');
              setFate({ a: 'grey', d: '' });
              s('void');
            } else if (kind === 'fullDefense') {
              setFate({ a: 'grey', d: '' });
              s('fullDefense');
              setBanner({ text: 'FULL DEFENSE', kind: 'shield' });
            } else {
              setPoseFresh('a', 'lock');
              setPoseFresh('d', 'lock');
              s('tie');
            }
            await wait(kind === 'tie' ? 650 : kind === 'warWin' || kind === 'warLose' ? 1400 : 950);
            setBanner(null);
            break;
          }
          case 'war':
            setWarDepth(e.depth);
            setBanner({ text: `WAR! ×${e.depth}`, kind: 'war' });
            s('war');
            root.current?.classList.add('shake');
            await wait(1100);
            root.current?.classList.remove('shake');
            setBanner(null);
            break;
          case 'score': {
            setPop(`+${e.points} ${names[e.playerId]}`);
            s('score');
            const target = document.querySelector(`[data-score-pid="${e.playerId}"]`);
            const figs = [actor.aFig.current, actor.dFig.current];
            const from = figs.find((f) => f?.dataset.pid === String(e.playerId) && !f.classList.contains('dissolve')) ?? root.current?.querySelector('.arena-stage');
            if (target && from && S > 0.05) stream(centerOf(from), centerOf(target), colors, 26);
            await wait(800);
            break;
          }
          case 'queenSwitch':
            setBanner({ text: youText(`SWITCH! ${names[e.playerId]} swaps hand ↔ row`), kind: 'switch' });
            setAtkFx('Q');
            setPoseFresh('a', 'cast');
            s('switch');
            await wait(1200);
            setBanner(null);
            break;
          case 'slap': {
            if (!isDocked) await dock();
            setBanner({ text: youText(`SLAP! ${names[e.winnerId]} wins${e.falseSlap ? ' (false slap)' : ''}`), kind: 'slap' });
            const winnerSide: Side = actor.aFig.current?.dataset.pid === String(e.winnerId) ? 'a' : 'd';
            setPoseFresh(winnerSide, 'slap');
            s('slap');
            await wait(1000);
            setBanner(null);
            break;
          }
          case 'reshuffleDiscard':
            setBanner({ text: 'Discard pile reshuffled', kind: 'info' });
            s('reshuffle');
            await wait(900);
            setBanner(null);
            break;
        }
      }
      if (!cancelled) {
        await wait(compact ? 900 : 200);
        if (!cancelled) finish();
      }
    })();

    const onResize = () => {
      if (!isDocked) return;
      for (const w of ['aFig', 'aCard', 'dFig', 'dCard'] as const) if (actor[w].current) place(actor[w].current, dockOf(w));
    };
    addEventListener('resize', onResize);
    return () => {
      cancelled = true;
      removeEventListener('resize', onResize);
      anims.forEach((a) => a.cancel());
      hidden.forEach((el) => (el.style.visibility = ''));
      if (!compact) onDockedRef.current?.(false);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [script]);

  const atkInfo = atk ? CARD_INFO[atk.zero ? '0' : atk.card.rank] : null;
  const cardStyle = { ['--w' as string]: 'var(--dock-card)' };
  return (
    <div
      className={`arena holo-${theme.holo.style} ${compact ? 'compact' : ''} ${docked ? 'docked' : ''} ${result ? `res-${result}` : ''}`}
      ref={root}
      data-noflip
      style={{ ['--spd' as string]: String(speed) }}
    >
      <div className="arena-backdrop" />
      <div className="arena-stage">
        <div className="holo-floor" />
        {warDepth > 0 && <div className="war-stack">{Array.from({ length: Math.min(warDepth, 5) }, (_, i) => <span key={i} />)}</div>}
        <div className="holo-lane">
          <div className={`holo atk ${clash?.attacker.stripped ? 'stripped' : ''}`}>
            <div className="holo-name">{atk?.name}</div>
            <div className="fig-anchor" ref={anchor.aFig}>
              {atkFx && atk && <Fx rank={atkFx} side="atk" key={`a${atk.key}${atkFx}`} />}
            </div>
            <div className="card-anchor" ref={anchor.aCard} />
            {atkInfo && <div className="move-name">{atkInfo.move}</div>}
            {clash && <SideInfo side={clash.attacker} sideKey="atk" rollsShown={rollsShown} valuesShown={valuesShown} />}
          </div>
          <div className="vs">VS</div>
          <div className={`holo def ${clash?.defender.stripped ? 'stripped' : ''}`}>
            <div className="holo-name">{def?.name}</div>
            <div className="fig-anchor" ref={anchor.dFig}>
              {defFx && def && <Fx rank={defFx} side="def" key={`d${def.key}${defFx}`} />}
            </div>
            <div className="card-anchor" ref={anchor.dCard} />
            {def && <div className="move-name">{CARD_INFO[def.card.rank].move}</div>}
            {clash && <SideInfo side={clash.defender} sideKey="def" rollsShown={rollsShown} valuesShown={valuesShown} />}
          </div>
          {clash && valuesShown && (
            <div className="clash-reason">
              {clash.reverse && <span className="badge rev">⇄ Reverse</span>}
              <span>{clash.reason}</span>
            </div>
          )}
        </div>
        {result && <div className={`result-tag r-${result}`}>{{ win: 'ATTACK WINS', lose: 'DEFENSE HOLDS', tie: 'TIE', void: 'NINE LIVES', fullDefense: 'FULL DEFENSE', warWin: 'WAR WON!', warLose: 'WAR LOST' }[result]}</div>}
        {pop && <div className="score-pop" key={pop}>{pop}</div>}
        {banner && <div className={`arena-banner b-${banner.kind}`}>{banner.text}</div>}
      </div>

      {/* actors: cards and holograms that move between the table and the stage */}
      <div className="holo-actors">
        {atk && (
          <div key={`ac${atk.key}`} ref={actor.aCard} className={`holo-actor card-actor ${fate.a === 'dissolve' || fate.a === 'grey' ? 'spent' : ''}`}>
            <div className="holo-card-wrap">
              <CardView card={atk.card} faceUp size="lg" cid={`holo-${atk.card.id}`} style={cardStyle} />
              {atk.zero && <CardView card={atk.zero} faceUp size="sm" className="zero-combo" cid={`holo-${atk.zero.id}`} />}
            </div>
          </div>
        )}
        {atk && (
          <div key={`af${atk.key}`} ref={actor.aFig} className={`holo-actor fig-actor ${fate.a}`} data-rank={atk.zero ? '0' : atk.card.rank} data-pid={atk.pid}>
            <div className="beam" />
            <div className="fig-inner">
              <HoloFigure card={atk.zero ? atk.zero : atk.card} pose={pose.a} />
            </div>
          </div>
        )}
        {def && (
          <div key={`dc${def.key}`} ref={actor.dCard} className={`holo-actor card-actor ${fate.d === 'dissolve' ? 'spent' : ''}`}>
            <div className="holo-card-wrap">
              <div className="flip3d" ref={dFlip}>
                <div className="f-back"><CardView card={def.card} faceUp={false} size="lg" cid={`holo-b-${def.card.id}`} style={cardStyle} /></div>
                <div className="f-face"><CardView card={def.card} faceUp size="lg" cid={`holo-${def.card.id}`} style={cardStyle} /></div>
              </div>
            </div>
          </div>
        )}
        {def && (
          <div key={`df${def.key}`} ref={actor.dFig} className={`holo-actor fig-actor ${fate.d}`} data-rank={def.card.rank} data-pid={def.pid}>
            <div className="beam" />
            <div className="fig-inner">
              <HoloFigure card={def.card} pose={pose.d} />
            </div>
          </div>
        )}
      </div>

      {tray && <DiceTray key={tray.key} dice={tray.dice} speed={speed} onSettled={() => trayDone.current?.()} />}

      {!compact && (
        <button className="skip-btn" onClick={finish}>
          Skip ⏭
        </button>
      )}
    </div>
  );
}

function SideInfo({ side, sideKey, rollsShown, valuesShown }: { side: ClashResult['attacker']; sideKey: 'atk' | 'def'; rollsShown: boolean; valuesShown: boolean }) {
  return (
    <div className="side-info">
      {side.stripped && <span className="badge strip">ability removed</span>}
      {side.rolls.length > 0 && (
        <div className="dice-row">
          {side.rolls.map((r, i) => (
            <Die key={i} roll={r} shown={rollsShown} slot={`${sideKey}-${i}`} />
          ))}
        </div>
      )}
      {side.suitBonus !== 0 && valuesShown && <span className="badge suit">suit {side.suitBonus > 0 ? '+' : ''}{side.suitBonus}</span>}
      {valuesShown && <div className="battle-value">{side.value}</div>}
    </div>
  );
}

/** A landed die under its owner's value (the tray's dice glide into these slots). */
function Die({ roll, shown, slot }: { roll: Roll; shown: boolean; slot: string }) {
  return (
    <div className={`die die-${roll.die} ${shown ? 'landed' : 'slot'}`} data-die-slot={slot}>
      <DieFace die={roll.die} value={roll.value} />
      <DieLabel die={roll.die} />
    </div>
  );
}

/** Signature move effect layer per card attribute. */
export function Fx({ rank, side }: { rank: string; side: 'atk' | 'def' }) {
  const cls = `fx fx-${rank === '00' ? 'oo' : rank === 'JESTER' ? 'jester' : rank} fx-${side}`;
  switch (rank) {
    case 'JESTER':
      return <div className={cls}>{['⚀', '⚁', '⚂', '⚃', '⚄'].map((d, i) => <span key={i} style={{ animationDelay: `${i * 0.09}s` }}>{d}</span>)}</div>;
    case 'A': return <div className={cls}><span className="lance" /></div>;
    case 'K': return <div className={cls}><span className="slash" /><span className="slash s2" /></div>;
    case 'Q': return <div className={cls}><span className="vortex" /></div>;
    case 'J': return <div className={cls}><span className="hand">✋</span></div>;
    case '10': return <div className={cls}><span className="crown">♔</span><span className="beam" /></div>;
    case '9': return <div className={cls}>{Array.from({ length: 9 }, (_, i) => <span key={i} className="life" style={{ transform: `rotate(${i * 40}deg) translateY(-70px)` }} />)}</div>;
    case '8': return <div className={cls}><span className="wild-die">⚄</span></div>;
    case '7': return <div className={cls}><span className="wave" /><span className="wave w2" /></div>;
    case '6': return <div className={cls}><span className="spin">⟳</span></div>;
    case '5': return <div className={cls}><span className="rev">⇄</span></div>;
    case '4': return <div className={cls}><span className="ball" /></div>;
    case '3': return <div className={cls}><span className="twin">⚂</span><span className="twin t2">⚂</span></div>;
    case '2': return <div className={cls}><span className="clone" /><span className="clone c2" /><span className="mult">×</span></div>;
    case '1': return <div className={cls}><span className="d20">⬢</span></div>;
    case '0': return <div className={cls}><span className="aura" /><span className="aura a2" /></div>;
    case '00': return <div className={cls}><span className="halo" /><span className="halo h2" /></div>;
    default: return null;
  }
}
