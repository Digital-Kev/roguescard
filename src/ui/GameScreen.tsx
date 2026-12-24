import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { youText } from '../engine/text';
import { sfx, setMusic } from '../audio/audio';
import { decide } from '../engine/ai';
import { CARD_INFO, cardName, printedValue } from '../engine/cards';
import { apply, pending, RuleError } from '../engine/game';
import type { Action, Card, GameEvent, GameState, Pending, Player, Rank } from '../engine/types';
import type { Achievement } from '../progress/achievements';
import { STYLE_NAME } from '../progress/cast';
import { dayKey, goalById, goalMet } from '../progress/daily';
import { newMeta, stepMeta, stepProgress, type GameMeta, type Progress, type Segment } from '../progress/store';
import type { TableLink } from '../online/link';
import type { ThemeSpec } from '../themes/themes';
import { ARENA_EVENTS, type ArenaResume } from './Arena';
import { BattleArena } from './HoloArena';
import { warmFlat } from '../flat/screen';
import { warmUp } from '../holo/engine';
import { CardView } from './CardView';
import { useCardFlip } from './flip';
import { confetti } from './particles';
import { clearSave, saveGame, speedFactor, type Prefs, type Stats } from './prefs';
import { GameOver, type OverChoice } from './GameOver';
import { SlapGame } from './SlapGame';
import { reactionTo, type Remark } from './reactions';
import { CoachBubble, JesterTip, newTipRanks, stopSpeaking, TutorialFinish, useTutorial, type FinishChoice } from './Coach';

interface Props {
  initial: GameState;
  initialEvents: GameEvent[];
  prefs: Prefs;
  theme: ThemeSpec;
  onExit: () => void;
  onOpenSettings: () => void;
  onOpenLearn: () => void;
  onStats: (fn: (s: Stats) => Stats) => void;
  onPrefs: (fn: (p: Prefs) => Prefs) => void;
  /** What this game is (daily, adventure...) and its record so far. */
  initialMeta?: GameMeta;
  progress: Progress;
  onProgress: (p: Progress) => void;
  /** A choice on the final screen other than going back to the menu. */
  onOver?: (c: OverChoice, meta: GameMeta) => void;
  /** Run the Jester's guided tutorial on this (set-up) game. */
  tutorial?: boolean;
  /** Settings or the rules are open over the game: hold everything. */
  paused?: boolean;
  /** An online table: moves go to the server, and what happened comes back from it. */
  remote?: TableLink;
  onTutorialChoice?: (c: Exclude<FinishChoice, 'keep'>) => void;
}

const noNews = () => () => {};
const zero = () => 0;

type Target = { playerId: number; slot: number };

export function GameScreen({ initial, initialEvents, initialMeta, progress, onProgress, onOver, prefs, theme, onExit, onOpenSettings, onOpenLearn, onStats, onPrefs, tutorial = false, paused = false, remote, onTutorialChoice }: Props) {
  const [state, setState] = useState(initial);
  const [arena, setArena] = useState<(Segment & { key: number }) | null>(null);
  const metaRef = useRef<GameMeta>(initialMeta ?? newMeta());
  const [meta, setMeta] = useState(metaRef.current); // what may be shown: follows the committed state
  const progressRef = useRef(progress);
  progressRef.current = progress;
  const earned = useRef<Achievement[]>([]); // announced once the battle has played out
  const [unlocks, setUnlocks] = useState<Achievement[]>([]);
  const said = useRef<Remark | null>(null);
  const [remark, setRemark] = useState<Remark | null>(null);
  const replay = useRef<Segment[]>([]);
  const [arenaDocked, setArenaDocked] = useState(false);
  const [version, setVersion] = useState(0);
  const [selected, setSelected] = useState<string[]>([]);
  const [zeroOn, setZeroOn] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [logOpen, setLogOpen] = useState(false);
  const [dealing, setDealing] = useState(initialEvents.some((e) => e.type === 'deal'));
  const [riffle, setRiffle] = useState(false);
  const humans = state.players.filter((p) => p.isHuman);
  const [viewer, setViewer] = useState<number>(humans[0]?.id ?? 0);
  // pass-and-play opens (and resumes) on the hand-over screen, so nobody sees the first hand by accident
  const [handoff, setHandoff] = useState<number | null>(() => {
    if (humans.length < 2) return null;
    const p = pending(initial);
    return 'playerId' in p && initial.players[p.playerId].isHuman ? p.playerId : humans[0].id;
  });
  const nextState = useRef<GameState | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const speed = speedFactor(prefs.speed);
  const pend = useMemo(() => pending(state), [state]);
  const hotSeat = humans.length > 1;
  const overDone = useRef(false);
  const tut = useTutorial(tutorial, state, pend, !!arena || dealing || pend.kind === 'slap', selected, prefs.coachVoice && !prefs.muted);
  const tutRef = useRef(tut);
  tutRef.current = tut;
  const [tips, setTips] = useState<Rank[]>([]);

  useEffect(() => setMusic(theme.music, 'game'), [theme]);

  // sculpt the hologram fighters (or get the flat effects ready) while the cards are dealt and placed
  useEffect(() => {
    if (speed <= 0) return;
    const t = setTimeout(prefs.battles3d ? warmUp : warmFlat, 400);
    return () => clearTimeout(t);
  }, [speed, prefs.battles3d]);

  // initial shuffle + deal
  useEffect(() => {
    if (!dealing) return;
    sfx('shuffle');
    const t1 = setTimeout(() => {
      setDealing(false);
      setVersion((v) => v + 1);
      const n = state.players.length * 10;
      for (let i = 0; i < Math.min(n, 40); i++) setTimeout(() => sfx('deal'), i * Math.min(45, 2600 / n) * Math.max(speed, 0.2));
    }, 1300 * Math.max(speed, 0.15));
    return () => clearTimeout(t1);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useCardFlip(rootRef, speed, `${version}-${dealing}`);

  const showToast = (t: string) => {
    setToast(t);
    setTimeout(() => setToast((x) => (x === t ? null : x)), 2200);
  };

  const commit = useCallback(
    (s: GameState) => {
      setState(s);
      setVersion((v) => v + 1);
      setSelected([]);
      setZeroOn(false);
      setMeta(metaRef.current);
      if (earned.current.length) {
        const fresh = earned.current;
        earned.current = [];
        sfx('achieve');
        setUnlocks((q) => [...q, ...fresh]);
      }
      if (said.current) setRemark(said.current);
      said.current = null;
    },
    [],
  );

  /** Plays out what a move did: records, sounds, the battle, then the new table. */
  const absorb = useCallback(
    (r: { state: GameState; events: GameEvent[] }) => {
      tutRef.current.onEvents(r.events);
      if (!tutorial && prefs.jesterTips) {
        const fresh = newTipRanks(r.events, prefs.seenTips, viewer, state.battle?.attackerId, state.settings.off);
        if (fresh.length) {
          setTips((q) => [...q, ...fresh.filter((k) => !q.includes(k))]);
          onPrefs((p) => ({ ...p, seenTips: [...p.seenTips, ...fresh.filter((k) => !p.seenTips.includes(k))] }));
        }
      }
      const script = r.events.filter((e) => ARENA_EVENTS.has(e.type));
      const meaningful = script.some((e) => e.type !== 'reshuffleDiscard');
      // A battle continuing after a decision (redirect, King swing, slap) starts on the stage
      // with the attacker, and the defender too unless the script reveals a new one.
      const b = state.battle;
      let resume: ArenaResume | null = null;
      if (b && meaningful && !script.some((e) => e.type === 'attack')) {
        const defCard = script.some((e) => e.type === 'reveal') ? null : state.players[b.defenderId].row[b.slot];
        resume = { attackerId: b.attackerId, defenderId: b.defenderId, attackCard: b.attackCard, zeroCard: b.zeroCard, defCard };
      }
      const segment: Segment | null = meaningful ? { script, resume, war: b?.isWar ? b.revealed.length : 0 } : null;
      if (!tutorial) {
        const before = metaRef.current;
        const step = { prev: state, events: r.events, next: r.state, segment };
        metaRef.current = stepMeta(before, step);
        if (humans.length === 1 && !remote) {
          const { p, fresh } = stepProgress(progressRef.current, before, metaRef.current, step, dayKey());
          progressRef.current = p;
          onProgress(p);
          earned.current.push(...fresh);
        }
        if (prefs.chatter) said.current = reactionTo(r.events, r.state);
      }
      // Save before the battle plays out, so reloading mid-animation can't take the move back.
      if (!tutorial && !remote) {
        if (r.state.phase === 'over') {
          clearSave(metaRef.current.mode);
          const won = r.state.winners.some((w) => r.state.players[w].isHuman);
          const best = Math.max(...r.state.players.filter((p) => p.isHuman).map((p) => p.score), 0);
          onStats((st) => ({ ...st, played: st.played + 1, won: st.won + (won ? 1 : 0), bestScore: Math.max(st.bestScore, best) }));
        } else saveGame(r.state, metaRef.current);
      }
      // table sounds
      for (const e of r.events) {
        if (e.type === 'draw') sfx('draw');
        else if (e.type === 'placeFaceDown') sfx('place');
        else if (e.type === 'rowShuffle') setTimeout(() => sfx('rowShuffle'), 200);
        else if (e.type === 'discard') sfx('discard');
        if (tutorial) continue;
        if (e.type === 'war' && state.players[e.attackerId].isHuman) onStats((st) => ({ ...st, wars: st.wars + 1 }));
        if (e.type === 'slap' && state.players[e.winnerId].isHuman) onStats((st) => ({ ...st, slaps: st.slaps + 1 }));
      }
      if (r.events.some((e) => e.type === 'reshuffleDiscard')) {
        setRiffle(true);
        setTimeout(() => setRiffle(false), 1300 * Math.max(speed, 0.4));
      }
      if (segment && speed > 0) {
        nextState.current = r.state;
        setArena({ ...segment, key: Date.now() });
      } else {
        if (meaningful) {
          const line = battleSummary(r.events, state.players);
          if (line) showToast(youText(line));
        }
        commit(r.state);
      }
    },
    [state, speed, commit, onStats, onPrefs, tutorial, prefs.jesterTips, prefs.seenTips, prefs.chatter, viewer, humans.length, onProgress, remote],
  );

  const [waiting, setWaiting] = useState(false); // online: a move was sent and not answered yet
  const dispatch = useCallback(
    (action: Action) => {
      if (nextState.current) return; // a battle animation is playing; its result isn't committed yet
      const actor = 'playerId' in action ? action.playerId : null;
      if (actor !== null && state.players[actor].isHuman && !tutRef.current.actionAllowed(action)) {
        sfx('error');
        return;
      }
      if (remote) {
        if (waiting) return;
        setWaiting(true);
        remote.send({ t: 'act', action });
        return;
      }
      let r: { state: GameState; events: GameEvent[] };
      try {
        r = apply(state, action);
      } catch (e) {
        if (e instanceof RuleError) {
          sfx('error');
          showToast(e.message);
          return;
        }
        throw e;
      }
      absorb(r);
    },
    [state, absorb, remote, waiting],
  );

  const arenaDone = useCallback(() => {
    const more = replay.current.shift();
    setArena(more ? { ...more, key: Date.now() } : null);
    if (nextState.current) {
      commit(nextState.current);
      nextState.current = null;
    }
  }, [commit]);

  // what a computer player says fades by itself; a battle or a menu ends it early
  useEffect(() => {
    if (!remark) return;
    const t = setTimeout(() => setRemark(null), 3200);
    return () => clearTimeout(t);
  }, [remark]);
  useEffect(() => {
    if (!unlocks.length) return;
    const t = setTimeout(() => setUnlocks((q) => q.slice(1)), 4200);
    return () => clearTimeout(t);
  }, [unlocks]);

  const watchBest = () => {
    const [first, ...rest] = meta.best;
    if (!first) return;
    replay.current = rest;
    setArena({ ...first, key: Date.now() });
  };

  // online: play what the server sent, one move at a time
  const news = useSyncExternalStore(remote?.subscribe ?? noNews, remote?.snapshot ?? zero);
  useEffect(() => {
    if (!remote || dealing) return;
    const next = remote.inbox[0];
    if (!next) return;
    if (next.sync) {
      remote.inbox.shift();
      replay.current = [];
      nextState.current = null;
      setArena(null);
      setWaiting(false);
      commit(next.state);
      return;
    }
    if (arena || tips.length > 0) return;
    const t = setTimeout(() => {
      remote.inbox.shift();
      setWaiting(false);
      absorb(next);
    }, next.events.some((e) => e.type === 'attack') ? 350 : 120);
    return () => clearTimeout(t);
  }, [remote, news, state, arena, dealing, tips.length, absorb, commit]);
  const notice = remote?.notice;
  useEffect(() => {
    if (!notice || Date.now() - notice.key > 3000) return;
    setWaiting(false);
    showToast(notice.text);
  }, [notice]);

  // AI driver + hot-seat handoff
  useEffect(() => {
    if (arena || dealing || menuOpen || paused || handoff !== null || tips.length > 0) return; // a Jester tip waits for "Got it"
    if (remote || pend.kind === 'over' || pend.kind === 'slap') return;
    const p = state.players[pend.playerId];
    if (p.isHuman) {
      if (hotSeat && p.id !== viewer) setHandoff(p.id);
      return;
    }
    const delay = (pend.kind === 'attack' ? 700 : 450) * Math.max(speed, 0.1) + 60;
    if (tutRef.current.botMove() === 'wait') return;
    const t = setTimeout(() => {
      const m = tutRef.current.botMove();
      if (m === 'wait') return;
      const a = m ?? decide(state, pend);
      if (a) dispatch(a);
    }, delay);
    return () => clearTimeout(t);
  }, [state, pend, arena, dealing, menuOpen, paused, handoff, hotSeat, viewer, speed, dispatch, tut.stepKey, tips.length, remote]);

  // game over effects (stats are recorded when the last move is made)
  useEffect(() => {
    if (state.phase !== 'over' || overDone.current) return;
    overDone.current = true;
    if (tutorial) return;
    const humanWon = state.winners.some((w) => state.players[w].isHuman);
    if (humanWon) {
      sfx('gameWin');
      if (speed > 0) confetti([theme.holo.a, theme.holo.b, theme.vars['--accent'], '#ffffff']);
    } else sfx('gameLose');
  }, [state, speed, theme, tutorial]);

  // keyboard shortcuts: 1–7 select hand card
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (arena || paused || handoff !== null) return;
      const n = Number(e.key);
      const me = state.players[viewer];
      if (n >= 1 && n <= me.hand.length) toggleCard(me.hand[n - 1]);
      if (e.key === 'Escape') setMenuOpen((m) => !m);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const me = state.players[viewer];
  const myTurnPend = !waiting && !arena && !dealing && pend.kind !== 'over' && 'playerId' in pend && pend.playerId === viewer && handoff === null ? pend : null;
  const battle = state.battle;

  // ----- interaction rules -----
  const selectLimit = (p: Pending | null): number => {
    if (!p) return 0;
    switch (p.kind) {
      case 'setupPlace': return 5;
      case 'attack': case 'war': case 'redirectReplace': return 1;
      case 'place': case 'discardDown': return p.count;
      default: return 0;
    }
  };

  function toggleCard(c: Card) {
    const lim = selectLimit(myTurnPend);
    if (!lim || !tut.cardAllowed(c.id)) return;
    sfx('click');
    const pk = myTurnPend!.kind;
    if ((pk === 'attack' || pk === 'war') && c.rank === '0' && !powersOff.includes('0') && selected.length === 1 && selected[0] !== c.id) {
      const sel = me.hand.find((h) => h.id === selected[0]);
      if (sel && sel.rank !== '0') {
        setZeroOn((z) => !z);
        return;
      }
    }
    setSelected((s) => {
      if (s.includes(c.id)) return s.filter((x) => x !== c.id);
      if (lim === 1) return [c.id];
      if (s.length >= lim) return s;
      return [...s, c.id];
    });
    if (lim === 1) setZeroOn(false);
  }

  const powersOff = state.settings.off ?? [];
  const zeroCard = powersOff.includes('0') ? undefined : me.hand.find((c) => c.rank === '0' && !selected.includes(c.id));
  const selCard = selected.length === 1 ? me.hand.find((c) => c.id === selected[0]) : undefined;

  const targetable = (t: Target): boolean => {
    if (!myTurnPend || !tut.targetAllowed(t.playerId, t.slot)) return false;
    const p = myTurnPend;
    const pl = state.players[t.playerId];
    if (!pl.row[t.slot]) return false;
    switch (p.kind) {
      case 'attack': return !!selCard && t.playerId !== viewer;
      case 'war': return !!selCard && t.playerId === p.defenderId && p.slots.includes(t.slot);
      case 'kingSwing': return t.playerId === battle!.defenderId && p.slots.includes(t.slot);
      case 'redirect': return p.options.some((o) => o.targetId === t.playerId && o.slot === t.slot);
      default: return false;
    }
  };

  const clickTarget = (t: Target) => {
    if (!targetable(t) || !myTurnPend) return;
    const p = myTurnPend;
    const zeroId = zeroOn && zeroCard ? zeroCard.id : undefined;
    if (p.kind === 'attack') dispatch({ type: 'attack', playerId: viewer, cardId: selCard!.id, zeroId, targetId: t.playerId, slot: t.slot });
    else if (p.kind === 'war') dispatch({ type: 'warPlay', playerId: viewer, cardId: selCard!.id, zeroId, slot: t.slot });
    else if (p.kind === 'kingSwing') dispatch({ type: 'kingSwing', playerId: viewer, slot: t.slot });
    else if (p.kind === 'redirect') dispatch({ type: 'redirect', playerId: viewer, targetId: t.playerId, slot: t.slot });
  };

  const isRevealed = (pid: number, slot: number) => !!battle && battle.defenderId === pid && battle.revealed.includes(slot) && state.phase === 'war';

  const defenders = (['9', '10', 'JESTER', '6', 'J'] as Rank[]).filter((r) => !powersOff.includes(r)).map((r) => (r === 'JESTER' ? 'Jester' : r)).join(', ');
  const goal = meta.mode === 'daily' && meta.goal ? goalById(meta.goal) : null;
  const prompt = renderPrompt();

  function renderPrompt() {
    if (state.phase === 'over') return null;
    if (!myTurnPend) {
      const p = 'playerId' in pend ? state.players[(pend as { playerId: number }).playerId] : null;
      return <span className="muted">{p ? youText(`${p.name} is ${verb(pend.kind)}…`) : ''}</span>;
    }
    const p = myTurnPend;
    const autoBtn = tut.active ? null : (
      <button className="btn ghost" onClick={() => { const a = decide(state, p); if (a) dispatch(a); }}>
        Auto
      </button>
    );
    switch (p.kind) {
      case 'setupPlace':
        return (
          <>
            <span>Choose <b>5 cards</b> to place <b>face down</b> as your defense ({selected.length}/5).{tut.active || !defenders ? '' : ` Good hidden cards: ${defenders}`}</span>
            <button className="btn primary" disabled={selected.length !== 5} onClick={() => dispatch({ type: 'setupPlace', playerId: viewer, cardIds: selected })}>Place face down</button>
            {autoBtn}
          </>
        );
      case 'attack':
      case 'war':
        return (
          <>
            <span>
              {p.kind === 'war' ? <b className="warn">WAR! </b> : null}
              {selCard ? (
                <>
                  <b>{cardName(selCard)}</b> — {powersOff.includes(selCard.rank) ? `Power off in this game: fights as a plain ${printedValue(selCard.rank)}.` : CARD_INFO[selCard.rank].short} {zeroOn && <b className="hero"> + Zero to Hero!</b>} Now click {p.kind === 'war' ? "one of the defender's highlighted cards" : "an opponent's face‑down card"}.
                </>
              ) : (
                <>Select a card from your hand to {p.kind === 'war' ? 'continue the war' : 'attack with'} (keys 1–5).</>
              )}
            </span>
            {selCard && zeroCard && selCard.rank !== '0' && (
              <button className={`btn ${zeroOn ? 'primary' : ''}`} onClick={() => setZeroOn((z) => !z)}>
                {zeroOn ? '✓ ' : ''}Zero to Hero combo
              </button>
            )}
            {autoBtn}
          </>
        );
      case 'kingSwing':
        return <span><b>Big Swing!</b> Click the card to the left or right of your first target.</span>;
      case 'redirect':
        return <span><b>Flip!</b> Your 6 redirects the attack — click a highlighted card to become the new target.</span>;
      case 'redirectReplace':
        return (
          <>
            <span>You drew a free card. Swap your 6 for a hand card (select one), or keep it.</span>
            <button className="btn primary" disabled={selected.length !== 1} onClick={() => dispatch({ type: 'redirectReplace', playerId: viewer, cardId: selected[0] })}>Swap into row</button>
            <button className="btn" onClick={() => dispatch({ type: 'redirectReplace', playerId: viewer, cardId: null })}>Keep the 6</button>
          </>
        );
      case 'place':
        return (
          <>
            <span>Refill: choose <b>{p.count}</b> card{p.count > 1 ? 's' : ''} to place face down ({selected.length}/{p.count}).</span>
            <button className="btn primary" disabled={selected.length !== p.count} onClick={() => dispatch({ type: 'place', playerId: viewer, cardIds: selected })}>Place</button>
            {autoBtn}
          </>
        );
      case 'discardDown':
        return (
          <>
            <span>Hand limit: discard <b>{p.count}</b> card{p.count > 1 ? 's' : ''} ({selected.length}/{p.count}).</span>
            <button className="btn primary" disabled={selected.length !== p.count} onClick={() => dispatch({ type: 'discardDown', playerId: viewer, cardIds: selected })}>Discard</button>
            {autoBtn}
          </>
        );
      default:
        return null;
    }
  }

  const coachOn = tut.active && !!tut.bubble && !tut.bubble.next;
  const coachClass = (id: string) => (!coachOn || selected.includes(id) ? '' : tut.cardAllowed(id) ? 'coach-glow' : 'coach-dim');

  const opponents = state.players.filter((p) => p.id !== viewer);
  const ownRowTargetable = myTurnPend?.kind === 'redirect';
  const showMyHand = handoff === null && !(hotSeat && dealing);
  const target = state.settings.target === 'deck' ? 'until cards are gone' : `first to ${state.settings.target}`;

  return (
    <div className={`game ${goal ? 'with-goal' : ''} ${opponents.length > 5 ? 'many' : ''} ${opponents.length > 8 ? 'crowd' : ''} ${arena && arenaDocked ? 'arena-on' : ''}`} ref={rootRef}>
      <header className="topbar">
        <button className="icon-btn" onClick={() => setMenuOpen(true)} title="Menu (Esc)">☰</button>
        <div className="scoreboard">
          {state.players.map((p) => (
            <div key={p.id} className={`score-chip ${p.id === state.current ? 'current' : ''} ${p.isHuman ? 'human' : ''} ${state.winners.includes(p.id) ? 'winner' : ''}`} data-score-pid={p.id}>
              <span className="nm">{p.name}</span>
              <span className="sc">{p.score}</span>
            </div>
          ))}
        </div>
        <div className="target-info">Turn {state.turn} · {target}</div>
        <button className="log-toggle" onClick={() => setLogOpen((o) => !o)} aria-expanded={logOpen}>{logOpen ? 'Log ▴' : 'Log ▾'}</button>
      </header>

      {goal && (
        <div className={`goal-bar ${goalMet(goal, meta.tally, state) ? 'done' : ''}`}>
          {goalMet(goal, meta.tally, state) ? <b>★ Daily goal complete!</b> : <><b>Today's goal:</b> {goal.text}{goal.need > 1 && ` (${Math.min(goal.have(meta.tally, state), goal.need)}/${goal.need})`}</>}
        </div>
      )}
      <section className="opponents">
        {opponents.map((p) => (
          <Seat key={p.id} p={p} current={p.id === state.current} defending={battle?.defenderId === p.id}
            isTargetable={(slot) => targetable({ playerId: p.id, slot })}
            onSlot={(slot) => clickTarget({ playerId: p.id, slot })}
            revealed={(slot) => isRevealed(p.id, slot)}
            showHand={!dealing}
            remark={!arena && remark?.pid === p.id ? remark.text : null}
          />
        ))}
      </section>

      <section className="table-center">
        <div className={`pile deck ${dealing || riffle ? 'riffle' : ''}`} data-anchor="deck" title={`${state.draw.length} cards in the draw pile`}>
          {state.draw.length > 0 ? <CardView card={state.draw[0]} faceUp={false} size="md" cid="deck-top" /> : <div className="card card-md empty" />}
          <span className="pile-count">{state.draw.length}</span>
          {(dealing || riffle) && <><div className="riffle-a card card-md back"><div className="card-back-art" /></div><div className="riffle-b card card-md back"><div className="card-back-art" /></div></>}
        </div>
        <div className="battle-zone">
          {battle && battle.pot.length > 0 && state.phase !== 'attack' && (
            <div className="pot">
              <span className="pot-label">{battle.isWar ? 'WAR pot' : 'In battle'}</span>
              {battle.pot.filter((e) => e.from === 'hand').map((e) => <CardView key={e.card.id} card={e.card} faceUp size="sm" />)}
            </div>
          )}
          {!battle && state.phase === 'attack' && <div className="turn-banner">{state.players[state.current].name === 'You' ? 'Your' : `${state.players[state.current].name}'s`} turn</div>}
        </div>
        <div className="pile discard" title={`${state.discard.length} cards in the discard pile`}>
          {state.discard.length > 0 ? (
            <CardView card={state.discard[state.discard.length - 1]} faceUp size="md" className="askew" />
          ) : (
            <div className="card card-md empty" />
          )}
          <span className="pile-count">{state.discard.length}</span>
        </div>
      </section>

      <section className="me">
        <div className="me-head">
          <b>{me.name}</b> <span className="muted">· {me.score} pts{state.current === viewer ? ' · your turn' : ''}</span>
          {battle?.defenderId === viewer && <span className="defending-tag">DEFENDING</span>}
        </div>
        <div className="my-row">
          {me.row.map((c, i) => (
            <div key={i} className="slot" data-row-slot={`${viewer}:${i}`}>
              {c ? (
                <CardView card={c} faceUp={isRevealed(viewer, i)} peek={showMyHand && !isRevealed(viewer, i)} size="md"
                  targetable={ownRowTargetable && targetable({ playerId: viewer, slot: i })}
                  onClick={ownRowTargetable && targetable({ playerId: viewer, slot: i }) ? () => clickTarget({ playerId: viewer, slot: i }) : undefined} />
              ) : (
                <div className="card card-md empty" />
              )}
            </div>
          ))}
        </div>
        <div className="prompt-bar">{prompt}</div>
        <div className="my-hand" data-noflip-off style={{ ['--n' as string]: Math.max(1, me.hand.length) }}>
          {(dealing ? [] : me.hand).map((c, i) => (
            <CardView key={c.id} card={c} faceUp={showMyHand} size="lg" selected={selected.includes(c.id) || (zeroOn && zeroCard?.id === c.id)}
              onClick={showMyHand && selectLimit(myTurnPend) ? () => toggleCard(c) : undefined}
              style={fanStyle(i, me.hand.length)} className={`in-hand ${coachClass(c.id)}`} />
          ))}
        </div>
      </section>

      <aside className={`log ${logOpen ? 'open' : ''}`}>
        {logOpen && <ul>{state.log.slice(-14).map((l, i) => <li key={i}>{l}</li>)}</ul>}
      </aside>

      {remote?.status === 'lost' && <div className="lost-line" role="status">Connection lost. Trying again…</div>}
      {toast && <div className="toast">{toast}</div>}
      {unlocks[0] && !arena && (
        <div className="unlock panel" role="status" onClick={() => setUnlocks((q) => q.slice(1))}>
          <span className="unlock-icon">{unlocks[0].icon}</span>
          <div><b>Achievement: {unlocks[0].name}</b><p>{unlocks[0].text}{unlocks[0].back && '. New card back unlocked!'}</p></div>
        </div>
      )}

      {arena && <BattleArena key={arena.key} script={arena.script} resume={arena.resume} onDocked={setArenaDocked} names={state.players.map((p) => p.name)} speed={speed || (state.phase === 'over' ? 1 : 0.05)} onDone={arenaDone} initialWar={arena.war} />}

      {!arena && pend.kind === 'slap' && (
        <SlapGame setup={pend.setup} players={state.players} speed={speed} paused={!remote && (paused || menuOpen || handoff !== null)} online={remote && { me: viewer, report: (report) => remote.send({ t: 'slap', report }) }} onResult={(winnerId, falseSlap) => dispatch({ type: 'slapResult', winnerId, falseSlap })} />
      )}

      {handoff !== null && !dealing && (
        <div className="overlay handoff">
          <div className="panel">
            <h2>Pass the device to {state.players[handoff].name}</h2>
            <p>Everyone else, look away! Hands stay hidden until {state.players[handoff].name} is ready.</p>
            <button className="btn primary big" onClick={() => { sfx('click'); setViewer(handoff); setHandoff(null); setVersion((v) => v + 1); }}>I'm {state.players[handoff].name} — show my cards</button>
          </div>
        </div>
      )}

      {menuOpen && (
        <div className="overlay" onClick={() => setMenuOpen(false)}>
          <div className="panel menu-panel" onClick={(e) => e.stopPropagation()}>
            <h2>Paused</h2>
            <button className="btn primary big" onClick={() => setMenuOpen(false)}>Resume</button>
            <button className="btn big" onClick={() => { setMenuOpen(false); onOpenSettings(); }}>Settings</button>
            <button className="btn big" onClick={() => { setMenuOpen(false); onOpenLearn(); }}>Rules & cards</button>
            <button className="btn big" onClick={onExit}>{tutorial ? 'Quit the tutorial' : remote ? 'Leave the table' : 'Save & quit to menu'}</button>
          </div>
        </div>
      )}

      {state.phase === 'over' && !arena && (
        <GameOver host={remote?.room?.you === remote?.room?.host} state={state} meta={meta} progress={progress} onReplay={!tutorial && meta.best.length ? watchBest : undefined}
          onChoose={(c) => { if (!tutorial && !remote) clearSave(meta.mode); if (c === 'menu' || !onOver) onExit(); else onOver(c, meta); }} />
      )}

      {tut.bubble && !menuOpen && (
        <CoachBubble text={tut.bubble.text} onNext={tut.bubble.next ? tut.next : undefined} voice={prefs.coachVoice && !prefs.muted}
          onVoice={() => { if (prefs.muted) return showToast('Sound is off. Turn it on in Settings.'); onPrefs((p) => ({ ...p, coachVoice: !p.coachVoice })); }}
          onSkip={() => { stopSpeaking(); onTutorialChoice?.('menu'); }} />
      )}
      {tut.finished && (
        <TutorialFinish onChoose={(c) => (c === 'keep' ? tut.keepPlaying() : onTutorialChoice?.(c))} />
      )}
      {!tutorial && tips.length > 0 && !arena && pend.kind !== 'slap' && handoff === null && !menuOpen && (
        <JesterTip rank={tips[0]} onClose={() => setTips((q) => q.slice(1))} />
      )}
    </div>
  );
}

/** One-line battle result for Instant mode (no arena). */
function battleSummary(events: GameEvent[], players: Player[]): string | null {
  const parts: string[] = [];
  for (const e of events) {
    if (e.type === 'clash') {
      const r = e.result;
      parts.push(`${players[e.attackerId].name} ${cardName(r.attacker.card)} vs ${players[e.defenderId].name} ${cardName(r.defender.card)}`);
    } else if (e.type === 'war') parts.push(`WAR ×${e.depth}`);
    else if (e.type === 'outcome' && e.outcome !== 'tie') parts.push(e.fullDefense ? 'full defense' : { win: e.war ? 'war won' : 'attack wins', lose: e.war ? 'war lost' : 'defense holds', void: 'Nine Lives', tie: '' }[e.outcome]);
    else if (e.type === 'score') parts.push(`+${e.points} ${players[e.playerId].name}`);
    else if (e.type === 'slap') parts.push(`${players[e.winnerId].name} wins the slap`);
    else if (e.type === 'queenSwitch') parts.push('Switch!');
    else if (e.type === 'redirect') parts.push(`Flip → ${players[e.toId].name}`);
  }
  return parts.length ? parts.join(' · ') : null;
}

function verb(kind: Pending['kind']): string {
  return { setupPlace: 'placing face-down cards', attack: 'choosing an attack', redirect: 'choosing a redirect', redirectReplace: 'deciding on their 6', slap: 'slapping', kingSwing: 'swinging', war: 'fighting a war', place: 'placing cards', discardDown: 'discarding', over: '' }[kind];
}

function Seat({ p, current, defending, isTargetable, onSlot, revealed, showHand, remark }: {
  p: Player; current: boolean; defending: boolean; isTargetable: (slot: number) => boolean; onSlot: (slot: number) => void; revealed: (slot: number) => boolean; showHand: boolean; remark: string | null;
}) {
  return (
    <div className={`seat ${current ? 'current' : ''} ${defending ? 'defending' : ''}`} data-seat-pid={p.id}>
      <div className="seat-head">
        <span className="seat-name" title={p.style && STYLE_NAME[p.style]}>{p.name}{p.isHuman ? ' 👤' : ''}</span>
        <span className="seat-score">{p.score}</span>
      </div>
      {remark && <div className="remark" role="status">{remark}</div>}
      <div className="seat-hand">
        {showHand && p.hand.map((c) => <CardView key={c.id} card={c} faceUp={false} size="xs" />)}
      </div>
      <div className="seat-row">
        {p.row.map((c, i) => (
          <div key={i} className="slot" data-row-slot={`${p.id}:${i}`}>
            {c ? (
              <CardView card={c} faceUp={revealed(i)} size="sm" targetable={isTargetable(i)} onClick={isTargetable(i) ? () => onSlot(i) : undefined} />
            ) : (
              <div className="card card-sm empty" />
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

/** A gentle fan: the same overall curve whether the hand holds 3 cards or 12. */
function fanStyle(i: number, n: number): Record<string, string> {
  const mid = (n - 1) / 2;
  const t = mid > 0 ? (i - mid) / mid : 0;
  const spread = Math.min(12, 3 * mid);
  const drop = Math.min(14, 2 * mid * mid);
  return { '--rot': `${(t * spread).toFixed(2)}deg`, '--drop': `${(t * t * drop).toFixed(1)}px` };
}
