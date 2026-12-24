// Jack slap minigame. Two stacks flip a pair at a time; slap on a J, Jester or 8.
import { useEffect, useRef, useState } from 'react';
import { youText } from '../engine/text';
import { sfx } from '../audio/audio';
import type { Card, Player, SlapSetup } from '../engine/types';
import type { SlapReport } from '../online/protocol';
import { CardView } from './CardView';

interface Props {
  setup: SlapSetup;
  players: Player[];
  speed: number;
  /** A menu is open: cards, reactions and slaps all wait. */
  paused?: boolean;
  /** Online: this device only reports its own slap (seat `me`); the server decides. */
  online?: { me: number; report: (r: SlapReport) => void };
  onResult: (winnerId: number, falseSlap: boolean) => void;
}

// Computer reaction once a trigger card shows (ms). Tuned so a person on a tablet can win.
const REACT = { easy: 1500, normal: 1100, hard: 800 };
/** Time before the first pair flips, so everyone is ready. */
const READY_MS = 1800;

export function SlapGame({ setup, players, speed, paused = false, online, onResult }: Props) {
  const a = players[setup.attackerId];
  const d = players[setup.defenderId];
  const [idx, setIdx] = useState(-1);
  const [winner, setWinner] = useState<{ id: number; falseSlap: boolean } | null>(null);
  const [hand, setHand] = useState<'a' | 'd' | null>(null);
  const triggerShown = idx >= setup.triggerIndex;
  const done = useRef(false);
  const startedAt = useRef(0);
  const twoHumans = a.isHuman && d.isHuman;
  const anyHuman = a.isHuman || d.isHuman;
  // humans need time to see each pair; AI-only slaps can be quick
  const flipMs = Math.max(anyHuman ? 900 : 150, (anyHuman ? 1200 : 320) * Math.max(speed, 0.4));

  const decide = (id: number, falseSlap: boolean) => {
    if (done.current) return;
    done.current = true;
    setWinner({ id, falseSlap });
    setHand(id === a.id ? 'a' : 'd');
    sfx('slap');
  };

  // show who won for a moment, then report it
  useEffect(() => {
    if (!winner || paused) return;
    const t = setTimeout(() => onResult(winner.id, winner.falseSlap), Math.max(900, 1400 * speed));
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [winner, paused]);

  const [sent, setSent] = useState(false);
  const send = (early: boolean, ms: number) => {
    done.current = true;
    setSent(true);
    online!.report({ early, at: idx, ms });
  };
  const slapBy = (pid: number) => {
    if (done.current || paused || idx < 0) return;
    if (online) {
      if (pid !== online.me) return;
      setHand(pid === a.id ? 'a' : 'd');
      sfx('slap');
      return send(!triggerShown, performance.now() - startedAt.current);
    }
    const other = pid === a.id ? d.id : a.id;
    if (!triggerShown) decide(other, true);
    else decide(pid, false);
  };

  // flip pairs
  useEffect(() => {
    if (winner || paused) return;
    if (idx >= setup.triggerIndex) return;
    const t = setTimeout(() => {
      setIdx((i) => i + 1);
      sfx('flip');
    }, idx < 0 ? (anyHuman ? READY_MS : 600) : flipMs);
    return () => clearTimeout(t);
  }, [idx, winner, paused, setup.triggerIndex, flipMs, anyHuman]);

  // AI reactions once trigger shows
  useEffect(() => {
    if (!triggerShown || winner || paused) return;
    startedAt.current = performance.now();
    if (online) {
      if (online.me !== a.id && online.me !== d.id) return;
      const t = window.setTimeout(() => !done.current && send(false, 60_000), 6000); // never slapped
      return () => clearTimeout(t);
    }
    const timers: number[] = [];
    for (const p of [a, d]) {
      if (p.isHuman) continue;
      const rt = REACT[p.difficulty] * (0.85 + Math.random() * 0.4);
      timers.push(window.setTimeout(() => slapBy(p.id), rt));
    }
    return () => timers.forEach(clearTimeout);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [triggerShown, winner, paused]);

  // keyboard
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.repeat || paused || !anyHuman) return;
      const k = e.key.toLowerCase();
      if (twoHumans) {
        if (k === 'a') slapBy(a.id);
        if (k === 'l') slapBy(d.id);
      } else if (k === ' ' || k === 'enter') {
        e.preventDefault();
        slapBy(a.isHuman ? a.id : d.id);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const pair = idx >= 0 ? setup.pairs[idx] : null;
  // light up the card to slap (both, when the last pair has no trigger)
  const glow = (c: Card) => triggerShown && !winner && (!setup.hasTrigger || c.rank === 'J' || c.rank === 'JESTER' || c.rank === '8');
  const zone = (p: Player, side: 'a' | 'd') => (
    <button
      className={`slap-zone z-${side} ${p.isHuman ? 'human' : 'ai'} ${hand === side ? 'slapped' : ''}`}
      disabled={!p.isHuman || !!winner || sent}
      onPointerDown={() => p.isHuman && slapBy(p.id)}
    >
      <div className="slap-name">{p.name}</div>
      <div className="slap-hint">{p.isHuman ? (twoHumans ? (side === 'a' ? 'Key A / tap here' : 'Key L / tap here') : 'SPACE / tap to SLAP') : online ? 'Watching closely…' : `CPU (${p.difficulty})`}</div>
    </button>
  );

  return (
    <div className="slap-overlay">
      <h2 className="slap-title">✋ JACK SLAP</h2>
      <p className="slap-rules">Slap the moment a <b>J</b>, <b>Jester</b> or <b>8</b> appears{setup.hasTrigger ? '' : ' (or the last card)'}. Slapping early forfeits!</p>
      <div className="slap-table">
        {zone(a, 'a')}
        <div className="slap-piles">
          <div className="slap-pile">
            {pair ? <CardView key={`a${idx}`} card={pair.a} faceUp size="lg" className={`slap-flip ${glow(pair.a) ? 'slap-trigger' : ''}`} /> : <CardView card={setup.pairs[0]?.a ?? null} faceUp={false} size="lg" />}
            <small>{youText(`${a.name}'s half`)}</small>
          </div>
          <div className="slap-pile">
            {pair ? <CardView key={`d${idx}`} card={pair.d} faceUp size="lg" className={`slap-flip ${glow(pair.d) ? 'slap-trigger' : ''}`} /> : <CardView card={setup.pairs[0]?.d ?? null} faceUp={false} size="lg" />}
            <small>{youText(`${d.name}'s half`)}</small>
          </div>
          {hand && <div className={`slap-hand from-${hand}`}>✋</div>}
        </div>
        {zone(d, 'd')}
      </div>
      <div className="slap-status">
        {winner ? (
          <b className="slap-win">{youText(`${players[winner.id].name} wins the slap`)}{winner.falseSlap ? ' — false slap by the other player!' : '!'}</b>
        ) : sent ? (
          <span>Comparing reaction times…</span>
        ) : triggerShown ? (
          <b className="slap-now">SLAP NOW!</b>
        ) : idx < 0 ? (
          <span className="slap-ready">Get ready…</span>
        ) : (
          <span>Card {Math.max(0, idx + 1)} of {setup.pairs.length}{setup.hasTrigger ? '' : ' (no trigger cards left — slap the last one)'}</span>
        )}
      </div>
    </div>
  );
}
