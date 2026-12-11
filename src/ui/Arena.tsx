// Hologram battle arena. Plays a script of GameEvents as an animated sequence.
import { useContext, useEffect, useRef, useState } from 'react';
import { youText } from '../engine/text';
import { sfx, duckMusic, type Sfx } from '../audio/audio';
import { CARD_INFO } from '../engine/cards';
import type { Card, ClashResult, GameEvent, Roll } from '../engine/types';
import { CardView } from './CardView';
import { ThemeCtx } from './themeCtx';
import { burst, centerOf, shatter, stream } from './particles';

export const ARENA_EVENTS = new Set<GameEvent['type']>(['attack', 'reveal', 'redirect', 'clash', 'outcome', 'war', 'score', 'kingSwing', 'queenSwitch', 'slap', 'reshuffleDiscard']);

interface HoloCard {
  card: Card;
  zero?: Card | null;
  name: string;
  key: number;
}

interface Props {
  script: GameEvent[];
  names: string[];
  speed: number; // multiplier, >0
  onDone: () => void;
  compact?: boolean; // gallery / guide embed
  /** War depth already reached before this script (war continuing across actions). */
  initialWar?: number;
}

const DIE_LABEL: Record<Roll['die'], string> = { d6: 'd6', d20: 'd20', high: '8–15', low: '0–5' };

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export function Arena({ script, names, speed, onDone, compact, initialWar = 0 }: Props) {
  const theme = useContext(ThemeCtx);
  const [atk, setAtk] = useState<HoloCard | null>(null);
  const [def, setDef] = useState<HoloCard | null>(null);
  const [atkFx, setAtkFx] = useState<string | null>(null);
  const [defFx, setDefFx] = useState<string | null>(null);
  const [clash, setClash] = useState<ClashResult | null>(null);
  const [rollsShown, setRollsShown] = useState(false);
  const [valuesShown, setValuesShown] = useState(false);
  const [impact, setImpact] = useState(false);
  const [result, setResult] = useState<string | null>(null);
  const [banner, setBanner] = useState<{ text: string; kind: string } | null>(null);
  const [pop, setPop] = useState<string | null>(null);
  const [warDepth, setWarDepth] = useState(initialWar);
  const root = useRef<HTMLDivElement>(null);
  const done = useRef(false);
  const keyRef = useRef(0);

  const finish = () => {
    if (done.current) return;
    done.current = true;
    if (!compact) duckMusic(false);
    onDone();
  };

  useEffect(() => {
    let cancelled = false;
    const wait = (ms: number) => sleep(ms * speed);
    const colors = [theme.holo.a, theme.holo.b, '#ffffff'];
    const s = (n: Sfx) => !cancelled && sfx(n);
    if (!compact) duckMusic(true);
    (async () => {
      for (const e of script) {
        if (cancelled) return;
        switch (e.type) {
          case 'attack': {
            setClash(null); setResult(null); setRollsShown(false); setValuesShown(false); setImpact(false); setDefFx(null); setPop(null);
            setDef(null);
            setAtk({ card: e.card, zero: e.zeroCard, name: names[e.attackerId], key: ++keyRef.current });
            setAtkFx(e.zeroCard ? '0' : e.card.rank);
            s('play');
            await wait(380);
            s(`m-${e.zeroCard ? '0' : e.card.rank}` as Sfx);
            await wait(e.isWar ? 650 : 850);
            break;
          }
          case 'reveal':
            setDef({ card: e.card, name: names[e.playerId], key: ++keyRef.current });
            s('flip');
            await wait(250);
            s('reveal');
            await wait(650);
            break;
          case 'redirect':
            setBanner({ text: youText(`FLIP! ${names[e.fromId]} redirects to ${names[e.toId]}`), kind: 'redirect' });
            setDefFx('6');
            s('m-6');
            await wait(1400);
            setBanner(null);
            setDef(null);
            setDefFx(null);
            break;
          case 'kingSwing':
            setBanner({ text: 'BIG SWING!', kind: 'swing' });
            setResult(null); setClash(null); setRollsShown(false); setValuesShown(false); setImpact(false);
            setAtkFx('K');
            s('m-K');
            await wait(1000);
            setBanner(null);
            setDef(null);
            break;
          case 'clash': {
            const r = e.result;
            setClash(r);
            if (r.defender.ability && r.defender.card.rank !== '6') {
              setDefFx(r.defender.card.rank);
              s(`m-${r.defender.card.rank}` as Sfx);
            }
            await wait(550);
            const anyRolls = r.attacker.rolls.length + r.defender.rolls.length > 0;
            if (anyRolls) {
              setRollsShown(true);
              s('dice');
              await wait(1100);
            }
            setValuesShown(true);
            await wait(650);
            setImpact(true);
            s('clash');
            const c = root.current?.querySelector('.arena-stage');
            if (c && speed > 0) burst(centerOf(c).x, centerOf(c).y, colors, 50, 'dot', 9);
            await wait(700);
            break;
          }
          case 'outcome': {
            const kind = e.fullDefense ? 'fullDefense' : e.war && e.outcome === 'win' ? 'warWin' : e.war && e.outcome === 'lose' ? 'warLose' : e.outcome;
            setResult(kind);
            const defEl = root.current?.querySelector('.holo.def .card');
            const atkEl = root.current?.querySelector('.holo.atk .card');
            const pot = root.current?.querySelector('.war-stack') ?? root.current?.querySelector('.arena-stage');
            if (kind === 'warWin') {
              // the whole pot erupts in a fountain toward the winner
              s('war');
              setTimeout(() => s('win'), 250);
              if (defEl && speed > 0) shatter(defEl.getBoundingClientRect(), colors);
              if (pot && speed > 0) {
                const c = centerOf(pot);
                burst(c.x, c.y, [...colors, theme.vars['--accent']], 120, 'star', 12);
              }
            } else if (kind === 'warLose') {
              s('lose');
              if (atkEl && speed > 0) shatter(atkEl.getBoundingClientRect(), ['#777', '#555', '#999']);
            } else if (kind === 'win') {
              s('win');
              if (defEl && speed > 0) shatter(defEl.getBoundingClientRect(), colors);
            } else if (kind === 'lose') {
              s('lose');
              if (atkEl && speed > 0) shatter(atkEl.getBoundingClientRect(), ['#888', '#555', theme.holo.b]);
            } else if (kind === 'void') {
              s('void');
              setDefFx('9');
            } else if (kind === 'fullDefense') {
              s('fullDefense');
              setBanner({ text: 'FULL DEFENSE', kind: 'shield' });
            } else s('tie');
            await wait(kind === 'tie' ? 600 : kind === 'warWin' || kind === 'warLose' ? 1500 : 1100);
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
            const from = root.current?.querySelector('.arena-stage');
            if (target && from && speed > 0) stream(centerOf(from), centerOf(target), colors, 26);
            await wait(950);
            break;
          }
          case 'queenSwitch':
            setBanner({ text: youText(`SWITCH! ${names[e.playerId]} swaps hand ↔ row`), kind: 'switch' });
            setAtkFx('Q');
            s('switch');
            await wait(1200);
            setBanner(null);
            break;
          case 'slap':
            setBanner({ text: youText(`SLAP! ${names[e.winnerId]} wins${e.falseSlap ? ' (false slap)' : ''}`), kind: 'slap' });
            s('slap');
            await wait(900);
            setBanner(null);
            break;
          case 'reshuffleDiscard':
            setBanner({ text: 'Discard pile reshuffled', kind: 'info' });
            s('reshuffle');
            await wait(900);
            setBanner(null);
            break;
        }
      }
      if (!cancelled) {
        await wait(compact ? 900 : 250);
        if (!cancelled) finish();
      }
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [script]);

  const atkInfo = atk ? CARD_INFO[atk.zero ? '0' : atk.card.rank] : null;
  return (
    <div className={`arena holo-${theme.holo.style} ${compact ? 'compact' : ''} ${result ? `res-${result}` : ''}`} ref={root}>
      {!compact && <div className="arena-backdrop" />}
      <div className="arena-stage">
        <div className="holo-floor" />
        {warDepth > 0 && <div className="war-stack">{Array.from({ length: Math.min(warDepth, 5) }, (_, i) => <span key={i} />)}</div>}
        <div className="holo-lane">
          <div className={`holo atk ${impact ? 'lunge-r' : ''} ${clash?.attacker.stripped ? 'stripped' : ''}`}>
            {atk && (
              <div key={atk.key} className="holo-rise">
                <div className="holo-name">{atk.name}</div>
                <div className="holo-card-wrap">
                  <CardView card={atk.card} faceUp size={compact ? 'md' : 'lg'} />
                  {atk.zero && <CardView card={atk.zero} faceUp size="sm" className="zero-combo" />}
                </div>
                {atkFx && <Fx rank={atkFx} side="atk" key={`a${atk.key}${atkFx}`} />}
                {atkInfo && <div className="move-name">{atkInfo.move}</div>}
                {clash && <SideInfo side={clash.attacker} rollsShown={rollsShown} valuesShown={valuesShown} />}
              </div>
            )}
          </div>
          <div className="vs">{impact ? '✦' : 'VS'}</div>
          <div className={`holo def ${impact ? 'lunge-l' : ''} ${clash?.defender.stripped ? 'stripped' : ''}`}>
            {def ? (
              <div key={def.key} className="holo-flip">
                <div className="holo-name">{def.name}</div>
                <div className="holo-card-wrap">
                  <CardView card={def.card} faceUp size={compact ? 'md' : 'lg'} />
                </div>
                {defFx && <Fx rank={defFx} side="def" key={`d${def.key}${defFx}`} />}
                {clash && <SideInfo side={clash.defender} rollsShown={rollsShown} valuesShown={valuesShown} />}
              </div>
            ) : (
              atk && <div className="holo-placeholder"><CardView card={atk.card} faceUp={false} size={compact ? 'md' : 'lg'} /></div>
            )}
          </div>
        </div>
        {clash && valuesShown && (
          <div className="clash-reason">
            {clash.reverse && <span className="badge rev">⇄ Reverse</span>}
            <span>{clash.reason}</span>
          </div>
        )}
        {result && <div className={`result-tag r-${result}`}>{{ win: 'ATTACK WINS', lose: 'DEFENSE HOLDS', tie: 'TIE', void: 'NINE LIVES', fullDefense: 'FULL DEFENSE', warWin: 'WAR WON!', warLose: 'WAR LOST' }[result]}</div>}
        {pop && <div className="score-pop" key={pop}>{pop}</div>}
        {banner && <div className={`arena-banner b-${banner.kind}`}>{banner.text}</div>}
      </div>
      {!compact && (
        <button className="skip-btn" onClick={finish}>
          Skip ⏭
        </button>
      )}
    </div>
  );
}

function SideInfo({ side, rollsShown, valuesShown }: { side: ClashResult['attacker']; rollsShown: boolean; valuesShown: boolean }) {
  return (
    <div className="side-info">
      {side.stripped && <span className="badge strip">ability removed</span>}
      {rollsShown && side.rolls.length > 0 && (
        <div className="dice-row">
          {side.rolls.map((r, i) => (
            <Die key={i} roll={r} delay={i * 90} />
          ))}
        </div>
      )}
      {side.suitBonus !== 0 && valuesShown && <span className="badge suit">suit {side.suitBonus > 0 ? '+' : ''}{side.suitBonus}</span>}
      {valuesShown && <div className="battle-value">{side.value}</div>}
    </div>
  );
}

function Die({ roll, delay }: { roll: Roll; delay: number }) {
  const [v, setV] = useState<number | null>(null);
  useEffect(() => {
    let n = 0;
    const [lo, hi] = { d6: [1, 6], d20: [1, 20], high: [8, 15], low: [0, 5] }[roll.die];
    const id = setInterval(() => {
      n++;
      if (n > 9) {
        setV(roll.value);
        clearInterval(id);
      } else setV(lo + Math.floor(Math.random() * (hi - lo + 1)));
    }, 70 + delay / 10);
    return () => clearInterval(id);
  }, [roll, delay]);
  return (
    <div className={`die die-${roll.die} ${v === roll.value ? 'landed' : 'rolling'}`} title={DIE_LABEL[roll.die]}>
      <span>{v ?? '?'}</span>
      <small>{DIE_LABEL[roll.die]}</small>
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
