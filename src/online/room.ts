// One online table. Pure logic: the server feeds it messages and the clock, and sends what it returns.
// `data` is plain JSON, so the server can store it and carry on after a restart.
import { decide } from '../engine/ai';
import { ALL_RANKS } from '../engine/cards';
import { apply, createGame, DEFAULT_SETTINGS, pending, RuleError } from '../engine/game';
import type { Action, GameEvent, GameState } from '../engine/types';
import { CAST } from '../progress/cast';
import { DEFAULT_OPTIONS, MAX_SEATS, type RoomOptions, type SlapReport, type ToClient, type ToServer } from './protocol';
import { viewEvents, viewState } from './view';

interface Seat {
  /** Secret of the device in this seat; lets it come back after losing its connection. */
  token: string;
  name: string;
  online: boolean;
  /** When the connection was lost. */
  since: number;
  /** Left for good: a computer plays on. */
  left: boolean;
}

export interface RoomData {
  code: string;
  seats: Seat[];
  host: number;
  options: RoomOptions;
  game: GameState | null;
  /** Which game at this table this is. */
  games: number;
  /** Moves so far. */
  n: number;
  /** When a computer moves for the player we are waiting for. */
  deadline: number;
  slaps: Record<number, SlapReport>;
  touched: number;
}

export interface Out {
  /** Seat to send to. Look up its device when sending: seats can move when a new game starts. */
  to: number;
  msg: ToClient;
}

/** A person has this long to move, after the battles on their screen have had time to play. */
const THINK_MS = 90_000;
const BATTLE_MS = 9_000;
/** How long a lost connection may take to come back before a computer moves instead. */
const AWAY_MS = 20_000;
const GONE_MS = 120_000;
export const ROOM_LIFE_MS = 6 * 3600_000;
const REACT = { easy: 1500, normal: 1100, hard: 800 };

const int = (v: unknown) => (Number.isInteger(v) ? (v as number) : -1);
const str = (v: unknown) => (typeof v === 'string' ? v.slice(0, 24) : '');
const ids = (v: unknown) => (Array.isArray(v) ? v.slice(0, 12).map(str) : []);

/** Rebuilds an action from untrusted input, for the seat it came from. */
function cleanAction(a: Record<string, unknown>, playerId: number): Action | null {
  const zeroId = a.zeroId ? str(a.zeroId) : undefined;
  switch (a.type) {
    case 'setupPlace': case 'place': case 'discardDown': return { type: a.type, playerId, cardIds: ids(a.cardIds) };
    case 'attack': return { type: 'attack', playerId, cardId: str(a.cardId), zeroId, targetId: int(a.targetId), slot: int(a.slot) };
    case 'warPlay': return { type: 'warPlay', playerId, cardId: str(a.cardId), zeroId, slot: int(a.slot) };
    case 'redirect': return { type: 'redirect', playerId, targetId: int(a.targetId), slot: int(a.slot) };
    case 'kingSwing': return { type: 'kingSwing', playerId, slot: int(a.slot) };
    case 'redirectReplace': return { type: 'redirectReplace', playerId, cardId: a.cardId ? str(a.cardId) : null };
    default: return null; // the server alone decides slaps
  }
}

function cleanOptions(o: Partial<RoomOptions> | undefined, people: number): RoomOptions {
  const pick = <T,>(v: unknown, from: readonly T[], fallback: T) => (from.includes(v as T) ? (v as T) : fallback);
  return {
    bots: Math.max(0, Math.min(MAX_SEATS - people, int(o?.bots))),
    difficulty: pick(o?.difficulty, ['easy', 'normal', 'hard'] as const, 'normal'),
    target: pick(o?.target, [50, 100, 200, 300, 'deck'] as const, 100),
    countMode: pick(o?.countMode, ['opponent', 'all'] as const, 'opponent'),
    off: Array.isArray(o?.off) ? ALL_RANKS.filter((r) => o.off!.includes(r)) : [],
  };
}

/** Names are shown to the others: no control characters, no copies, never "You". */
function cleanName(raw: unknown, taken: string[]): string {
  const base = (typeof raw === 'string' ? raw : '').replace(/[\p{C}<>]/gu, '').replace(/\s+/g, ' ').trim().slice(0, 14) || 'Player';
  const used = new Set([...taken, 'You'].map((x) => x.toLowerCase()));
  let name = base;
  for (let i = 2; used.has(name.toLowerCase()); i++) name = `${base} ${i}`;
  return name;
}

export class Room {
  data: RoomData;
  private random: () => number;

  constructor(code: string, saved: RoomData | null, random: () => number = Math.random) {
    this.random = random;
    this.data = saved ?? { code, seats: [], host: 0, options: { ...DEFAULT_OPTIONS }, game: null, games: 0, n: 0, deadline: 0, slaps: {}, touched: 0 };
  }

  /** Seats a device, or gives it back its old seat. Returns the seat, or an explanation. */
  join(name: unknown, token: unknown, now: number): { seat: number; out: Out[] } | { error: string } {
    const d = this.data;
    if (typeof token !== 'string' || token.length < 16 || token.length > 64) return { error: 'This device could not be recognised. Please reload the page.' };
    d.touched = now;
    let seat = d.seats.findIndex((s) => s.token === token);
    if (seat < 0) {
      if (this.playing()) return { error: 'This game has already started. Ask for a new table.' };
      if (d.seats.length >= MAX_SEATS) return { error: `This table is full (${MAX_SEATS} players).` };
      d.seats.push({ token, name: cleanName(name, d.seats.map((s) => s.name)), online: true, since: now, left: false });
      seat = d.seats.length - 1;
      d.options = cleanOptions(d.options, d.seats.length);
    } else Object.assign(d.seats[seat], { online: true, since: now, left: false });
    const out = this.roomNews();
    if (d.game && d.game.players[seat]?.name === d.seats[seat].name) {
      out.push(this.gameNews(seat, [], true));
      if (this.waitingFor().includes(seat)) d.deadline = Math.max(d.deadline, now + THINK_MS);
    }
    return { seat, out };
  }

  dropped(seat: number, now: number): Out[] {
    const s = this.data.seats[seat];
    if (!s) return [];
    Object.assign(s, { online: false, since: now });
    if (seat === this.data.host) this.newHost();
    return this.roomNews();
  }

  message(seat: number, m: ToServer, now: number): Out[] {
    const d = this.data;
    const say = (text: string): Out[] => [{ to: seat, msg: { t: 'error', text } }];
    if (!d.seats[seat] || !m || typeof m !== 'object') return [];
    d.touched = now;
    switch (m.t) {
      case 'options':
        if (seat !== d.host || this.playing()) return [];
        d.options = cleanOptions(m.options, d.seats.length);
        return this.roomNews();
      case 'start':
        if (seat !== d.host || this.playing()) return [];
        return this.start(now, say);
      case 'leave':
        return this.leave(seat, now);
      case 'slap': {
        if (d.game?.phase !== 'slap' || !this.waitingFor().includes(seat)) return [];
        const r: Partial<SlapReport> = m.report ?? {};
        d.slaps[seat] = { early: !!r.early, at: Math.max(0, int(r.at)), ms: Math.max(80, Math.min(60_000, Number(r.ms) || 60_000)) };
        return this.run(now);
      }
      case 'act': {
        if (!d.game || !this.waitingFor().includes(seat) || d.game.phase === 'slap') return say('It is not your turn yet.');
        const action = cleanAction((m.action ?? {}) as unknown as Record<string, unknown>, seat);
        if (!action) return say('That move is not possible.');
        try {
          return [...this.apply(action, now), ...this.run(now)];
        } catch (e) {
          return say(e instanceof RuleError ? e.message : 'That move is not possible.');
        }
      }
      default:
        return [];
    }
  }

  /** Moves for anyone who is away or too slow. Call when `wake()` says so. */
  tick(now: number): Out[] {
    return this.run(now);
  }

  /** When something has to happen without a message, or null. */
  wake(): number | null {
    const d = this.data;
    if (!this.playing() || !d.seats.some((s) => s.online)) return null;
    const waits = this.waitingFor().map((i) => (d.seats[i].online ? d.deadline : Math.min(d.deadline, d.seats[i].since + AWAY_MS)));
    return waits.length ? Math.min(...waits) : null;
  }

  playing(): boolean {
    return !!this.data.game && this.data.game.phase !== 'over';
  }

  // ---------------------------------------------------------------- inside

  private start(now: number, say: (t: string) => Out[]): Out[] {
    const d = this.data;
    // people who left, or have been gone for a while, give up their seats (so seat numbers can change here)
    const host = d.seats[d.host]?.token;
    const stay = d.seats.filter((s) => !s.left && (s.online || now - s.since < GONE_MS));
    if (stay.length + d.options.bots < 2) return say('Invite a friend or add a computer player first.');
    d.seats = stay;
    d.host = Math.max(0, stay.findIndex((s) => s.token === host));
    d.options = cleanOptions(d.options, stay.length);
    const names = stay.map((s) => s.name.toLowerCase());
    const bots = CAST.filter((c) => !names.includes(c.name.toLowerCase())).slice(0, d.options.bots).map(({ name, style }) => ({ name, style }));
    const g = createGame({
      ...DEFAULT_SETTINGS, playerCount: stay.length + bots.length, humanCount: stay.length, humanNames: stay.map((s) => s.name), bots,
      difficulty: d.options.difficulty, target: d.options.target, countMode: d.options.countMode, off: d.options.off, seed: Math.floor(this.random() * 2 ** 32) >>> 0,
    });
    d.game = g.state;
    d.games++;
    d.n = 1;
    d.slaps = {};
    d.deadline = now + THINK_MS;
    return [...this.roomNews(), ...this.toAll(g.events), ...this.run(now)];
  }

  private leave(seat: number, now: number): Out[] {
    const d = this.data;
    if (!d.game) {
      const host = d.seats[d.host];
      d.seats.splice(seat, 1);
      d.host = Math.max(0, d.seats.indexOf(host));
      return this.roomNews();
    } else Object.assign(d.seats[seat], { left: true, online: false, since: now - AWAY_MS });
    if (seat === d.host) this.newHost();
    return [...this.roomNews(), ...this.run(now)];
  }

  private newHost() {
    const next = this.data.seats.findIndex((s) => s.online && !s.left);
    if (next >= 0) this.data.host = next;
  }

  /** People the game is waiting for right now. */
  private waitingFor(): number[] {
    const d = this.data;
    if (!d.game) return [];
    const p = pending(d.game);
    if (p.kind === 'over') return [];
    if (p.kind === 'slap') return [p.setup.attackerId, p.setup.defenderId].filter((i) => i < d.seats.length && !d.slaps[i]);
    return p.playerId < d.seats.length ? [p.playerId] : [];
  }

  private overdue(seat: number, now: number): boolean {
    const s = this.data.seats[seat];
    return now >= this.data.deadline || (!s.online && now >= s.since + AWAY_MS);
  }

  /** Plays on until a person who is here has to do something. */
  private run(now: number): Out[] {
    const d = this.data;
    const out: Out[] = [];
    if (!d.seats.some((s) => s.online)) return out; // an empty table waits
    for (let i = 0; i < 2000 && this.playing(); i++) {
      if (this.waitingFor().some((s) => !this.overdue(s, now))) break;
      const p = pending(d.game!);
      const action = p.kind === 'slap' ? this.judgeSlap() : decide(d.game!, p);
      if (!action) break;
      out.push(...this.apply(action, now));
    }
    return out;
  }

  private judgeSlap(): Action {
    const d = this.data;
    const b = d.game!.battle!;
    const reports = [b.attackerId, b.defenderId].map((id) => {
      const mine = d.slaps[id];
      if (mine) return { id, ...mine };
      const person = id < d.seats.length; // away or never slapped
      return { id, early: false, at: 0, ms: person ? 60_000 + this.random() : REACT[d.game!.players[id].difficulty] * (0.85 + this.random() * 0.4) };
    });
    const [a, z] = reports;
    const early = a.early && z.early ? (a.at <= z.at ? a : z) : a.early ? a : z.early ? z : null;
    if (early) return { type: 'slapResult', winnerId: early === a ? z.id : a.id, falseSlap: true };
    return { type: 'slapResult', winnerId: a.ms <= z.ms ? a.id : z.id };
  }

  private apply(action: Action, now: number): Out[] {
    const d = this.data;
    const r = apply(d.game!, action);
    d.game = r.state;
    d.n++;
    d.slaps = {};
    // everyone's screen first plays the battles still in its queue
    const busy = r.events.some((e) => e.type === 'clash' || e.type === 'reveal') ? BATTLE_MS : 0;
    const slap = r.state.phase === 'slap' ? 5_000 + 1_300 * (r.state.battle!.slap!.pairs.length) : 0;
    d.deadline = Math.max(d.deadline - THINK_MS, now) + busy + slap + THINK_MS;
    const out = this.toAll(r.events);
    return this.playing() ? out : [...out, ...this.roomNews()]; // the table is free for another game
  }

  private gameNews(seat: number, events: GameEvent[], sync: boolean): Out {
    return { to: seat, msg: { t: 'game', game: this.data.games, n: this.data.n, state: viewState(this.data.game!, seat), events: viewEvents(events, seat), sync } };
  }
  private toAll(events: GameEvent[]): Out[] {
    return this.data.seats.flatMap((s, i) => (s.online ? [this.gameNews(i, events, false)] : []));
  }
  private roomNews(): Out[] {
    const d = this.data;
    const seats = d.seats.map((s) => ({ name: s.name, online: s.online, bot: s.left }));
    return d.seats.flatMap((s, to) => (s.online ? [{ to, msg: { t: 'room' as const, code: d.code, seats, you: to, host: d.host, options: d.options, playing: this.playing() } }] : []));
  }
}
