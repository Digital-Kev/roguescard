// The tutorial coach: the Jester walks a new player through a set-up practice game.
// The engine plays every battle; the coach only says what to do, lights up the right card
// and lets through the one move the lesson expects (see src/tutorial/script.ts).
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { playVoice, preloadVoice, stopVoice } from '../audio/audio';
import { CARD_INFO, cardName } from '../engine/cards';
import type { Action, GameEvent, GameState, Pending, Rank } from '../engine/types';
import { ROOK, tutorialMove, YOU } from '../tutorial/script';
import { recordingOf, VOICE_URLS } from '../tutorial/voice';
import { JesterHolo } from './JesterHolo';

// ------------------------------------------------------------------ read aloud

const SAY_WORDS: [RegExp, string][] = [
  [/♥/g, ' hearts'], [/♠/g, ' spades'], [/♦/g, ' diamonds'], [/♣/g, ' clubs'], [/★/g, ''],
  [/\+(\d)/g, 'plus $1'], [/(\d) − (\d)/g, '$1 minus $2'], [/(\d) \+ (\d)/g, '$1 plus $2'], [/ = /g, ' equals '],
  [/\p{Extended_Pictographic}/gu, ''],
];

function sayable(text: string): string {
  return SAY_WORDS.reduce((t, [re, w]) => t.replace(re, w), text);
}

const synth = () => (typeof window !== 'undefined' && 'speechSynthesis' in window ? window.speechSynthesis : null);

/** iOS only lets a page speak after speech starts inside a tap: call this from the tap that opens the tutorial. */
export function primeSpeech() {
  const s = synth();
  if (!s) return;
  const u = new SpeechSynthesisUtterance(' ');
  u.volume = 0;
  s.speak(u);
}

let line = 0; // counts lines, so a late failure never talks over a newer one

/** Say a line in the Jester's recorded voice; the device's own voice steps in if there is no recording. */
export function speak(text: string) {
  stopSpeaking();
  const url = recordingOf(text);
  if (!url) return deviceSpeak(text);
  const mine = line;
  void playVoice(url).then((ok) => {
    if (!ok && mine === line) deviceSpeak(text);
  });
}

function deviceSpeak(text: string) {
  const s = synth();
  if (!s) return;
  s.cancel();
  const u = new SpeechSynthesisUtterance(sayable(text));
  u.rate = 0.95;
  u.pitch = 1.15;
  s.speak(u);
}

export function stopSpeaking() {
  line++;
  stopVoice();
  synth()?.cancel();
}

// ------------------------------------------------------------------ lesson steps

interface Info {
  /** Your last battle score. */
  points: number;
  /** The Jester's dice total. */
  jesterSum: number;
  /** Winner of the last slap. */
  slapWinner: number | null;
}

interface Ctx {
  s: GameState;
  p: Pending;
  /** The card the lesson wants is selected (so the next tap is the target). */
  picked: boolean;
  info: Info;
}

interface Step {
  /** next: an explanation with a Next button (the computer player waits). act: you make the move.
   *  watch: no bubble; the computer player moves. */
  kind: 'next' | 'act' | 'watch';
  /** The step waits, silently, until this is true. */
  gate?: (c: Ctx) => boolean;
  say?: (c: Ctx) => string;
  /** act / watch steps end when this is true. */
  done?: (c: Ctx) => boolean;
}

const myAttackTurn = ({ s, p }: Ctx) => p.kind === 'attack' && p.playerId === YOU && s.phase === 'attack';
const rookAttackTurn = ({ p }: Ctx) => p.kind === 'attack' && p.playerId === ROOK;
const hasCard = (s: GameState, rank: Rank) => s.players[YOU].hand.some((c) => c.rank === rank);

const STEPS: Step[] = [
  { kind: 'next', gate: ({ p }) => p.kind === 'setupPlace' && p.playerId === YOU,
    say: () => "Hi! I'm the Jester, and I'll show you how to play Rogue's Card. You win by beating other players' cards to score points!" },
  { kind: 'next', say: () => 'These are your 10 cards. Press and hold any card to see what it does. On a computer, just point at it.' },
  { kind: 'act', say: () => 'First, hide 5 cards face down. They guard you when Rook attacks. Tap the 5 glowing cards, then tap Place face down.',
    done: ({ s }) => s.players[YOU].ready },
  { kind: 'watch', done: myAttackTurn },
  { kind: 'next', say: () => "Rook hid 5 cards too. Nobody can see hidden cards, not even me!" },
  { kind: 'act', say: ({ picked }) => (picked ? "Now tap the glowing card in Rook's row to attack it!" : 'Your turn! Tap your Ace (A). An Ace is worth 14, which is very strong.'),
    done: rookAttackTurn },
  { kind: 'next', say: ({ info }) => `You won! Rook's hidden card was a Queen. A Queen is worth 12, so you scored ${info.points || 12} points!` },
  { kind: 'next', say: () => 'After each battle, players fill back up to 5 cards in their hand and 5 hidden cards. You drew a new card, and Rook hid a new one.' },
  { kind: 'next', say: () => "Now it's Rook's turn to attack you. Let's watch!" },
  { kind: 'watch', done: myAttackTurn },
  { kind: 'next', say: () => "Your King saved you! Rook's Ace is 14 and your King is 13, but your clubs beat Rook's hearts, so your King got +2. 13 + 2 = 15, and 15 wins!" },
  { kind: 'next', say: () => 'Suits beat each other in a circle: ♥ beats ♠, ♠ beats ♦, ♦ beats ♣, and ♣ beats ♥. The winning suit gets +2.' },
  { kind: 'act', say: ({ picked }) => (picked ? 'Now tap the glowing card in Rook\'s row.' : 'Your turn. Tap your other Ace.'),
    done: ({ p }) => p.kind === 'war' },
  { kind: 'act', gate: ({ p }) => p.kind === 'war',
    say: ({ picked }) => (picked ? 'Now tap the glowing card. The winner takes ALL the cards in the war!' : "It's a tie: Ace against Ace! A tie starts a WAR. Play one more card: tap your Queen."),
    done: rookAttackTurn },
  { kind: 'next', say: ({ info }) => `You won the war and took every card: 14 + 14 + 12 + 0 = ${info.points || 40} points!` },
  { kind: 'next', say: () => "Rook's turn again. Watch which card Rook picks." },
  { kind: 'watch', done: ({ s, p }) => (p.kind === 'place' && p.playerId === YOU) || myAttackTurn({ s, p } as Ctx) },
  { kind: 'act', gate: ({ p }) => p.kind === 'place' && p.playerId === YOU,
    say: () => 'Rook beat your 0, but a 0 is worth 0 points, so Rook scored nothing! Now hide a new card in your empty spot: tap the glowing card, then tap Place.',
    done: myAttackTurn },
  { kind: 'act', say: ({ picked }) => (picked ? 'Tap the glowing card. Good luck with the dice!' : 'Your turn! Try the Jester ★. The Jester rolls 5 dice and adds them up. Tap the Jester.'),
    done: rookAttackTurn },
  { kind: 'next', say: ({ info }) => (info.jesterSum > 13 ? `The dice added up to ${info.jesterSum}! That beat Rook's King, which is 13, so you scored ${info.points || 13} points.` : 'The Jester rolled the dice! Big rolls beat almost anything.') },
  { kind: 'next', say: () => "Now it's Rook's turn." },
  { kind: 'watch', done: myAttackTurn },
  { kind: 'act', say: ({ picked }) => (picked ? 'Tap the glowing card.' : 'This is a 10, the Crown Beam! A 10 always wins, but it only scores the difference between 10 and the other card. Tap your 10.'),
    done: rookAttackTurn },
  { kind: 'next', say: () => '10 beats 0, and 10 − 0 = 10 points. Against a King it would only score 3, because 13 − 10 = 3. Use your 10s on very high or very low cards!' },
  { kind: 'next', say: () => "Now it's Rook's turn." },
  { kind: 'watch', done: myAttackTurn },
  { kind: 'act', gate: ({ s }) => hasCard(s, 'J'),
    say: ({ picked }) => (picked ? 'Tap the glowing card, then get ready to SLAP!' : 'Last one: the Jack starts the SLAP game! Cards flip over two at a time. When a J, a Jester ★ or an 8 shows up, tap SLAP as fast as you can, but not too early! Tap your Jack.'),
    done: rookAttackTurn },
  { kind: 'next', say: ({ info }) => (info.slapWinner === YOU ? 'You were the fastest! You won the slap, so you won the battle.' : 'Rook slapped first this time. Keep practising and you will be faster!') },
];

/** Every line the coach can say, given what happened in the battles (the test checks each has a recording). */
export function coachLines(info: Info): string[] {
  const at = { info } as Ctx;
  return [...new Set(STEPS.flatMap(({ say }) => (say ? [say({ ...at, picked: false }), say({ ...at, picked: true })] : [])))];
}

// ------------------------------------------------------------------ hook

export interface Tutorial {
  /** Lessons still running (false once the player keeps playing freely). */
  active: boolean;
  /** Changes whenever the coach moves on (the computer player's timer listens to it). */
  stepKey: string;
  /** All lessons done: show the "You're ready!" screen. */
  finished: boolean;
  bubble: { text: string; next: boolean } | null;
  next: () => void;
  keepPlaying: () => void;
  /** Card may be selected / glows. */
  cardAllowed: (id: string) => boolean;
  targetAllowed: (playerId: number, slot: number) => boolean;
  actionAllowed: (a: Action) => boolean;
  /** Move for the computer player: an action, 'wait' (hold still), or null (use the normal AI). */
  botMove: () => Action | 'wait' | null;
  onEvents: (ev: GameEvent[]) => void;
}

const sameSet = (a: string[], b: string[]) => a.length === b.length && a.every((x) => b.includes(x));

export function useTutorial(enabled: boolean, s: GameState, p: Pending, busy: boolean, selected: string[], voice: boolean): Tutorial {
  const [i, setI] = useState(0);
  const [free, setFree] = useState(false);
  const info = useRef<Info>({ points: 0, jesterSum: 0, slapWinner: null });
  const active = enabled && !free;
  const expected = useMemo(() => (active && 'playerId' in p && p.playerId === YOU ? tutorialMove(s, p) : null), [active, s, p]);
  const expectedCards: string[] = !expected ? [] : 'cardIds' in expected ? expected.cardIds : 'cardId' in expected && expected.cardId ? [expected.cardId] : [];
  const picked = expectedCards.length === 1 && selected.includes(expectedCards[0]);
  const ctx: Ctx = { s, p, picked, info: info.current };

  // Move past act / watch steps whose goal is reached. Worked out during render so the bubble,
  // the voice and the computer player never see a stale step for a frame.
  let cur = i;
  if (active && !busy) {
    while (cur < STEPS.length) {
      const st = STEPS[cur];
      if (st.kind === 'next' || !st.done?.({ ...ctx, picked: false })) break;
      cur++;
    }
  }
  useEffect(() => {
    if (cur !== i) setI(cur);
  }, [cur, i]);

  const step = STEPS[cur] as Step | undefined;
  // an instruction only shows while it is your move (not while Rook refills, for example)
  const shown = active && !busy && !!step && (!step.gate || step.gate(ctx)) && (step.kind !== 'act' || !!expected);

  useEffect(() => {
    if (active && voice) void preloadVoice(VOICE_URLS);
  }, [active, voice]);

  const text = shown && step?.say ? step.say(ctx) : null;
  useEffect(() => {
    if (!voice) stopSpeaking();
    else if (text) speak(text);
  }, [text, voice]);
  useEffect(() => () => stopSpeaking(), []);

  const acting = shown && step?.kind === 'act';
  const next = useCallback(() => setI(cur + 1), [cur]);

  return {
    active,
    stepKey: `${cur}-${free}-${shown}`,
    finished: active && cur >= STEPS.length && !busy,
    bubble: text ? { text, next: step!.kind === 'next' } : null,
    next,
    keepPlaying: () => {
      stopSpeaking();
      setFree(true);
    },
    cardAllowed: (id) => !active || (acting && expectedCards.includes(id)),
    targetAllowed: (pid, slot) => {
      if (!active) return true;
      if (!acting || !picked || !expected) return false;
      if (expected.type === 'attack') return expected.targetId === pid && expected.slot === slot;
      if (expected.type === 'warPlay') return pid === ROOK && expected.slot === slot;
      return false;
    },
    actionAllowed: (a) => {
      if (!active) return true;
      if (a.type === 'slapResult') return true;
      if (!acting || !expected || a.type !== expected.type) return false;
      if ((a.type === 'setupPlace' || a.type === 'place') && 'cardIds' in expected) return sameSet(a.cardIds, expected.cardIds);
      return JSON.stringify(a) === JSON.stringify(expected);
    },
    botMove: () => {
      if (!active) return null;
      if (cur >= STEPS.length || (shown && step?.kind === 'next')) return 'wait';
      return tutorialMove(s, p);
    },
    onEvents: (ev) => {
      for (const e of ev) {
        if (e.type === 'score' && e.playerId === YOU) info.current.points = e.points;
        if (e.type === 'clash' && e.result.attacker.card.rank === 'JESTER' && e.attackerId === YOU) info.current.jesterSum = e.result.attacker.value;
        if (e.type === 'slap') info.current.slapWinner = e.winnerId;
      }
    },
  };
}

// ------------------------------------------------------------------ views

export function CoachBubble({ text, onNext, voice, onVoice, onSkip }: { text: string; onNext?: () => void; voice: boolean; onVoice: () => void; onSkip: () => void }) {
  return (
    <div className="coach" role="status" aria-live="polite">
      <JesterHolo />
      <div className="coach-bubble panel">
        <p>{text}</p>
        <div className="coach-actions">
          <button className="btn ghost coach-voice" onClick={onVoice} aria-pressed={voice} title={voice ? 'Turn the voice off' : 'Read tips aloud'}>
            {voice ? '🔊' : '🔇'}
          </button>
          <button className="btn ghost" onClick={onSkip}>Skip tutorial</button>
          {onNext && <button className="btn primary" onClick={onNext}>Next ▸</button>}
        </div>
      </div>
    </div>
  );
}

export type FinishChoice = 'keep' | 'replay' | 'real' | 'menu';

export function TutorialFinish({ onChoose }: { onChoose: (c: FinishChoice) => void }) {
  return (
    <div className="overlay tutorial-finish">
      <div className="panel">
        <JesterHolo pose="win" big />
        <h1>You're ready!</h1>
        <p>You know how to hide cards, attack, win a war, roll the Jester, use a 10 and slap with a Jack. Hold any card in a game to learn what it does.</p>
        <div className="menu-buttons">
          <button className="btn primary big" onClick={() => onChoose('real')}>Start a real game</button>
          <button className="btn big" onClick={() => onChoose('keep')}>Keep playing this game</button>
          <button className="btn big" onClick={() => onChoose('replay')}>Replay the tutorial</button>
          <button className="btn big" onClick={() => onChoose('menu')}>Main menu</button>
        </div>
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ first-time tips in real games

/** The tutorial already showed these; every other special gets one Jester tip the first time it battles. */
const TAUGHT: Rank[] = ['JESTER', '10', 'J'];

/** Ranks in these events that the player has not had a tip for yet. A flip has no clash: its attacker is passed in. */
export function newTipRanks(events: GameEvent[], seen: string[], viewer: number, attackerId?: number, off: Rank[] = []): Rank[] {
  const out: Rank[] = [];
  for (const e of events) {
    if (e.type === 'redirect' && [e.fromId, e.toId, attackerId].includes(viewer) && !seen.includes('6') && !out.includes('6')) out.push('6');
    if (e.type !== 'clash' || (e.attackerId !== viewer && e.defenderId !== viewer)) continue;
    for (const c of [e.result.attacker.card, e.result.defender.card, e.result.zeroCard]) {
      // a 6 in a clash is a plain number; its tip waits until one flips
      if (c && c.rank !== '6' && !TAUGHT.includes(c.rank) && !seen.includes(c.rank) && !out.includes(c.rank)) out.push(c.rank);
    }
  }
  return out.filter((r) => !off.includes(r));
}

export function JesterTip({ rank, onClose }: { rank: Rank; onClose: () => void }) {
  const info = CARD_INFO[rank];
  const label = rank === '00' ? 'Double‑O' : cardName({ id: 't', rank, suit: null });
  return (
    <div className="coach coach-tip" role="status">
      <JesterHolo />
      <div className="coach-bubble panel">
        <p><b>Jester tip:</b> that {label} is <b>{info.move}</b>. {info.short}</p>
        <div className="coach-actions">
          <button className="btn primary" onClick={onClose}>Got it</button>
        </div>
      </div>
    </div>
  );
}
