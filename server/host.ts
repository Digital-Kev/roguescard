// Connects sockets to a Room. Shared by the Cloudflare worker and the local test server.
import type { ToClient, ToServer } from '../src/online/protocol';
import { Room, type Out, type RoomData } from '../src/online/room';

export interface Conn {
  /** Set once the device has joined. */
  token: string | null;
  send(text: string): void;
  close(): void;
}

/** Bigger than any real message from a player. */
const MAX_TEXT = 4096;

export class Host {
  room: Room;
  private conns: () => Conn[];

  constructor(code: string, saved: RoomData | null, conns: () => Conn[]) {
    this.room = new Room(code, saved);
    this.conns = conns;
  }

  message(c: Conn, text: string, now: number) {
    let m: ToServer;
    try {
      if (text.length > MAX_TEXT) throw new Error('too long');
      m = JSON.parse(text) as ToServer;
    } catch {
      return;
    }
    if (m?.t === 'join') {
      if (c.token) return;
      const r = this.room.join(m.name, m.token, now);
      if ('error' in r) {
        this.write(c, { t: 'error', text: r.error });
        c.close();
        return;
      }
      // the same device in a second tab takes over from the first
      for (const other of this.conns()) if (other !== c && other.token === m.token) {
        other.token = null;
        this.write(other, { t: 'error', text: 'This table was opened in another tab.' });
        other.close();
      }
      c.token = m.token;
      this.deliver(r.out);
      return;
    }
    const seat = this.seatOf(c);
    if (seat < 0) return;
    const token = c.token;
    this.deliver(this.room.message(seat, m, now));
    if (m?.t === 'leave') for (const x of this.conns()) if (x.token === token) {
      x.token = null;
      x.close();
    }
  }

  closed(c: Conn, now: number) {
    const token = c.token;
    c.token = null;
    if (!token || this.conns().some((x) => x !== c && x.token === token)) return;
    const seat = this.room.data.seats.findIndex((s) => s.token === token);
    if (seat >= 0) this.deliver(this.room.dropped(seat, now));
  }

  tick(now: number) {
    this.deliver(this.room.tick(now));
  }

  private seatOf(c: Conn) {
    return c.token ? this.room.data.seats.findIndex((s) => s.token === c.token) : -1;
  }
  private deliver(out: Out[]) {
    const all = this.conns();
    for (const { to, msg } of out) {
      const token = this.room.data.seats[to]?.token;
      for (const c of all) if (token && c.token === token) this.write(c, msg);
    }
  }
  private write(c: Conn, msg: ToClient) {
    try {
      c.send(JSON.stringify(msg));
    } catch {
      /* the connection is already gone; its close event follows */
    }
  }
}
