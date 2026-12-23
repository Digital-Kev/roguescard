// Glass hologram battles: the same scripts as the classic Arena, played by the 3D fighters in src/holo.
// Any problem at all hands the same script to the classic Arena, so a battle always finishes.
import { useContext, useEffect, useRef, useState } from 'react';
import { duckMusic, sfx } from '../audio/audio';
import { CARD_INFO, cardName } from '../engine/cards';
import { youText } from '../engine/text';
import type { ClashResult, ClashSide, GameEvent } from '../engine/types';
import { canPlay, compile, figuresFor, type Cue, type Duel, type ResultKind } from '../holo/compile';
import { failed, holoAvailable, NotReady, ready } from '../holo/engine';
import { LOOKS } from '../holo/looks.js';
import { Show } from '../holo/show.js';
import { Arena, type ArenaResume } from './Arena';
import { DieFace, DieLabel } from './DiceTray';
import { centerOf, stream } from './particles';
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

/** Hologram battle when this device can show one, the classic arena otherwise. */
export function BattleArena(p: Props) {
  const [classic, setClassic] = useState(() => !holoAvailable() || !canPlay(p.script, p.resume));
  return classic ? <Arena {...p} /> : <HoloArena {...p} onFail={() => setClassic(true)} />;
}

const RESULT: Record<ResultKind, string> = { win: 'ATTACK WINS', lose: 'DEFENSE HOLDS', tie: 'TIE', void: 'NINE LIVES', fullDefense: 'FULL DEFENSE', warWin: 'WAR WON!', warLose: 'WAR LOST' };
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

function HoloArena({ script, names, speed, compact, onDone, initialWar = 0, resume, onDocked, onFail }: Props & { onFail: () => void }) {
  const theme = useContext(ThemeCtx);
  const [duel, setDuel] = useState<Duel | null>(null);
  const [defShown, setDefShown] = useState(false);
  const [clash, setClash] = useState<ClashResult | null>(null);
  const [valuesShown, setValuesShown] = useState(false);
  const [result, setResult] = useState<ResultKind | null>(null);
  const [banner, setBanner] = useState<{ text: string; kind: string } | null>(null);
  const [pop, setPop] = useState<string | null>(null);
  const [war, setWar] = useState(initialWar);
  const [phase, setPhase] = useState<'wait' | 'on' | 'leave'>('wait');
  const host = useRef<HTMLDivElement>(null);
  const labels = useRef<HTMLDivElement>(null);
  const root = useRef<HTMLDivElement>(null);
  const done = useRef(false);
  const fns = useRef({ onDone, onDocked, onFail, theme });
  useEffect(() => {
    fns.current = { onDone, onDocked, onFail, theme };
  });

  const finish = () => {
    if (done.current) return;
    done.current = true;
    if (!compact) duckMusic(false);
    fns.current.onDone();
  };

  useEffect(() => {
    let stop = false;
    let frame = 0;
    let timer = 0;
    let show: Show | null = null;
    let canvas: HTMLCanvasElement | null = null;
    const marked: Element[] = [];
    const colors = () => [fns.current.theme.holo.a, fns.current.theme.holo.b, '#ffffff'];
    const giveUp = (why: unknown) => {
      if (stop || done.current) return;
      stop = true;
      if (!(why instanceof NotReady)) failed(why);
      fns.current.onFail();
    };
    const lost = (e: Event) => {
      e.preventDefault();
      giveUp('the graphics context was lost');
    };

    /** Point out on the table which card attacks which, before the stage opens. */
    const pointOut = () => {
      const game = root.current?.closest('.game');
      const a = script.find((e) => e.type === 'attack');
      const d = script.find((e) => e.type === 'reveal');
      const els: (Element | null | undefined)[] = [];
      if (a) els.push([...(game?.querySelectorAll(`[data-cid="${CSS.escape(a.card.id)}"]`) ?? [])].find((c) => c.closest('.my-hand') || c.closest(`[data-seat-pid="${a.attackerId}"]`)));
      if (d) els.push(game?.querySelector(`[data-row-slot="${d.playerId}:${d.slot}"] .card`));
      for (const el of els) if (el) { el.classList.add('holo-pick'); marked.push(el); }
      return marked.length > 0;
    };

    const run = async () => {
      await sleep(0);
      if (stop) return;
      const t0 = performance.now();
      const picked = pointOut();
      const { stage, canvas: cv } = await ready(figuresFor(script, resume), compact ? 20000 : undefined);
      if (stop) return;
      canvas = cv;
      cv.addEventListener('webglcontextlost', lost);
      const duels = compile(script, { names, resume, quick: speed < 0.7 });
      const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
      const look = () => LOOKS.find((l) => l.id === fns.current.theme.id) ?? LOOKS[0];
      let n = -1, t = 0, next = 0, last = 0, avg = 16, slowFrames = 0;
      let current: Duel = duels[0];

      const begin = () => {
        show?.dispose();
        n++;
        current = duels[n];
        t = 0;
        next = 0;
        show = new Show(stage, current.battle);
        show.calm = calm;
        setDuel(current);
        setDefShown(current.shownAt < 0);
        setClash(null);
        setValuesShown(false);
        setResult(null);
        setPhase('on');
      };
      const act = (c: Cue) => {
        switch (c.do) {
          case 'sfx': sfx(c.name); break;
          case 'banner': setBanner(c.text ? { text: youText(c.text), kind: c.kind } : null); break;
          case 'clash': setClash(c.result); break;
          case 'values': setValuesShown(true); break;
          case 'result': setResult(c.kind); break;
          case 'war': setWar(c.depth); break;
          case 'shake':
            if (!calm) root.current?.classList.add('shake');
            setTimeout(() => root.current?.classList.remove('shake'), 800);
            break;
          case 'score': {
            const R = cv.getBoundingClientRect();
            const p = c.side === null ? [R.width / 2, R.height / 2] : stage.project(show!.at(c.side, 1, t, [0, 0.2, 0]));
            setPop(`+${c.points} ${names[c.pid]}`);
            if (compact) break; // no table or score board behind a preview
            // the table comes back into view so the points can fly to the player's score
            setPhase('leave');
            fns.current.onDocked?.(false);
            const target = document.querySelector(`[data-score-pid="${c.pid}"]`);
            if (target && speed > 0.05) stream({ x: R.left + p[0], y: R.top + p[1] }, centerOf(target), colors(), 26);
            break;
          }
        }
      };
      const paint = () => {
        const S = show!.state(t, 0);
        stage.draw(S);
        const box = labels.current;
        if (!box) return;
        while (box.children.length < S.labels.length) box.append(document.createElement('b'));
        [...box.children].forEach((e, i) => {
          const l = S.labels[i], el = e as HTMLElement;
          el.hidden = !l;
          if (!l) return;
          const [x, y] = stage.project(l.p);
          if (el.textContent !== l.text) el.textContent = l.text;
          el.style.opacity = String(Math.min(1, (t - l.at) * 5));
          el.style.transform = `translate(${x}px, ${y}px) translate(-50%, -50%)`;
        });
      };
      // Browsers pause animation frames in a covered window; the timer keeps the battle going there.
      const queueFrame = () => {
        frame = requestAnimationFrame((now) => tick(now, false));
        timer = window.setTimeout(() => tick(performance.now(), true), 400);
      };
      const tick = (now: number, paused: boolean) => {
        cancelAnimationFrame(frame);
        clearTimeout(timer);
        if (stop) return;
        try {
          const dt = last ? Math.max(0, Math.min(now - last, paused ? 1500 : 100)) : 16;
          last = now;
          // keep it smooth: draw fewer pixels on slower devices, and stop trying on hopeless ones
          if (!paused) avg = avg * 0.94 + dt * 0.06;
          if (avg > 27 && stage.scale > 0.5) {
            stage.scale *= 0.85;
            avg = 18;
          }
          slowFrames = !paused && avg > 85 ? slowFrames + 1 : 0;
          if (slowFrames > 25) return giveUp('too slow on this device');
          let rate = 1;
          for (const s of current.battle.slow) if (t >= s[0] && t < s[1]) rate *= s[2];
          t += (dt / 1000 / speed) * rate;
          if (t >= current.shownAt) setDefShown(true);
          while (next < current.cues.length && current.cues[next].t <= t) act(current.cues[next++].cue);
          if (t >= current.battle.len) {
            if (n + 1 >= duels.length) return finish();
            begin();
          }
          show!.theme(look());
          paint();
          queueFrame();
        } catch (e) {
          giveUp(e);
        }
      };

      // hold on the table for a beat, so everyone sees which card attacks which
      if (picked) await sleep(Math.max(0, 420 * speed - (performance.now() - t0)));
      if (stop) return;
      host.current?.append(cv);
      sfx('whoosh');
      fns.current.onDocked?.(true);
      begin();
      show!.theme(look());
      queueFrame();
    };

    if (!compact) duckMusic(true);
    run().catch(giveUp);
    return () => {
      stop = true;
      cancelAnimationFrame(frame);
      clearTimeout(timer);
      canvas?.removeEventListener('webglcontextlost', lost);
      canvas?.remove();
      try {
        show?.dispose();
      } catch {
        /* the renderer is already gone */
      }
      marked.forEach((e) => e.classList.remove('holo-pick'));
      fns.current.onDocked?.(false);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [script]);

  const atk = duel?.attacker, def = defShown ? duel?.defender : null;
  return (
    <div className={`arena holo3d ${compact ? 'compact' : ''} ${phase} ${result ? `res-${result}` : ''}`} ref={root} data-noflip>
      <div className="holo3d-host" ref={host} />
      <div className="holo3d-labels" ref={labels} />
      {compact && phase === 'wait' && <div className="holo3d-wait">Preparing holograms…</div>}
      {phase !== 'wait' && (
        <>
          {atk && (
            <Corner side="atk" name={names[atk.pid]} title={atk.zero ? `Zero to Hero + ${cardName(atk.card)}` : cardName(atk.card)} move={CARD_INFO[atk.zero ? '0' : atk.card.rank].move}
              info={clash?.attacker} shown={valuesShown} lost={result === 'lose' || result === 'warLose' || result === 'fullDefense'} />
          )}
          {def && (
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
      {pop && <div className="score-pop" key={pop}>{pop}</div>}
      {banner && <div className={`arena-banner b-${banner.kind}`}>{banner.text}</div>}
      {!compact && (
        <button className="skip-btn" onClick={finish}>
          Skip ⏭
        </button>
      )}
    </div>
  );
}

/** Name, card, dice and value of one fighter, in its top corner. */
function Corner({ side, name, title, move, info, shown, lost }: { side: 'atk' | 'def'; name: string; title: string; move: string; info?: ClashSide; shown: boolean; lost: boolean }) {
  return (
    <div className={`holo3d-side ${side} ${lost ? 'lost' : ''}`}>
      <div className="h-name">{name}</div>
      <div className="h-card">{title}</div>
      <div className="h-move">{info?.stripped ? <span className="badge strip">ability removed</span> : move}</div>
      {info && shown && (
        <div className="h-row">
          <span className="battle-value">{info.value}</span>
          {info.rolls.length > 0 && (
            <span className="dice-row">
              {info.rolls.map((r, i) => (
                <span className={`die die-${r.die} landed`} key={i}>
                  <DieFace die={r.die} value={r.value} />
                  <DieLabel die={r.die} />
                </span>
              ))}
            </span>
          )}
          {info.suitBonus !== 0 && <span className="badge suit">suit {info.suitBonus > 0 ? '+' : ''}{info.suitBonus}</span>}
        </div>
      )}
    </div>
  );
}
