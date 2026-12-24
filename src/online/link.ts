// The player's end of an online table: connects, reconnects, and queues what the server sends.
import { cleanCode, type ToClient, type ToServer } from './protocol';

type RoomNews = Extract<ToClient, { t: 'room' }>;
export type GameNews = Extract<ToClient, { t: 'game' }>;

/** Where tables live. Empty until a server exists: the game then hides online play. */
export const TABLES_URL: string = (import.meta.env.VITE_TABLES_URL ?? '').replace(/\/$/, '');

export async function newTable(): Promise<string> {
  const r = await fetch(`${TABLES_URL}/new`, { method: 'POST' });
  if (!r.ok) throw new Error('no table');
  return cleanCode(((await r.json()) as { code: string }).code);
}

export class TableLink {
  readonly code: string;
  room: RoomNews | null = null;
  /** First news of the current game; a new object for every new game. */
  opening: GameNews | null = null;
  inbox: GameNews[] = [];
  notice: { text: string; key: number } | null = null;
  status: 'connecting' | 'open' | 'lost' | 'closed' = 'connecting';
  private ws: WebSocket | null = null;
  private tries = 0;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private listeners = new Set<() => void>();
  private version = 0;
  private hello: ToServer;

  constructor(code: string, name: string, token: string) {
    this.code = code;
    this.hello = { t: 'join', name, token };
    this.connect();
  }

  subscribe = (fn: () => void) => {
    this.listeners.add(fn);
    return () => void this.listeners.delete(fn);
  };
  snapshot = () => this.version;

  send(m: ToServer) {
    if (this.ws?.readyState === WebSocket.OPEN) this.ws.send(JSON.stringify(m));
  }

  /** Leave for good; a computer takes over the seat. */
  leave() {
    this.send({ t: 'leave' });
    this.close();
  }

  close() {
    this.status = 'closed';
    clearTimeout(this.timer);
    this.ws?.close();
    this.changed();
  }

  private changed() {
    this.version++;
    this.listeners.forEach((f) => f());
  }

  private connect() {
    const ws = new WebSocket(`${TABLES_URL.replace(/^http/, 'ws')}/room/${this.code}`);
    this.ws = ws;
    ws.onopen = () => ws.send(JSON.stringify(this.hello));
    ws.onmessage = (e) => {
      if (this.ws === ws) this.take(JSON.parse(e.data as string) as ToClient);
    };
    ws.onclose = () => {
      if (this.ws !== ws || this.status === 'closed') return;
      this.status = 'lost';
      this.changed();
      this.timer = setTimeout(() => this.connect(), Math.min(8000, 500 * 2 ** this.tries++));
    };
  }

  private take(m: ToClient) {
    if (m.t === 'room') {
      this.room = m;
      this.status = 'open';
      this.tries = 0;
    } else if (m.t === 'error') {
      this.notice = { text: m.text, key: Date.now() };
      // refused before getting a seat, or replaced by another tab: don't try again
      if (this.status !== 'open' || /another tab/.test(m.text)) this.status = 'closed';
    } else if (this.opening?.game !== m.game) {
      this.opening = m;
      this.inbox = [];
    } else if (m.sync) this.inbox = [m]; // back after a break: straight to how the table looks now
    else this.inbox.push(m);
    this.changed();
  }
}
