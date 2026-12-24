import { describe, expect, it } from 'vitest';
import { decide } from '../engine/ai';
import { createGame, DEFAULT_SETTINGS, pending } from '../engine/game';
import type { GameEvent, GameState } from '../engine/types';
import { DEFAULT_OPTIONS, type ToClient } from './protocol';
import { Room, type Out, type RoomData } from './room';

const token = (i: number) => `device-token-000${i}`;
const seeded = (n: number) => () => ((n = Math.imul(n ^ (n >>> 15), 2246822519) + 0x9e3779b9) >>> 0) / 2 ** 32;

/** A table with devices that know only what the server sends them. */
class Table {
  room: Room;
  now = 1000;
  view: (GameState | null)[] = [];
  last: (Extract<ToClient, { t: 'room' }> | null)[] = [];
  errors: string[] = [];
  games = 0;
  restart: boolean;
  /** The real game after each move, to check every message against its own moment. */
  history = new Map<number, GameState>();
  open(room: Room) {
    const r = room as unknown as { toAll: (e: GameEvent[]) => Out[] };
    const send = r.toAll.bind(room);
    r.toAll = (e) => {
      this.history.set(room.data.n, room.data.game!);
      return send(e);
    };
    return room;
  }
  constructor(people: number, bots: number, seed: number, restart = false) {
    this.restart = restart;
    this.room = this.open(new Room('TEST2', null, seeded(seed)));
    for (let i = 0; i < people; i++) this.join(i);
    this.take(this.room.message(0, { t: 'options', options: { ...DEFAULT_OPTIONS, bots } }, this.now));
  }
  join(i: number) {
    const r = this.room.join(`Person ${i}`, token(i), this.now);
    if ('error' in r) throw new Error(r.error);
    this.take(r.out);
    return r.seat;
  }
  take(out: Out[]) {
    for (const { to, msg } of out) {
      if (msg.t === 'room') this.last[to] = msg;
      else if (msg.t === 'error') this.errors.push(msg.text);
      else {
        checkSecret(msg.state, msg.events, to, this.history.get(msg.n)!);
        this.view[to] = msg.state;
        this.games++;
      }
    }
  }
  /** Every device acts whenever its own view says it is its turn. */
  play(skip: number[] = [], max = 5000) {
    const people = this.room.data.seats.length;
    for (let i = 0; i < max && this.room.playing(); i++) {
      this.now += 700;
      if (this.restart) this.room = this.open(new Room('TEST2', JSON.parse(JSON.stringify(this.room.data)) as RoomData, seeded(i)));
      let moved = false;
      for (let seat = 0; seat < people && !moved; seat++) {
        const v = this.view[seat];
        if (skip.includes(seat) || !v || v.phase === 'over') continue;
        const p = pending(v);
        if (p.kind === 'slap' && [p.setup.attackerId, p.setup.defenderId].includes(seat) && !this.room.data.slaps[seat]) {
          this.take(this.room.message(seat, { t: 'slap', report: { early: false, at: 0, ms: 400 + seat } }, this.now));
          moved = true;
        } else if (p.kind !== 'slap' && p.kind !== 'over' && p.playerId === seat) {
          this.take(this.room.message(seat, { t: 'act', action: decide(v, p)! }, this.now));
          moved = true;
        }
      }
      if (!moved) {
        const w = this.room.wake();
        if (w === null) return;
        this.now = Math.max(this.now, w);
        this.take(this.room.tick(this.now));
      }
    }
  }
}

/** No message may name a card its receiver hasn't seen. */
function checkSecret(v: GameState, events: GameEvent[], seat: number, real: GameState) {
  const named = (x: unknown) => new Set(JSON.stringify(x).match(/"\d+-(?:JESTER-\d|00-\d|\w+)"/g)?.map((s) => s.slice(1, -1)));
  const open = named([real.players[seat].hand, real.players[seat].row, real.discard.at(-1) ?? null, real.battle?.pot ?? [], real.battle?.attackCard ?? null, real.battle?.zeroCard ?? null, real.battle?.slap ?? null]);
  const b = real.battle;
  const row = b ? real.players[b.defenderId].row : [];
  for (const i of b && !['place', 'discardDown'].includes(real.phase) ? [...b.revealed, ...(['redirect', 'slap'].includes(real.phase) ? [b.slot] : [])] : []) if (row[i]) open.add(row[i]!.id);
  const leak = [...named(v)].filter((id) => !open.has(id));
  if (leak.length) throw new Error(`state for seat ${seat} names ${leak.join()} in ${real.phase}`);
  for (const e of events) {
    if (['attack', 'reveal', 'clash', 'slapStart'].includes(e.type)) continue; // happen in the open
    const mine = 'playerId' in e && e.playerId === seat;
    if (!mine && named(e).size) throw new Error(`event ${e.type} for seat ${seat} names a card`);
  }
  if (v.rng !== 0 || v.settings.seed !== 0 || v.settings.preset) throw new Error('dice seed sent');
  if (v.players.some((p) => p.isHuman !== (p.id === seat))) throw new Error('wrong seat');
}

describe('online table', () => {
  it('plays whole games between devices that only know their own view, without leaking a card', () => {
    for (let i = 0; i < 40; i++) {
      const people = 2 + (i % 4);
      const t = new Table(people, i % 3, i * 17 + 3, i % 5 === 0);
      t.take(t.room.message(0, { t: 'start' }, t.now));
      t.play();
      expect(t.errors, `game ${i}`).toEqual([]);
      expect(t.room.data.game!.phase).toBe('over');
      expect(t.last.every((r) => r!.playing === false)).toBe(true);
      expect(t.view.map((v) => v!.players.map((p) => p.score))).toEqual(Array(people).fill(t.room.data.game!.players.map((p) => p.score)));
      expect(t.games).toBeGreaterThan(20);
    }
  }, 60000);

  it('lets a computer play for someone who is away and gives the seat back', () => {
    const t = new Table(3, 0, 5);
    t.take(t.room.message(0, { t: 'start' }, t.now));
    t.take(t.room.dropped(1, t.now));
    expect(t.last[0]!.seats[1].online).toBe(false);
    t.play([1], 30);
    expect(t.room.data.game!.players[1].ready).toBe(true);
    const n = t.room.data.n;
    expect(t.join(1)).toBe(1);
    expect(t.view[1]!.players[1].hand).toEqual(t.room.data.game!.players[1].hand);
    expect(t.room.data.n).toBe(n);
    t.play();
    expect(t.room.data.game!.phase).toBe('over');
  });

  it('moves for a person who is too slow, and pauses when nobody is there', () => {
    const t = new Table(2, 0, 9);
    t.take(t.room.message(0, { t: 'start' }, t.now));
    const w = t.room.wake()!;
    expect(w - t.now).toBeGreaterThan(80_000);
    t.take(t.room.tick(w - 1));
    expect(t.room.data.game!.players[0].ready).toBe(false);
    t.take(t.room.tick(w));
    expect(t.room.data.game!.players[0].ready).toBe(true);
    t.room.dropped(0, w);
    t.room.dropped(1, w);
    expect(t.room.wake()).toBe(null);
    const n = t.room.data.n;
    t.room.tick(w + 1e7);
    expect(t.room.data.n).toBe(n);
  });

  it('refuses moves out of turn, for others, forged slaps and nonsense', () => {
    const t = new Table(2, 1, 4);
    t.take(t.room.message(0, { t: 'start' }, t.now));
    const before = JSON.stringify(t.room.data.game);
    const g = t.room.data.game!;
    const send = (seat: number, m: unknown) => t.take(t.room.message(seat, m as never, t.now));
    send(1, { t: 'act', action: { type: 'setupPlace', playerId: 0, cardIds: g.players[0].hand.slice(0, 5).map((c) => c.id) } });
    send(0, { t: 'act', action: { type: 'slapResult', winnerId: 0 } });
    send(0, { t: 'act', action: { type: 'setupPlace', cardIds: g.players[1].hand.slice(0, 5).map((c) => c.id) } });
    for (const junk of [null, 5, 'x', {}, { t: 'act' }, { t: 'act', action: 7 }, { t: 'act', action: { type: 'setupPlace', cardIds: 'abcde' } }, { t: 'slap' }, { t: 'start' }, { t: 'options' }]) send(0, junk);
    expect(JSON.stringify(t.room.data.game)).toBe(before);
    expect(t.errors.length).toBeGreaterThan(4);
  });

  it('judges slaps by each device’s own reaction time', () => {
    const judge = (a: object, b: object) => {
      const t = new Table(2, 0, 6);
      t.take(t.room.message(0, { t: 'start' }, t.now));
      const g = createGame({ ...DEFAULT_SETTINGS, playerCount: 2, humanCount: 2, seed: 8 }).state;
      g.players.forEach((p) => { p.row = p.hand.splice(0, 5); p.ready = true; });
      g.players[0].hand[0] = { id: '9-JC', rank: 'J', suit: 'C' };
      g.players[1].row[0] = { id: '9-KC', rank: 'K', suit: 'C' };
      g.phase = 'attack';
      t.room.data.game = g;
      t.room.message(0, { t: 'act', action: { type: 'attack', playerId: 0, cardId: '9-JC', targetId: 1, slot: 0 } }, t.now);
      expect(t.room.data.game.phase).toBe('slap');
      t.room.message(0, { t: 'slap', report: { early: false, at: 3, ms: 500, ...a } }, t.now);
      expect(t.room.data.game.phase).toBe('slap');
      const out = t.room.message(1, { t: 'slap', report: { early: false, at: 3, ms: 500, ...b } }, t.now);
      const news = out.map((o) => o.msg).find((m) => m.t === 'game') as Extract<ToClient, { t: 'game' }>;
      return news.events.find((e) => e.type === 'slap');
    };
    expect(judge({ ms: 300 }, { ms: 450 })).toMatchObject({ winnerId: 0, falseSlap: false });
    expect(judge({ ms: 600 }, { ms: 450 })).toMatchObject({ winnerId: 1, falseSlap: false });
    expect(judge({ early: true, at: 1 }, { ms: 900 })).toMatchObject({ winnerId: 1, falseSlap: true });
    expect(judge({ early: true, at: 2 }, { early: true, at: 1 })).toMatchObject({ winnerId: 0, falseSlap: true });
  });

  it('handles the lobby: names, limits, the host leaving, and another game', () => {
    const t = new Table(1, 0, 3);
    t.take(t.room.message(0, { t: 'start' }, t.now));
    expect(t.errors[0]).toMatch(/Invite a friend/);
    expect(t.room.join('<b>You</b>', token(1), 5)).toMatchObject({ seat: 1 });
    expect(t.room.join('person 0', token(2), 5)).toMatchObject({ seat: 2 });
    expect(t.room.data.seats.map((s) => s.name)).toEqual(['Person 0', 'bYou/b', 'person 0 2']);
    expect(t.room.join('x', 'short', 5)).toHaveProperty('error');
    t.room.message(1, { t: 'options', options: { ...DEFAULT_OPTIONS, bots: 3 } }, 5);
    expect(t.room.data.options.bots).toBe(0); // only the host may
    t.room.message(0, { t: 'leave' }, 5);
    expect([t.room.data.seats.length, t.room.data.host]).toEqual([2, 0]);
    for (let i = 3; i < 9; i++) t.room.join('p', token(i), 5);
    expect(t.room.join('late', token(9), 5)).toHaveProperty('error');
    t.view = [];
    t.take(t.room.message(0, { t: 'start' }, t.now));
    expect(t.room.join('late', token(9), 5)).toHaveProperty('error');
    t.take(t.room.message(2, { t: 'leave' }, t.now));
    t.play([2]);
    expect(t.room.data.game!.phase).toBe('over');
    t.take(t.room.message(0, { t: 'start' }, t.now));
    expect(t.room.data.seats).toHaveLength(7);
    expect(t.room.playing()).toBe(true);
  });
});
